import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePatientAppointments, usePractitionerAppointments } from '@/hooks/useAppointments';

// Document 15 §98 : l'onglet « Rendez-vous » (10 par page) et le tableau de bord du patient (100) lisaient la
// même entrée de cache, `['appointments', 'patient', patientId, page]`. Après une invalidation (paiement réussi,
// annulation, événement temps réel), la requête de 100 pouvait la remplir : l'onglet affichait alors 100 lignes
// sur sa page 1 et le bandeau « Paiement requis » comptait trop. Même collision côté praticien (100 et 200).
const mocks = vi.hoisted(() => ({ get: vi.fn(), listeners: [] as Array<() => void> }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: mocks.get },
  onTableChange: (_table: unknown, listener: () => void) => {
    mocks.listeners.push(listener);
    return () => { mocks.listeners.splice(mocks.listeners.indexOf(listener), 1); };
  },
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.listeners.length = 0; });

const PATIENT = 'patient-1';
const PRACTITIONER = 'practitioner-1';

/** `GET /appointments/page` : 250 rendez-vous, renvoyés selon `limit` / `offset`. */
function serveAppointments() {
  mocks.get.mockImplementation(async (_path: string, options: { query: { limit: number; offset: number; view: string } }) => {
    const { limit, offset, view } = options.query;
    const rows = Array.from({ length: limit }, (_, i) => ({
      id: `apt-${offset + i}`,
      patient_id: PATIENT,
      practitioner_id: PRACTITIONER,
      status: view === 'patient' ? 'confirmed' : 'pending_payment',
    }));
    return { data: rows, count: 250 };
  });
}

const wrapperFor = (client: QueryClient) => function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

it('patient : l’onglet (10) et le tableau de bord (100) gardent chacun leur taille après une invalidation', async () => {
  serveAppointments();
  const client = newClient();
  // Ordre de rendu du tableau de bord : l'onglet, puis la liste de 100 (dernier à fixer les options).
  const { result } = renderHook(() => ({
    tab: usePatientAppointments(PATIENT, 0, 10),
    dashboard: usePatientAppointments(PATIENT, 0, 100),
  }), { wrapper: wrapperFor(client) });

  await waitFor(() => expect(result.current.tab.isSuccess && result.current.dashboard.isSuccess).toBe(true));
  expect(result.current.tab.data?.data).toHaveLength(10);

  // Paiement réussi / annulation : FedaPayWidget et PatientDashboard invalident `['appointments']`.
  await act(() => client.invalidateQueries({ queryKey: ['appointments'] }));

  await waitFor(() => expect(result.current.tab.isFetching || result.current.dashboard.isFetching).toBe(false));
  expect(result.current.tab.data?.data).toHaveLength(10);
  expect(result.current.dashboard.data?.data).toHaveLength(100);
  expect(result.current.tab.data?.count).toBe(250);
});

it('patient : les invalidations par préfixe et le temps réel rafraîchissent les deux entrées', async () => {
  serveAppointments();
  const client = newClient();
  const { result } = renderHook(() => ({
    tab: usePatientAppointments(PATIENT, 0, 10),
    dashboard: usePatientAppointments(PATIENT, 0, 100),
  }), { wrapper: wrapperFor(client) });
  await waitFor(() => expect(result.current.dashboard.data?.data).toHaveLength(100));
  await waitFor(() => expect(result.current.tab.data?.data).toHaveLength(10));

  // Tailles demandées à l'API (chaque hook monté écoute le temps réel : une invalidation par écouteur).
  const limits = () => [...new Set(mocks.get.mock.calls.map(([, options]) => options.query.limit as number))].sort((a, b) => a - b);

  // Préfixe utilisé par useCreateAppointment, useMutateAppointment et l'onglet (paiement orphelin).
  mocks.get.mockClear();
  await act(() => client.invalidateQueries({ queryKey: ['appointments', 'patient', PATIENT] }));
  await waitFor(() => expect(limits()).toEqual([10, 100]));

  // Événement temps réel `appointments`.
  mocks.get.mockClear();
  act(() => { mocks.listeners.forEach((listener) => listener()); });
  await waitFor(() => expect(limits()).toEqual([10, 100]));
  expect(result.current.tab.data?.data).toHaveLength(10);
  expect(result.current.dashboard.data?.data).toHaveLength(100);
});

it('praticien : la liste de 200 du tableau de bord et celle de 100 des sections ne se mélangent pas', async () => {
  serveAppointments();
  const client = newClient();
  const { result } = renderHook(() => ({
    section: usePractitionerAppointments(PRACTITIONER, 0, 100),
    dashboard: usePractitionerAppointments(PRACTITIONER, 0, 200),
  }), { wrapper: wrapperFor(client) });

  await waitFor(() => expect(result.current.dashboard.data?.data).toHaveLength(200));
  await waitFor(() => expect(result.current.section.data?.data).toHaveLength(100));

  await act(() => client.invalidateQueries({ queryKey: ['appointments', 'practitioner', PRACTITIONER] }));
  await waitFor(() => expect(result.current.section.isFetching || result.current.dashboard.isFetching).toBe(false));
  expect(result.current.section.data?.data).toHaveLength(100);
  expect(result.current.dashboard.data?.data).toHaveLength(200);
});
