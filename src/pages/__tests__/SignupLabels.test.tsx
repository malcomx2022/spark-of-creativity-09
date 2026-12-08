import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import PatientSignup from '../PatientSignup';
import PractitionerSignup from '../PractitionerSignup';

// Document 15 §25 : chaque libellé des inscriptions nomme son champ (listes Sexe/Profession, adresse),
// et les liens de la phrase d'acceptation restent dans le texte (pas de hauteur tactile de 44 px).
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: null, isLoading: false }) }));
vi.mock('@/lib/api', () => ({
  auth: { me: vi.fn().mockRejectedValue(new Error('anonyme')) },
  api: { get: vi.fn().mockRejectedValue(new Error('anonyme')), post: vi.fn() },
  errorMessage: (error: Error) => error.message,
}));
afterEach(cleanup);

const pages: Array<[string, ComponentType, string[]]> = [
  ['PatientSignup', PatientSignup, ['Sexe']],
  ['PractitionerSignup', PractitionerSignup, ['Sexe', 'Profession']],
];

it.each(pages)('%s : libellés reliés et liens en ligne dans la phrase d’acceptation', (_name, Page, selects) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { container } = render(
    <QueryClientProvider client={client}><MemoryRouter><Page /></MemoryRouter></QueryClientProvider>,
  );
  for (const name of selects) expect(screen.getByRole('combobox', { name: new RegExp(`^${name} \\*`) })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: /^Adresse complète/ })).toBeInTheDocument();
  const orphans = [...container.querySelectorAll('label[for]')].filter((label) => !container.querySelector(`#${CSS.escape(label.getAttribute('for')!)}`));
  expect(orphans.map((label) => label.textContent)).toEqual([]);
  const inline = container.querySelectorAll('label[for="terms"] button');
  expect(inline.length).toBe(2);
  inline.forEach((button) => expect(button).toHaveClass('min-h-0', 'inline'));
});
