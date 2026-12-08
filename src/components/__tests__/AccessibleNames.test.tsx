import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toast, ToastClose, ToastProvider, ToastViewport } from '@/components/ui/toast';
import { Progress } from '@/components/ui/progress';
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
    yield { index, line: source.slice(0, index).split('\n').length, attributes, body };
    index = end;
  }
}

const sourceFiles = () => (readdirSync('src', { recursive: true }) as string[])
  .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__') && !file.startsWith(join('components', 'ui')));

it('chaque bouton réduit à une icône porte un nom accessible (aria-label ou title)', () => {
  const offenders: string[] = [];
  for (const file of sourceFiles()) {
    const source = readFileSync(join('src', file), 'utf8');
    for (const name of ['Button', 'button']) {
      for (const { line, attributes, body } of buttonTags(source, name)) {
        if (/aria-label|asChild|title=/.test(attributes)) continue;
        const text = body
          .replace(/<[A-Z]\w*[^>]*?\/>/g, '')
          .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
          .replace(/<\/?>/g, '')
          .replace(/\s/g, '')
          // §36 : une icône conditionnelle (`{copié ? <Check /> : <Copy />}`) n'est pas un texte.
          .replace(/`[^`]*`/g, "''")
          .replace(/\{[^{}]*(\?\(?\)?:\(?\)?|&&\(?\)?)\}/g, '');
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

// Document 15 §27 : une liste Radix (rôle combobox) ne tire pas son nom du texte affiché.
it('chaque liste déroulante est reliée à un libellé (id, aria-label) ou à un champ de formulaire', () => {
  const offenders: string[] = [];
  for (const file of sourceFiles()) {
    const source = readFileSync(join('src', file), 'utf8');
    for (const { index, line, attributes } of buttonTags(source, 'SelectTrigger')) {
      if (/\b(id|aria-label|aria-labelledby)=/.test(attributes)) continue;
      // <FormControl> transmet l'id du <FormLabel> au déclencheur.
      if (/<FormControl>\s*$/.test(source.slice(0, index))) continue;
      offenders.push(`src/${file}:${line}`);
    }
  }
  expect(offenders).toEqual([]);
});

it('la barre de progression expose sa valeur (plus d’état « indéterminé »)', () => {
  render(<Progress value={40} aria-label="Complétion du profil" />);
  const bar = screen.getByRole('progressbar', { name: 'Complétion du profil' });
  expect(bar).toHaveAttribute('aria-valuenow', '40');
  expect(bar).toHaveAttribute('data-state', 'loading');
});

const hslToRgb = (h: number, s: number, l: number) => {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => { const k = (n + h / 30) % 12; return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
};
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

it('couleurs du thème clair : texte ≥ 4,5:1 (WCAG AA)', () => {
  const css = readFileSync('src/index.css', 'utf8');
  const light = css.slice(css.indexOf(':root'), css.indexOf('.dark'));
  const token = (name: string) => {
    const match = light.match(new RegExp(`--${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%`));
    if (!match) throw new Error(`jeton --${name} introuvable`);
    return hslToRgb(Number(match[1]), Number(match[2]), Number(match[3]));
  };
  const pairs: Array<[string, string]> = [
    ['primary-foreground', 'primary'], ['primary', 'background'], ['muted-foreground', 'muted'],
    ['muted-foreground', 'background'], ['destructive-foreground', 'destructive'], ['urgent-foreground', 'urgent'],
  ];
  for (const [fg, bg] of pairs) expect(contrast(token(fg), token(bg)), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
});

/**
 * §40 : dans une liste (`.map`), un bouton réduit à une icône porte un nom propre à sa ligne. Sinon un lecteur
 * d'écran annonce « Supprimer le contact » sur chaque ligne sans dire lequel (WCAG 2.4.6, 2.4.9).
 */
it('les boutons d’icône répétés dans une liste nomment leur ligne', () => {
  const offenders: string[] = [];
  for (const file of sourceFiles()) {
    const source = ts.createSourceFile(file, readFileSync(join('src', file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node, inList: boolean) => {
      const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
      if (opening && inList && /^(Button|button|a)$/.test(opening.tagName.getText())) {
        const attributes = opening.attributes.properties.filter(ts.isJsxAttribute);
        // `asChild` : l'élément enfant (lien) porte le nom et est contrôlé à son tour.
        const asChild = attributes.some((attribute) => attribute.name.getText() === 'asChild');
        const name = attributes.find((attribute) => attribute.name.getText() === 'aria-label')
          ?? attributes.find((attribute) => attribute.name.getText() === 'title');
        const hasText = ts.isJsxElement(node) && node.children.some((child) => (ts.isJsxText(child) && child.text.trim())
          || (ts.isJsxExpression(child) && child.expression && !ts.isJsxElement(child.expression)
            && !ts.isConditionalExpression(child.expression) && !ts.isBinaryExpression(child.expression)));
        if (!asChild && !hasText && name?.initializer && ts.isStringLiteral(name.initializer)) {
          offenders.push(`src/${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${name.initializer.text}`);
        }
      }
      const entersList = ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
        && node.expression.name.text === 'map';
      ts.forEachChild(node, (child) => visit(child, inList || entersList));
    };
    visit(source, false);
  }
  expect(offenders).toEqual([]);
});

/**
 * §41 : texte blanc (opaque ou `text-white/90`) sur les fonds en dégradé et au survol du bouton `patient`. Chaque
 * couleur d'arrêt est contrôlée : le contraste d'un dégradé est celui de son arrêt le plus défavorable.
 */
it('fonds en dégradé sous texte blanc : chaque arrêt ≥ 4,5:1', () => {
  const css = readFileSync('src/index.css', 'utf8');
  const light = css.slice(css.indexOf(':root'), css.indexOf('.dark'));
  const token = (name: string) => {
    const match = light.match(new RegExp(`--${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%`));
    if (!match) throw new Error(`jeton --${name} introuvable`);
    return hslToRgb(Number(match[1]), Number(match[2]), Number(match[3]));
  };
  const stops = (rule: string) => {
    const body = css.match(new RegExp(`\\.${rule}\\s*\\{[^}]*\\}`))?.[0] ?? '';
    return [...body.matchAll(/var\(--([\w-]+)\)/g)].map((match) => match[1]);
  };
  const white = [1, 1, 1];
  const white90 = (bg: number[]) => bg.map((channel) => 0.9 + 0.1 * channel);
  const gradients = [...stops('gradient-primary'), ...stops('gradient-hero')];
  for (const name of gradients) {
    expect(contrast(white, token(name)), `blanc sur ${name}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(white90(token(name)), token(name)), `blanc 90 % sur ${name}`).toBeGreaterThanOrEqual(4.5);
  }
  // Survol du bouton `patient` (texte blanc opaque).
  expect(contrast(white, token('primary-light')), 'blanc sur primary-light').toBeGreaterThanOrEqual(4.5);
  expect(gradients).toEqual(['primary', 'primary-deep', 'primary', 'secondary-deep']);
});
