import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import LoginPage from '../LoginPage';
import ForgotPassword from '../ForgotPassword';
import PatientLogin from '../PatientLogin';
import PractitionerLogin from '../PractitionerLogin';
import ResetPassword from '../ResetPassword';
import { PaymentReceiptDialog } from '@/components/PaymentReceiptDialog';
import type { Payment } from '@/types/payment';

// Revue des écrans (document 15 §25) : un <Link> qui entoure un <Button> crée deux éléments
// interactifs pour une seule action (deux arrêts de tabulation, double annonce au lecteur d'écran).
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock('@/lib/api', () => ({
  auth: { me: vi.fn().mockRejectedValue(new Error('anonyme')), resetPassword: vi.fn(), forgotPassword: vi.fn(), login: vi.fn() },
  api: { get: vi.fn().mockRejectedValue(new Error('anonyme')) },
  errorMessage: (error: Error) => error.message,
}));
afterEach(cleanup);

const pages: Array<[string, ComponentType, string, string]> = [
  ['LoginPage', LoginPage, '/login-email', 'Se connecter en tant que patient'],
  ['ForgotPassword', ForgotPassword, '/forgot-password', 'Retour'],
  ['PatientLogin', PatientLogin, '/patient-login', 'Créer un compte patient'],
  ['PractitionerLogin', PractitionerLogin, '/practitioner-login', 'Créer un compte praticien'],
  ['ResetPassword', ResetPassword, '/reset-password', 'Retour à la connexion'],
];

it.each(pages)('%s : aucun bouton imbriqué dans un lien (ni l’inverse)', async (_name, Page, path, action) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { container } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}><Page /></MemoryRouter>
    </QueryClientProvider>,
  );
  const link = await screen.findByRole('link', { name: new RegExp(`^${action}$`) });
  expect(link).toHaveAttribute('href');
  expect(screen.queryByRole('button', { name: new RegExp(`^${action}$`) })).toBeNull();
  expect(container.querySelectorAll('a button, a [role="button"], button a')).toHaveLength(0);
});

it('PaymentReceiptDialog : un seul bouton de fermeture', () => {
  const payment = {
    id: '00000000-0000-4000-8000-000000000001', amount: 5000, currency: 'XOF', status: 'completed',
    payment_method: 'mobile_money', created_at: '2026-12-01T10:00:00Z', invoice_number: 'F-1',
  } as Payment;
  render(<PaymentReceiptDialog open onOpenChange={vi.fn()} payment={payment} />);
  // Seules actions attendues : le ✕ intégré à DialogContent et le téléchargement du PDF
  // (l'ancien ✕ ajouté dans l'en-tête, sans nom accessible, faisait doublon).
  expect(screen.getAllByRole('button', { name: /close|fermer/i })).toHaveLength(1);
  expect(screen.getAllByRole('button').map((button) => button.textContent?.trim())).toEqual(['Télécharger le reçu (PDF)', 'Fermer']);
});
