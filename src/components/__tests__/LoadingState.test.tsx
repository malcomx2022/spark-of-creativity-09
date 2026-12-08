import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { LoadingState } from '@/components/LoadingState';

// Document 15 §35 : les zones de chargement sont annoncées (WCAG 4.1.3).
afterEach(cleanup);

it('zone de chargement : rôle status, texte annoncé, icône décorative', () => {
  render(<LoadingState label="Chargement des rendez-vous..." />);
  const status = screen.getByRole('status');
  expect(status).toHaveTextContent('Chargement des rendez-vous...');
  expect(screen.getByText('Chargement des rendez-vous...')).not.toHaveClass('sr-only');
  expect(status.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
});

it('texte réservé aux lecteurs d’écran quand la zone n’affichait qu’une icône', () => {
  render(<LoadingState label="Chargement de la section…" visibleLabel={false} iconClassName="h-6 w-6 text-current" />);
  expect(screen.getByRole('status')).toHaveTextContent('Chargement de la section…');
  expect(screen.getByText('Chargement de la section…')).toHaveClass('sr-only');
  expect(screen.getByRole('status').querySelector('svg')).toHaveClass('h-6', 'w-6', 'text-current', 'animate-spin');
});

it('aucun écran de chargement Suspense réduit à une icône muette', () => {
  const offenders: string[] = [];
  for (const file of (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && !f.includes('__tests__'))) {
    const source = readFileSync(join('src', file), 'utf8');
    for (const match of source.matchAll(/<Suspense fallback=\{([\s\S]*?)\}>/g)) {
      if (/animate-spin/.test(match[1]) && !/role="status"/.test(match[1])) offenders.push(`src/${file}`);
    }
  }
  expect(offenders).toEqual([]);
});

it('le squelette de page est une zone de chargement nommée', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const skeleton = app.slice(app.indexOf('function PageLoadingSkeleton'), app.indexOf('const queryClient'));
  expect(skeleton).toMatch(/role="status"/);
  expect(skeleton).toMatch(/sr-only">Chargement de la page…</);
  expect(skeleton).toMatch(/aria-hidden="true"/);
});
