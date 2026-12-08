import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { AppointmentCard } from '@/components/AppointmentCard';
import Header from '@/components/Header';
import type { Appointment } from '@/types/appointment';

// Document 15 §30 : parcours au clavier des fenêtres et du menu mobile.
vi.mock('@/hooks/useAuthUser', () => ({ AUTH_USER_QUERY_KEY: ['auth-user'], useAuthUser: () => ({ data: { id: 'u1' } }) }));
vi.mock('@/components/ContactDialog', () => ({ ContactDialog: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock('@/lib/api', () => ({ auth: { signOut: vi.fn() } }));
afterEach(cleanup);

/** Fenêtre ouverte par un état, sans `DialogTrigger` : cas des fenêtres de paiement et « Contacter ». */
function StateDialog({ alert = false }: { alert?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Ouvrir</button>
      {alert ? (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogContent>
            <AlertDialogTitle>Confirmation</AlertDialogTitle>
            <AlertDialogDescription>Texte</AlertDialogDescription>
            <AlertDialogCancel>Retour</AlertDialogCancel>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogTitle>Fenêtre</DialogTitle>
            <DialogDescription>Texte</DialogDescription>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

it.each([false, true])('une fenêtre ouverte sans déclencheur Radix rend le focus à son bouton (alerte : %s)', async (alert) => {
  const user = userEvent.setup();
  render(<StateDialog alert={alert} />);
  const opener = screen.getByRole('button', { name: 'Ouvrir' });
  opener.focus();
  await user.keyboard('{Enter}');
  const dialog = await screen.findByRole(alert ? 'alertdialog' : 'dialog');
  await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole(alert ? 'alertdialog' : 'dialog')).not.toBeInTheDocument());
  await waitFor(() => expect(opener).toHaveFocus());
});

it('le bouton de fermeture des fenêtres est nommé en français', async () => {
  const user = userEvent.setup();
  render(<StateDialog />);
  await user.click(screen.getByRole('button', { name: 'Ouvrir' }));
  expect(await screen.findByRole('button', { name: 'Fermer' })).toBeInTheDocument();
});

const appointment: Appointment = {
  id: 'apt-1',
  patientName: 'Awa Patiente',
  patientId: 'p1',
  practitionerId: 'pr1',
  practitionerName: 'Dr Koffi',
  specialty: 'Infirmier',
  date: '2026-12-20',
  time: '10:00',
  duration: 60,
  status: 'confirmed',
  address: 'Cotonou',
  reason: 'Pansement',
};

it('annuler un rendez-vous demande une confirmation explicite', async () => {
  const user = userEvent.setup();
  const onCancel = vi.fn();
  render(<AppointmentCard appointment={appointment} userRole="patient" onCancel={onCancel} />);
  const cancel = screen.getByRole('button', { name: 'Annuler' });
  cancel.focus();
  await user.keyboard('{Enter}');
  expect(onCancel).not.toHaveBeenCalled();
  const dialog = await screen.findByRole('alertdialog', { name: 'Annuler ce rendez-vous ?' });
  expect(dialog).toHaveTextContent('Dr Koffi');

  await user.click(screen.getByRole('button', { name: 'Garder le rendez-vous' }));
  expect(onCancel).not.toHaveBeenCalled();
  await waitFor(() => expect(cancel).toHaveFocus());

  await user.click(cancel);
  await user.click(await screen.findByRole('button', { name: 'Annuler le rendez-vous' }));
  expect(onCancel).toHaveBeenCalledWith('apt-1');
});

it('le menu mobile se referme avec Échap et rend le focus à son bouton', async () => {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><Header /></MemoryRouter>
    </QueryClientProvider>,
  );
  const toggle = screen.getByRole('button', { name: 'Ouvrir le menu' });
  await user.click(toggle);
  const nav = screen.getByRole('navigation', { name: 'Navigation mobile' });
  // Panneau déroulant et non fenêtre modale : aucune annonce « dialog » trompeuse.
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  (nav.querySelector('a') as HTMLElement).focus();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('navigation', { name: 'Navigation mobile' })).not.toBeInTheDocument();
  expect(toggle).toHaveFocus();
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
});
