import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toast, ToastClose, ToastProvider, ToastViewport } from '@/components/ui/toast';
import ConfirmEmail from '@/pages/ConfirmEmail';

// Revue des formulaires et boutons (document 15 §26) : un bouton réduit à une icône n'a
// aucun nom pour un lecteur d'écran ; un même écran ne doit pas proposer deux fois la même action.
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock('@/lib/api', () => ({
  auth: { verifyEmail: vi.fn(), resendVerification: vi.fn() },
  errorMessage: (error: Error) => error.message,
}));
afterEach(cleanup);

/** Balises `<Button …>` / `<button …>` des sources : attributs et contenu, accolades JSX comprises. */
function* buttonTags(source: string, name: string) {
  let index = 0;
  for (;;) {
    index = source.indexOf(`<${name}`, index);
    if (index < 0) return;
    if (!/[\s>/]/.test(source[index + name.length + 1] ?? '')) { index += 1; continue; }
    let end = index + name.length + 1;
    let depth = 0;
    for (; end < source.length; end += 1) {
      const char = source[end];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      else if (char === '>' && depth === 0) break;
    }
    const attributes = source.slice(index, end);
    const close = source.indexOf(`</${name}>`, end);
    const body = attributes.endsWith('/') || close < 0 ? '' : source.slice(end + 1, close);
    yield { line: source.slice(0, index).split('\n').length, attributes, body };
    index = end;
  }
}

it('chaque bouton réduit à une icône porte un nom accessible (aria-label ou title)', () => {
  const offenders: string[] = [];
  const files = (readdirSync('src', { recursive: true }) as string[])
    .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__') && !file.startsWith(join('components', 'ui')));
  for (const file of files) {
    const source = readFileSync(join('src', file), 'utf8');
    for (const name of ['Button', 'button']) {
      for (const { line, attributes, body } of buttonTags(source, name)) {
        if (/aria-label|asChild|title=/.test(attributes)) continue;
        const text = body
          .replace(/<[A-Z]\w*[^>]*?\/>/g, '')
          .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
          .replace(/<\/?>/g, '')
          .replace(/\s/g, '');
        if (!text) offenders.push(`src/${file}:${line}`);
      }
    }
  }
  expect(offenders).toEqual([]);
});

it('la croix de fermeture d’une notification est nommée', () => {
  render(
    <ToastProvider>
      <Toast open>Message<ToastClose /></Toast>
      <ToastViewport />
    </ToastProvider>,
  );
  expect(screen.getByRole('button', { name: 'Fermer la notification' })).toBeInTheDocument();
});

it('ConfirmEmail : une seule action vers la connexion', () => {
  render(<MemoryRouter initialEntries={['/confirm-email?email=a@b.test']}><ConfirmEmail /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Retour à la connexion' })).toBeInTheDocument();
  // L'ancien lien « Connectez-vous ici » doublait le bouton « Retour à la connexion ».
  const toLogin = /connexion|connectez/i;
  expect([...screen.queryAllByRole('button', { name: toLogin }), ...screen.queryAllByRole('link', { name: toLogin })]).toHaveLength(1);
});
