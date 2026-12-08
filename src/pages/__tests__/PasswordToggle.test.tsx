import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import PatientLogin from '../PatientLogin';
import PractitionerLogin from '../PractitionerLogin';
import AdminLogin from '../AdminLogin';

// Document 15 §24 : chaque champ mot de passe de connexion a un bouton afficher/masquer accessible
// (`PasswordInput`), et le navigateur peut proposer le mot de passe enregistré.
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock('@/lib/api', () => ({
  auth: { me: vi.fn().mockRejectedValue(new Error('anonyme')), login: vi.fn() },
  api: { get: vi.fn().mockRejectedValue(new Error('anonyme')) },
  errorMessage: (error: Error) => error.message,
}));
afterEach(cleanup);

const pages: Array<[string, ComponentType, string]> = [
  ['PatientLogin', PatientLogin, '/patient-login'],
  ['PractitionerLogin', PractitionerLogin, '/practitioner-login'],
  ['AdminLogin', AdminLogin, '/admin/login'],
];

it.each(pages)('%s : le mot de passe peut être affiché puis masqué', async (_name, Page, path) => {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}><Page /></MemoryRouter>
    </QueryClientProvider>,
  );
  const field = await screen.findByLabelText(/^Mot de passe/);
  expect(field).toHaveAttribute('type', 'password');
  expect(field).toHaveAttribute('autocomplete', 'current-password');
  await user.click(screen.getByRole('button', { name: 'Afficher le mot de passe' }));
  expect(field).toHaveAttribute('type', 'text');
  await user.click(screen.getByRole('button', { name: 'Masquer le mot de passe' }));
  expect(field).toHaveAttribute('type', 'password');
});
