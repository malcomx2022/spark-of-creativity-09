import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import { CardTitle } from '@/components/ui/card';
import { AlertTitle } from '@/components/ui/alert';
import ConfirmEmail from '../ConfirmEmail';
import LoginPage from '../LoginPage';
import PatientLogin from '../PatientLogin';
import PractitionerLogin from '../PractitionerLogin';
import SignupPage from '../SignupPage';
import TermsOfService from '../TermsOfService';

// Document 15 §28 : un seul titre h1 par page, niveaux sans saut (h1 → h2 → h3) et une zone <main>.
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ user: null, loading: false }) }));
vi.mock('@/lib/api', () => ({
  auth: { me: vi.fn().mockRejectedValue(new Error('anonyme')), login: vi.fn(), verifyEmail: vi.fn(), resendVerification: vi.fn() },
  api: { get: vi.fn().mockRejectedValue(new Error('anonyme')) },
  errorMessage: (error: Error) => error.message,
}));
afterEach(cleanup);

const pages: Array<[string, ComponentType, string]> = [
  ['ConfirmEmail', ConfirmEmail, '/confirm-email?email=a@b.test'],
  ['LoginPage', LoginPage, '/login-email'],
  ['PatientLogin', PatientLogin, '/patient-login'],
  ['PractitionerLogin', PractitionerLogin, '/practitioner-login'],
  ['SignupPage', SignupPage, '/signup'],
  ['TermsOfService', TermsOfService, '/terms-of-service'],
];

it.each(pages)('%s : un h1, des niveaux de titre sans saut et une zone principale', (_name, Page, path) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { container } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}><Page /></MemoryRouter>
    </QueryClientProvider>,
  );
  const levels = [...container.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((heading) => Number(heading.tagName[1]));
  expect(levels.filter((level) => level === 1)).toHaveLength(1);
  expect(levels[0]).toBe(1);
  levels.forEach((level, index) => {
    if (index > 0) expect(level - levels[index - 1], `saut de niveau avant le titre n°${index + 1}`).toBeLessThanOrEqual(1);
  });
  expect(container.querySelectorAll('main')).toHaveLength(1);
});

it('CardTitle : h3 par défaut, niveau choisi par `as` ; AlertTitle n’est pas un titre', () => {
  const { container } = render(
    <>
      <CardTitle>Défaut</CardTitle>
      <CardTitle as="h1">Page</CardTitle>
      <CardTitle as="p">Indicateur</CardTitle>
      <AlertTitle>Alerte</AlertTitle>
    </>,
  );
  expect([...container.children].map((element) => element.tagName)).toEqual(['H3', 'H1', 'P', 'DIV']);
});
