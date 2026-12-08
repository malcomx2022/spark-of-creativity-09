import { readFileSync } from 'node:fs';
import { useRef } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Header from '@/components/Header';
import { useElementHeightVar } from '@/hooks/useElementHeightVar';

// Document 15 §38 : lien d'évitement (WCAG 2.4.1) et en-tête fixe qui ne masque plus le focus (2.4.11).
vi.mock('@/hooks/useAuthUser', () => ({ AUTH_USER_QUERY_KEY: ['auth-user'], useAuthUser: () => ({ data: null }) }));
vi.mock('@/components/ContactDialog', () => ({ ContactDialog: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock('@/lib/api', () => ({ auth: { signOut: vi.fn() } }));
afterEach(cleanup);

function Page() {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Header />
        <main><h1>Contenu</h1><button type="button">Première action</button></main>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

it('le premier arrêt de tabulation mène au contenu principal, après la navigation', async () => {
  const user = userEvent.setup();
  render(<Page />);
  await user.tab();
  const skip = screen.getByRole('link', { name: 'Aller au contenu principal' });
  expect(skip).toHaveFocus();
  await user.keyboard('{Enter}');
  const main = screen.getByRole('main');
  expect(main).toHaveFocus();
  expect(main).toHaveAttribute('tabindex', '-1');
  await user.tab();
  expect(screen.getByRole('button', { name: 'Première action' })).toHaveFocus();
});

function Measured({ height }: { height: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useElementHeightVar(ref, '--test-height');
  return <div ref={ref} data-height={height} />;
}

it('la hauteur de l’élément fixe est publiée dans une variable CSS, puis retirée', () => {
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 72 } as DOMRect);
  const { unmount } = render(<Measured height={72} />);
  expect(document.documentElement.style.getPropertyValue('--test-height')).toBe('72px');
  unmount();
  expect(document.documentElement.style.getPropertyValue('--test-height')).toBe('');
  spy.mockRestore();
});

it('le défilement réserve la hauteur de l’en-tête et du bandeau PWA', () => {
  const css = readFileSync('src/index.css', 'utf8');
  expect(css).toMatch(/scroll-padding-top:\s*calc\(var\(--app-header-height/);
  expect(css).toMatch(/scroll-padding-bottom:\s*calc\(var\(--pwa-banner-height/);
  expect(readFileSync('src/components/Header.tsx', 'utf8')).toMatch(/useElementHeightVar\(headerRef, '--app-header-height'\)/);
});
