import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Appointment } from '@/types/appointment';
import { AppointmentCard } from '@/components/AppointmentCard';
import { ApiError } from '@/lib/api';

// Document 15 §82 : le patient évalue une consultation terminée depuis son historique (POST /reviews).
const mocks = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), toast: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { post: mocks.post, get: mocks.get },
}));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast, useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'patient-1' } }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const completed = {
  id: 'rdv-1', patientId: 'patient-1', practitionerId: 'prat-1', patientName: 'Awa Dossou', practitionerName: 'Inf. Koffi',
  specialty: 'infirmier', date: '2026-12-08', time: '09:00', duration: 60, address: 'Haie Vive, Cotonou', reason: 'Pansement',
  status: 'completed',
} as unknown as Appointment;

function mount(props: { appointment?: Appointment; role?: 'patient' | 'practitioner'; reviewed?: boolean }) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <AppointmentCard appointment={props.appointment ?? completed} userRole={props.role ?? 'patient'} reviewed={props.reviewed} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

it('« Laisser un avis » seulement pour une consultation terminée du patient, pas encore évaluée', () => {
  mount({ reviewed: false });
  expect(screen.getByRole('button', { name: 'Laisser un avis' })).toBeInTheDocument();
  cleanup();
  mount({ reviewed: true });
  expect(screen.queryByRole('button', { name: 'Laisser un avis' })).toBeNull();
  expect(screen.getByText('Avis envoyé')).toBeInTheDocument();
  cleanup();
  // Avis pas encore chargés : rien, plutôt qu'un bouton qui finirait en 409.
  mount({});
  expect(screen.queryByRole('button', { name: 'Laisser un avis' })).toBeNull();
  expect(screen.queryByText('Avis envoyé')).toBeNull();
  cleanup();
  mount({ appointment: { ...completed, status: 'confirmed' } as Appointment, reviewed: false });
  expect(screen.queryByRole('button', { name: 'Laisser un avis' })).toBeNull();
  cleanup();
  mount({ role: 'practitioner', reviewed: false });
  expect(screen.queryByRole('button', { name: 'Laisser un avis' })).toBeNull();
});

it('la note est obligatoire, puis l’avis est envoyé à l’API et la fenêtre se ferme', async () => {
  mocks.post.mockResolvedValue({ id: 'avis-1', rating: 4, practitioner_rating: 4 });
  const user = mount({ reviewed: false });
  await user.click(screen.getByRole('button', { name: 'Laisser un avis' }));
  const dialog = await screen.findByRole('dialog', { name: 'Évaluer la consultation' });
  // Les avis publics affichent le nom du patient (GET /practitioners/:id/reviews) : la fenêtre le dit.
  expect(dialog).toHaveTextContent('Votre note, votre commentaire et votre nom seront visibles sur le profil public de Inf. Koffi.');
  const submit = screen.getByRole('button', { name: 'Publier mon avis' });
  expect(submit).toBeDisabled();
  await user.click(screen.getByRole('radio', { name: '4 sur 5 — Satisfait' }));
  expect(screen.getByRole('radio', { name: '4 sur 5 — Satisfait' })).toBeChecked();
  expect(dialog).toHaveTextContent('4/5 — Satisfait');
  await user.type(screen.getByLabelText('Commentaire (facultatif)'), 'Très ponctuel');
  await user.click(submit);
  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/reviews', { appointmentId: 'rdv-1', rating: 4, comment: 'Très ponctuel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Merci pour votre avis' }));
});

it('sans commentaire, l’API reçoit null', async () => {
  mocks.post.mockResolvedValue({ id: 'avis-1' });
  const user = mount({ reviewed: false });
  await user.click(screen.getByRole('button', { name: 'Laisser un avis' }));
  await user.click(await screen.findByRole('radio', { name: '5 sur 5 — Très satisfait' }));
  await user.click(screen.getByRole('button', { name: 'Publier mon avis' }));
  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/reviews', { appointmentId: 'rdv-1', rating: 5, comment: null }));
});

it('déjà évalué (409) : le message de l’API est affiché et la fenêtre se ferme', async () => {
  mocks.post.mockRejectedValue(new ApiError(409, 'Vous avez déjà évalué ce rendez-vous'));
  const user = mount({ reviewed: false });
  await user.click(screen.getByRole('button', { name: 'Laisser un avis' }));
  await user.click(await screen.findByRole('radio', { name: '3 sur 5 — Correct' }));
  await user.click(screen.getByRole('button', { name: 'Publier mon avis' }));
  await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Avis non enregistré', description: 'Vous avez déjà évalué ce rendez-vous', variant: 'destructive' })));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('autre erreur : la fenêtre reste ouverte avec la saisie, pour réessayer', async () => {
  mocks.post.mockRejectedValue(new ApiError(400, 'Note entre 1 et 5'));
  const user = mount({ reviewed: false });
  await user.click(screen.getByRole('button', { name: 'Laisser un avis' }));
  await user.click(await screen.findByRole('radio', { name: '2 sur 5 — Insatisfait' }));
  await user.click(screen.getByRole('button', { name: 'Publier mon avis' }));
  await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Erreur', description: 'Note entre 1 et 5' })));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '2 sur 5 — Insatisfait' })).toBeChecked();
});
