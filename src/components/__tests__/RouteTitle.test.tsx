import { readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { RouteTitle } from '@/components/RouteTitle';
import { pageTitle } from '@/lib/page-titles';

// Document 15 §31 : chaque page a son propre titre d'onglet (WCAG 2.4.2).
afterEach(cleanup);

/** Routes qui ne portent pas de titre ici : l'accueil et la 404 fixent le leur, les autres redirigent. */
const SELF_TITLED_OR_REDIRECT = new Set(['/', '*', '/terms', '/privacy', '/dashboard', '/patient-dashboard', '/practitioner/signup']);

it('chaque route déclarée dans App.tsx a un titre propre', () => {
  const source = readFileSync('src/App.tsx', 'utf8');
  const paths = [...source.matchAll(/<Route path="([^"]+)"/g)].map((match) => match[1]);
  expect(paths.length).toBeGreaterThan(30);
  const missing = paths
    .filter((path) => !SELF_TITLED_OR_REDIRECT.has(path))
    .map((path) => path.replace(':paymentId', 'pay_123'))
    .filter((path) => !pageTitle(path));
  expect(missing).toEqual([]);
});

it('titres distincts, suffixés du nom du site et indépendants de la barre finale', () => {
  expect(pageTitle('/dashboard/patient')).toBe('Espace patient | DomiCares');
  expect(pageTitle('/contact/')).toBe('Contactez-nous | DomiCares');
  expect(pageTitle('/payment/callback/pay_123')).toBe('Vérification du paiement | DomiCares');
  expect(pageTitle('/')).toBeNull();
  expect(pageTitle('/inconnue')).toBeNull();
  expect(pageTitle('/patient-login')).not.toBe(pageTitle('/practitioner-login'));
});

it('le titre de l’onglet suit la route', async () => {
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/search-practitioners']}>
        <RouteTitle />
      </MemoryRouter>
    </HelmetProvider>,
  );
  await waitFor(() => expect(document.title).toBe('Trouver un praticien | DomiCares'));
});
