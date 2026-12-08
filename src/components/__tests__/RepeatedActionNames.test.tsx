import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

/**
 * Document 15 §42 : un bouton à texte répété sur chaque ligne d'une liste (« Voir », « Gérer », « Payer
 * maintenant »…) précise l'élément visé dans son nom accessible. Le nom commence par le texte visible, pour la
 * commande vocale (WCAG 2.5.3), puis nomme la ligne (WCAG 2.4.6, 2.4.9).
 */
const sourceFiles = () => (readdirSync('src', { recursive: true }) as string[])
  .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__') && !file.startsWith(join('components', 'ui')));

/** Texte visible constant d'un élément : texte JSX direct, icônes et conditions ignorées. */
function constantText(node: ts.JsxElement) {
  let text = '';
  for (const child of node.children) {
    if (ts.isJsxText(child)) text += child.text;
    else if (ts.isJsxExpression(child) && child.expression && !ts.isJsxElement(child.expression)
      && !ts.isJsxSelfClosingElement(child.expression) && !ts.isConditionalExpression(child.expression)
      && !ts.isBinaryExpression(child.expression)) return null;
  }
  return text.replace(/\s+/g, ' ').trim() || null;
}

function repeatedActions() {
  const found: Array<{ where: string; text: string; label: ts.JsxAttribute | undefined }> = [];
  for (const file of sourceFiles()) {
    const source = ts.createSourceFile(file, readFileSync(join('src', file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node, inList: boolean) => {
      if (inList && ts.isJsxElement(node) && /^(Button|button|a)$/.test(node.openingElement.tagName.getText())) {
        const text = constantText(node);
        if (text) {
          const label = node.openingElement.attributes.properties.filter(ts.isJsxAttribute)
            .find((attribute) => attribute.name.getText() === 'aria-label');
          found.push({ where: `src/${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`, text, label });
        }
      }
      const entersList = ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
        && node.expression.name.text === 'map';
      ts.forEachChild(node, (child) => visit(child, inList || entersList));
    };
    visit(source, false);
  }
  return found;
}

it('les boutons à texte répétés dans une liste nomment leur ligne', () => {
  const actions = repeatedActions();
  expect(actions.length).toBeGreaterThan(30);
  const offenders = actions
    .filter(({ label }) => !label?.initializer || !ts.isJsxExpression(label.initializer)
      || !label.initializer.expression || ts.isStringLiteralLike(label.initializer.expression))
    .map(({ where, text }) => `${where} ${text}`);
  expect(offenders).toEqual([]);
});

it('le nom accessible commence par le texte visible du bouton', () => {
  const mismatched = repeatedActions()
    .filter(({ label }) => label?.initializer && ts.isJsxExpression(label.initializer)
      && label.initializer.expression && ts.isTemplateExpression(label.initializer.expression))
    .filter(({ text, label }) => {
      const head = (label!.initializer as ts.JsxExpression).expression as ts.TemplateExpression;
      return !head.head.text.toLowerCase().startsWith(text.toLowerCase());
    })
    .map(({ where, text }) => `${where} ${text}`);
  expect(mismatched).toEqual([]);
});
