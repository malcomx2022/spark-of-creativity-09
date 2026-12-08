import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PractitionerTracking } from '../PractitionerTracking';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  listeners: [] as Array<(event: { id?: string; appointment_id?: string }) => void>,
  unsubscribe: vi.fn(),
}));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get },
  subscribeAppointment: () => mocks.unsubscribe,
  onTableChange: (_table: string, listener: (event: { id?: string }) => void) => { mocks.listeners.push(listener); return () => undefined; },
}));
vi.mock('../PractitionerTrackingMap', () => ({
  default: ({ latitude, longitude }: { latitude: number; longitude: number }) => <div data-testid="map">{`${latitude},${longitude}`}</div>,
}));

beforeEach(() => { vi.clearAllMocks(); mocks.listeners.length = 0; });
afterEach(cleanup);

function renderTracking() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PractitionerTracking appointmentId="rdv-1" practitionerName="Dr Kora" patientAddress="Rue 12, Cotonou" />
    </QueryClientProvider>,
  );
}

it('affiche la carte pendant le trajet et la retire au début de la consultation', async () => {
  mocks.get.mockImplementation(async (path: string) => path === '/config/public'
    ? { mapboxToken: 'pk.test' }
    : { practitioner_status: 'en_route', practitioner_latitude: '6.36', practitioner_longitude: '2.38', practitioner_last_location_update: new Date().toISOString() });
  renderTracking();
  expect(await screen.findByTestId('map')).toHaveTextContent('6.36,2.38');
  expect(screen.getByText('En route')).toBeInTheDocument();

  mocks.get.mockImplementation(async (path: string) => path === '/config/public'
    ? { mapboxToken: 'pk.test' }
    : { practitioner_status: 'in_progress', practitioner_latitude: null, practitioner_longitude: null });
  await act(async () => { mocks.listeners.forEach(listener => listener({ id: 'rdv-1' })); });
  expect(await screen.findByText('Consultation en cours')).toBeInTheDocument();
  expect(screen.queryByTestId('map')).toBeNull();
});

it('n’affiche pas de carte tant que le praticien n’est pas parti', async () => {
  mocks.get.mockResolvedValue({ practitioner_status: 'preparing', mapboxToken: 'pk.test' });
  renderTracking();
  expect(await screen.findByText('Se prépare')).toBeInTheDocument();
  expect(screen.queryByTestId('map')).toBeNull();
});

it('ignore les événements d’un autre rendez-vous', async () => {
  mocks.get.mockResolvedValue({ practitioner_status: 'assigned', mapboxToken: null });
  renderTracking();
  await screen.findByText('Rendez-vous confirmé');
  const calls = mocks.get.mock.calls.length;
  await act(async () => { mocks.listeners.forEach(listener => listener({ id: 'autre' })); });
  expect(mocks.get.mock.calls.length).toBe(calls);
});

it('en route sans position partagée : le patient en est informé', async () => {
  mocks.get.mockResolvedValue({ practitioner_status: 'en_route', practitioner_latitude: null, practitioner_longitude: null, mapboxToken: 'pk.test' });
  renderTracking();
  expect(await screen.findByText(/position du praticien n'est pas encore disponible/)).toBeInTheDocument();
  expect(screen.queryByTestId('map')).toBeNull();
});

it('signale une position qui n’est plus actualisée', async () => {
  mocks.get.mockImplementation(async (path: string) => path === '/config/public'
    ? { mapboxToken: 'pk.test' }
    : { practitioner_status: 'en_route', practitioner_latitude: 6.36, practitioner_longitude: 2.38, practitioner_last_location_update: new Date(Date.now() - 5 * 60 * 1000).toISOString() });
  renderTracking();
  expect(await screen.findByTestId('map')).toBeInTheDocument();
  expect(screen.getByText(/peut-être en veille/)).toBeInTheDocument();
});
