import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Appointment } from '@/types/appointment';
import CoachAppointmentsTab from '../dashboard/coach/tabs/AppointmentsTab';
import { ContactDialog } from '../ContactDialog';
import { SupportSection } from '../dashboard/SupportSection';

// Document 15 §101 (lot A) : doublons de boutons retirés et actions manquantes ajoutées.

const mocks = vi.hoisted(() => ({
  sendMessage: vi.fn(),
  tickets: [] as unknown[],
}));

vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'user-1', email: 'u@example.invalid', metadata: {} } }) }));
vi.mock('@/hooks/useConversations', () => ({ useSendMessage: () => ({ mutateAsync: mocks.sendMessage, isPending: false }) }));
vi.mock('@/components/PractitionerStatusControl', () => ({ PractitionerStatusControl: () => null }));
vi.mock('@/hooks/useSupportTickets', () => ({
  useSupportTickets: () => ({ data: mocks.tickets, isLoading: false, isFetching: false, refetch: vi.fn() }),
  useCreateSupportTicket: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCloseSupportTicket: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useFaqs: () => ({ data: [] }),
}));
vi.mock('@/lib/api', () => ({
  api: { get: vi.fn().mockResolvedValue([]), post: vi.fn() },
  errorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));

const appointment: Appointment = {
  id: 'apt-1',
  patientName: 'Awa Patiente',
  patientId: 'patient-1',
  practitionerId: 'coach-1',
  practitionerName: 'Coach Bio',
  specialty: 'Coaching sportif',
  date: '2026-12-20',
  time: '10:00',
  duration: 60,
  status: 'confirmed',
  address: '1 rue des Tests, Cotonou',
  reason: 'Séance',
};

function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.tickets = [];
});
afterEach(() => cleanup());

it('coach : un rendez-vous individuel confirmé propose « Terminer » et « Annuler », comme pour le praticien', async () => {
  const onComplete = vi.fn();
  const onCancel = vi.fn();
  const user = userEvent.setup();
  wrap(
    <CoachAppointmentsTab
      appointments={[appointment, { ...appointment, id: 'apt-2', status: 'awaiting_confirmation' }]}
      isLoadingAppointments={false}
      processingAppointment={null}
      onAcceptAppointment={vi.fn()}
      onRejectAppointment={vi.fn()}
      onCompleteAppointment={onComplete}
      onCancelAppointment={onCancel}
    />,
  );

  // Consultation terminée en attente du client : rangée dans « Terminés », plus dans aucune liste.
  expect(screen.getByRole('heading', { name: 'Terminés' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Terminer' }));
  expect(onComplete).toHaveBeenCalledWith('apt-1');

  await user.click(screen.getByRole('button', { name: 'Annuler' }));
  const dialog = await screen.findByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: 'Annuler le rendez-vous' }));
  expect(onCancel).toHaveBeenCalledWith('apt-1');
});

it('« Écrire » nomme le bon destinataire : le patient quand le praticien écrit', () => {
  wrap(<ContactDialog open onOpenChange={vi.fn()} appointment={appointment} userId="user-1" userRole="practitioner" />);
  expect(screen.getByRole('heading', { name: 'Écrire à Awa Patiente' })).toBeInTheDocument();
  expect(screen.getByPlaceholderText('Écrivez votre message au patient...')).toBeInTheDocument();
  expect(screen.queryByText(/Le praticien sera notifié/)).not.toBeInTheDocument();
});

it('« Écrire » côté patient s’adresse au praticien', () => {
  wrap(<ContactDialog open onOpenChange={vi.fn()} appointment={appointment} userId="user-1" />);
  expect(screen.getByRole('heading', { name: 'Écrire à Coach Bio' })).toBeInTheDocument();
  expect(screen.getByText(/Le praticien sera notifié/)).toBeInTheDocument();
});

it('support sans ticket : un seul bouton d’ouverture, masqué pendant la saisie', async () => {
  const user = userEvent.setup();
  wrap(<SupportSection />);

  expect(screen.getAllByRole('button', { name: /Nouveau ticket|Créer mon premier ticket/ })).toHaveLength(1);
  await user.click(screen.getByRole('button', { name: /Nouveau ticket/ }));
  expect(screen.getByRole('button', { name: 'Créer le ticket' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Nouveau ticket|Créer mon premier ticket/ })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(screen.getByRole('button', { name: /Nouveau ticket/ })).toBeInTheDocument();
});
