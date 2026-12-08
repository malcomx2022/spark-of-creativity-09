import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, it } from 'vitest';
import { ROUTES } from '@/lib/routes';

// Liens internes écrits en dur (navigate, <Link to>, href, window.location) : chacun doit
// correspondre à une route déclarée dans App.tsx, sinon l'utilisateur tombe sur la page 404.
const SRC = join(__dirname, '..', '..');
const app = readFileSync(join(SRC, 'App.tsx'), 'utf8');
const declared = [...app.matchAll(/<Route path="([^"*]+)"/g)].map(match => match[1]);
// Les redirections d'anciennes adresses servent aux favoris : le code doit viser la route actuelle.
const legacy = [...app.matchAll(/<Route path="([^"]+)" element=\{<LegacyRedirect/g)].map(match => match[1]);
const matchers = declared.filter(path => !legacy.includes(path)).map(path => new RegExp(`^${path.replace(/:[^/]+/g, '[^/]+')}$`));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : sources(full);
    return /\.(tsx?)$/.test(name) && !/\.test\./.test(name) ? [full] : [];
  });
}

const LINK = /(?:navigate\(|\bto=\{?|href=\{?|location\.(?:href\s*=|assign\(|replace\())\s*[`'"](\/[^`'"$?#]*)/g;
const ROUTE_CONSTANT = /navigate\(\s*ROUTES\.([A-Z_]+)/g;

it('chaque lien interne vise une route déclarée', () => {
  const broken: string[] = [];
  for (const file of sources(SRC)) {
    const text = readFileSync(file, 'utf8');
    const targets = [
      ...[...text.matchAll(LINK)].map(match => match[1]),
      ...[...text.matchAll(ROUTE_CONSTANT)].map(match => ROUTES[match[1] as keyof typeof ROUTES]),
    ];
    for (const target of targets) {
      if (!matchers.some(matcher => matcher.test(target))) broken.push(`${relative(SRC, file)} → ${target}`);
    }
  }
  expect(broken).toEqual([]);
});

it('les anciennes adresses connues restent redirigées', () => {
  expect(legacy).toEqual(expect.arrayContaining(['/patient-dashboard', '/practitioner/signup']));
});
