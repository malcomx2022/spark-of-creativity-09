import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import NotFound from '../NotFound';
import LegacyRedirect from '@/components/LegacyRedirect';

const mocks = vi.hoisted(() => ({ user: null as null | { id: string } }));
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: mocks.user }) }));
afterEach(() => { cleanup(); mocks.user = null; });

function Where() {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
}

function renderAt(path: string) {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  return render(
    <HelmetProvider>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/patient-dashboard" element={<LegacyRedirect to="/dashboard/patient" />} />
            <Route path="/dashboard/patient" element={<Where />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

it('explique l’erreur et propose des sorties utiles à un visiteur', () => {
  renderAt('/lien-inexistant');
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cette page s’est égarée');
  expect(screen.getByText('/lien-inexistant')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /retour à l’accueil/i })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: /se connecter/i })).toHaveAttribute('href', '/login');
  expect(screen.getByRole('link', { name: /trouver un praticien/i })).toHaveAttribute('href', '/search-practitioners');
});

it('propose l’espace du rôle à un utilisateur connecté', () => {
  mocks.user = { id: 'u1' };
  renderAt('/lien-inexistant');
  expect(screen.getByRole('link', { name: /mon espace/i })).toHaveAttribute('href', '/dashboard');
});

it('redirige l’ancienne adresse du tableau de bord patient en conservant l’onglet', () => {
  renderAt('/patient-dashboard?tab=appointments');
  expect(screen.getByTestId('where')).toHaveTextContent('/dashboard/patient?tab=appointments');
});
