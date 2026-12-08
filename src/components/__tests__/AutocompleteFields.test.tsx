import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PhoneInput } from '@/components/ui/phone-input';

/**
 * Document 15 §43 : les champs qui recueillent une donnée personnelle déclarent leur finalité (WCAG 1.3.5).
 * - Donnée de l'utilisateur : jeton `autocomplete` (`name`, `email`, `tel`, `postal-code`…). Le navigateur et les
 *   aides techniques peuvent la remplir ou l'illustrer.
 * - Donnée d'un tiers (contact d'urgence, médecin, nouvel administrateur) : `off`, pour que le navigateur n'y insère
 *   pas le nom ou le numéro de l'utilisateur.
 */
afterEach(cleanup);

const sourceFiles = () => (readdirSync('src', { recursive: true }) as string[])
  .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__') && !file.startsWith(join('components', 'ui')));

const PERSONAL_ID = /name|phone|email|address|city|postal/i;

it('chaque champ de donnée personnelle déclare son autocomplete', () => {
  const offenders: string[] = [];
  let checked = 0;
  for (const file of sourceFiles()) {
    const source = ts.createSourceFile(file, readFileSync(join('src', file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
      const tag = opening?.tagName.getText() ?? '';
      if (opening && /^(Input|input|PhoneInput)$/.test(tag)) {
        const attributes = opening.attributes.properties;
        const value = (name: string) => attributes.filter(ts.isJsxAttribute)
          .find((attribute) => attribute.name.getText() === name)?.initializer?.getText().replace(/^[{'"]+|[}'"]+$/g, '') ?? '';
        const personal = tag === 'PhoneInput' || /^(email|tel|password)$/.test(value('type'))
          || PERSONAL_ID.test(value('id')) || PERSONAL_ID.test(value('name'));
        // Un composant qui reçoit ses props par décomposition (`{...field}`) les déclare chez l'appelant.
        if (personal && !attributes.some(ts.isJsxSpreadAttribute)) {
          checked += 1;
          if (!value('autoComplete')) offenders.push(`src/${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${value('id')}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  expect(checked).toBeGreaterThan(30);
  expect(offenders).toEqual([]);
});

it('les champs du payeur ont les jetons du payeur, ceux d’un tiers sont exclus du remplissage', () => {
  const tokens = (file: string) => [...readFileSync(file, 'utf8').matchAll(/id="([\w-]+)"\s+autoComplete="([\w-]+)"/g)]
    .map(([, id, token]) => `${id}=${token}`);
  expect(tokens('src/components/FedaPayWidget.tsx')).toEqual(expect.arrayContaining(['payerName=name', 'payerEmail=email', 'phone=tel']));
  expect(tokens('src/components/PaymentDialog.tsx')).toEqual(expect.arrayContaining(['payer-name=name', 'payer-email=email', 'phone=tel']));
  expect(tokens('src/components/AddAddressDialog.tsx')).toEqual(expect.arrayContaining(['city=address-level2', 'postal_code=postal-code']));
  expect(tokens('src/components/AddEmergencyContactDialog.tsx')).toEqual(['name=off', 'phone=off']);
});

it('PhoneInput transmet autocomplete au champ', () => {
  render(<PhoneInput id="numero" aria-label="Téléphone" value="" onChange={vi.fn()} autoComplete="tel" />);
  expect(screen.getByLabelText('Téléphone')).toHaveAttribute('autocomplete', 'tel');
});
