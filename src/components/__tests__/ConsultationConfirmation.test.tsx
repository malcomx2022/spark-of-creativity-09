import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Appointment } from '@/types/appointment';
import { AppointmentCard } from '@/components/AppointmentCard';

// Document 15 §51 : une consultation terminée par le praticien (awaiting_confirmation) se confirme
// ou se conteste depuis la carte du rendez-vous du patient ; elle ne s'annule plus.
const mocks = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), toast: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { post: mocks.post, get: mocks.get },
}));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast, useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'patient-1' } }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const appointment = {
  id: 'rdv-1', patientId: 'patient-1', practitionerId: 'prat-1', patientName: 'Awa Dossou', practitionerName: 'Inf. Koffi',
  specialty: 'infirmier', date: '2026-12-08', time: '09:00', duration: 60, address: 'Haie Vive, Cotonou', reason: 'Pansement',
  status: 'awaiting_confirmation',
} as unknown as Appointment;

function mount(role: 'patient' | 'practitioner', onCancel = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <AppointmentCard appointment={appointment} userRole={role} onCancel={onCancel} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

it('patient : la consultation à confirmer propose la confirmation, pas l’annulation', () => {
  mount('patient');
  expect(screen.getByText('À confirmer')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Confirmer la consultation' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
});

it('patient : « Oui, tout s’est bien passé » confirme la consultation auprès de l’API', async () => {
  mocks.post.mockResolvedValue({ id: 'rdv-1', patient_id: 'patient-1', practitioner_id: 'prat-1', status: 'completed', date: '2026-12-08', time: '09:00' });
  const user = mount('patient');
  await user.click(screen.getByRole('button', { name: 'Confirmer la consultation' }));
  const dialog = await screen.findByRole('dialog', { name: 'Confirmation de consultation' });
  // Le versement dépend du délai de retenue du paiement, pas de la confirmation : aucun texte ne le promet.
  expect(dialog).not.toHaveTextContent(/versement/i);
  await user.click(screen.getByRole('button', { name: /Oui, tout s'est bien passé/ }));
  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/appointments/rdv-1/confirm'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Consultation confirmée' }));
});

it('patient : un problème signalé crée un litige sur ce rendez-vous', async () => {
  mocks.post.mockResolvedValue({ id: 'litige-1' });
  const user = mount('patient');
  await user.click(screen.getByRole('button', { name: 'Confirmer la consultation' }));
  await user.click(await screen.findByRole('button', { name: /j'ai un problème à signaler/ }));
  await user.click(screen.getByRole('button', { name: 'Signaler le problème' }));
  expect(mocks.post).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText('Description du problème *'), 'Le praticien n’est pas venu');
  await user.click(screen.getByRole('button', { name: 'Signaler le problème' }));
  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/disputes', {
    appointmentId: 'rdv-1', subject: 'Problème avec la consultation - Inf. Koffi', description: 'Le praticien n’est pas venu', priority: 'high',
  }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  // Document 15 §55 : le litige suspend la confirmation automatique, et les textes le disent.
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({
    title: 'Problème signalé', description: expect.stringContaining('ne sera pas confirmée automatiquement'),
  }));
});

it('patient : la confirmation automatique est annoncée sauf signalement (document 15 §55)', async () => {
  const user = mount('patient');
  expect(screen.getByText(/sans signalement, elle est confirmée automatiquement/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Confirmer la consultation' }));
  expect(await screen.findByRole('dialog', { name: 'Confirmation de consultation' })).toHaveTextContent('sauf si vous signalez un problème');
});

it('praticien : la consultation attend la confirmation du patient, sans action de confirmation', () => {
  mount('practitioner');
  expect(screen.getByText('En attente du patient')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Confirmer la consultation' })).toBeNull();
});
