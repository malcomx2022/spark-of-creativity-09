import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CareNotesSection from '@/components/dashboard/practitioner/CareNotesSection';

// Document 15 §48 : notes SOAP du praticien. Chaque consultation affiche l'état de sa propre note ;
// un rechargement de la note ne doit pas effacer la saisie ; « Sauvegarder » ne partage jamais
// sans confirmation (le partage notifie le patient) ; les notes enregistrées s'ouvrent au clavier.
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch },
}));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn(), useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'u1' } }) }));
vi.mock('@/hooks/useAppointments', () => ({
  usePractitionerAppointments: () => ({
    isLoading: false,
    data: {
      count: 2,
      data: [
        { id: 'a1', patientName: 'Awa Dossou', date: '2026-11-02', specialty: 'Kinésithérapie', status: 'completed' },
        { id: 'a2', patientName: 'Bio Sanni', date: '2026-11-03', specialty: 'Kinésithérapie', status: 'completed' },
      ],
    },
  }),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const note = (subjective: string) => ({
  id: 'n1', appointment_id: 'a1', practitioner_id: 'p1', subjective, objective: null, assessment: 'Lombalgie',
  plan: null, shared_with_patient: false, created_at: '2026-11-02T10:00:00Z', updated_at: '2026-11-02T10:00:00Z',
});

function setup() {
  mocks.get.mockImplementation(async (path: string) => {
    if (path === '/practitioners/me') return { id: 'p1', user_id: 'u1', name: 'Koffi Kiné' };
    if (path === '/care-notes') return [{ ...note('Douleur lombaire'), patient_name: 'Awa Dossou', appointment_date: '2026-11-02', specialty: 'Kinésithérapie' }];
    if (path === '/care-notes/appointment/a1') return note('Douleur lombaire');
    return null;
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><CareNotesSection practitionerId="p1" /></QueryClientProvider>);
  return client;
}
// Ligne de la liste des consultations (la première carte ; la liste des notes vient après).
const row = (name: string) => screen.getAllByText(name, { selector: 'p.font-medium' })[0].closest('[role="button"]') as HTMLElement;

it('chaque consultation affiche l’état de sa propre note', async () => {
  setup();
  await screen.findByText('Notes de soin enregistrées');
  expect(within(row('Awa Dossou')).getByText('Note complétée')).toBeInTheDocument();
  expect(within(row('Bio Sanni')).getByText('Sans note')).toBeInTheDocument();
});

it('un rechargement de la note conserve la saisie en cours', async () => {
  const user = userEvent.setup();
  const client = setup();
  await user.click(row('Awa Dossou'));
  expect(await screen.findByLabelText('Subjectif (S)')).toHaveValue('Douleur lombaire');
  await user.type(screen.getByLabelText('Subjectif (S)'), ' depuis 3 jours');
  // Partage depuis un autre onglet ou fin de mutation : la note est rechargée avec un nouvel objet.
  mocks.get.mockClear();
  mocks.get.mockImplementation(async (path: string) => (path === '/care-notes/appointment/a1' ? note('Douleur lombaire (version serveur)') : []));
  await act(() => client.invalidateQueries({ queryKey: ['care-note', 'appointment', 'a1'] }));
  expect(mocks.get).toHaveBeenCalledWith('/care-notes/appointment/a1');
  // Laisser React appliquer la note rechargée (l'ancien code y remplaçait la saisie par la version serveur).
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(screen.getByLabelText('Subjectif (S)')).toHaveValue('Douleur lombaire depuis 3 jours');
});

it('« Sauvegarder » ne partage pas la note sans confirmation', async () => {
  const user = userEvent.setup();
  setup();
  await user.click(row('Bio Sanni'));
  await user.type(await screen.findByLabelText('Subjectif (S)'), 'Entorse');
  await user.click(screen.getByRole('switch', { name: 'Partager avec le patient' }));
  await user.click(screen.getByRole('button', { name: 'Sauvegarder' }));
  expect(await screen.findByRole('alertdialog', { name: 'Confirmer le partage' })).toBeInTheDocument();
  expect(mocks.post).not.toHaveBeenCalled();
  expect(mocks.patch).not.toHaveBeenCalled();
});

it('une note enregistrée s’ouvre au clavier, sans bouton imbriqué', async () => {
  const user = userEvent.setup();
  setup();
  const saved = await screen.findByRole('button', { name: /Voir la note de soin de Awa Dossou/ });
  expect(within(saved).queryByRole('button')).toBeNull();
  saved.focus();
  await user.keyboard('{Enter}');
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
});
