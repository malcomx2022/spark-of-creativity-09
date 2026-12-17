import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PractitionerSignup from '../PractitionerSignup';

// Finalisation depuis n'importe quel appareil : un praticien connecté sans dossier remplit le
// formulaire du dossier seul (pas d'e-mail ni de mot de passe), pré-rempli depuis son compte.
const me = vi.fn();
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'u-1', email: 'awa@example.invalid' }, isLoading: false }) }));
vi.mock('@/lib/dashboardNavigation', () => ({ getDashboardPathForUser: vi.fn().mockResolvedValue('/dashboard/patient') }));
vi.mock('@/lib/api', () => ({
  auth: { me: (...args: unknown[]) => me(...args), getUser: vi.fn(), getSession: vi.fn(), invalidateMe: vi.fn() },
  api: { get: vi.fn().mockRejectedValue(new Error('hors test')), post: vi.fn() },
  errorMessage: (error: Error) => error.message,
}));
beforeEach(() => me.mockReset());
afterEach(cleanup);

function renderCompletion() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/complete-registration/dossier']}>
        <Routes>
          <Route path="/complete-registration/dossier" element={<PractitionerSignup mode="complete" />} />
          <Route path="/dashboard/patient" element={<p>ESPACE PATIENT</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('praticien sans dossier : formulaire pré-rempli, sans e-mail ni mot de passe', async () => {
  me.mockResolvedValue({
    user: { id: 'u-1', email: 'awa@example.invalid', phone: null },
    profile: { full_name: 'Awa Marie Dossou', phone: '+22997000000', gender: null, date_of_birth: null },
    role: 'incomplete_practitioner',
    practitionerType: 'kinesitherapeute',
    adminRoles: [],
  });
  const { container } = renderCompletion();
  expect(screen.getByRole('heading', { name: 'Finaliser votre dossier praticien' })).toBeInTheDocument();
  await waitFor(() => expect(container.querySelector<HTMLInputElement>('#firstName')?.value).toBe('Awa'));
  expect(container.querySelector<HTMLInputElement>('#lastName')?.value).toBe('Marie Dossou');
  expect(screen.getByRole('combobox', { name: /^Profession \*/ })).toHaveTextContent('Kinésithérapeute');
  expect(screen.getByText(/awa@example\.invalid/)).toBeInTheDocument();
  expect(container.querySelector('#email')).toBeNull();
  expect(container.querySelector('#password')).toBeNull();
  expect(container.querySelector('#confirmPassword')).toBeNull();
  expect(screen.getByRole('button', { name: 'Envoyer mon dossier' })).toBeInTheDocument();
});

it('compte qui n’est pas un praticien incomplet : renvoyé vers son espace', async () => {
  me.mockResolvedValue({ user: { id: 'u-1', email: 'awa@example.invalid', phone: null }, profile: null, role: 'patient', adminRoles: [] });
  renderCompletion();
  expect(await screen.findByText('ESPACE PATIENT')).toBeInTheDocument();
});
