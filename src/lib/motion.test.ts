import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { prefersReducedMotion, scrollBehavior } from '@/lib/motion';

// Document 15 §34 : préférence système « réduire les animations ».
afterEach(() => vi.unstubAllGlobals());

const stubMotion = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' }));

it('défilement instantané si les animations sont réduites, fluide sinon', () => {
  stubMotion(true);
  expect(prefersReducedMotion()).toBe(true);
  expect(scrollBehavior()).toBe('auto');
  stubMotion(false);
  expect(scrollBehavior()).toBe('smooth');
});

it('sans matchMedia (ancien navigateur, tests) : comportement fluide par défaut', () => {
  vi.stubGlobal('matchMedia', undefined);
  expect(scrollBehavior()).toBe('smooth');
});

it('aucun défilement programmé ne force « smooth »', () => {
  const offenders = (readdirSync('src', { recursive: true }) as string[])
    .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__') && !file.endsWith('.test.ts') && !file.endsWith('.test.tsx'))
    .filter((file) => /behavior:\s*['"]smooth['"]/.test(readFileSync(join('src', file), 'utf8')));
  expect(offenders).toEqual([]);
});

it('la feuille de style neutralise les animations décoratives et garde les indicateurs de chargement', () => {
  const css = readFileSync('src/index.css', 'utf8');
  const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  expect(block).toMatch(/animation-duration:\s*0\.01ms !important/);
  expect(block).toMatch(/animation-iteration-count:\s*1 !important/);
  expect(block).toMatch(/transition-duration:\s*0\.01ms !important/);
  expect(block).toMatch(/\.animate-spin\s*\{[^}]*animation-iteration-count:\s*infinite !important/);
});
