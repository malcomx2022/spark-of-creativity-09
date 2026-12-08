import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { LoadingState } from '@/components/LoadingState';
import { AppointmentSelectionDialog } from '@/components/dashboard/practitioner/AppointmentSelectionDialog';
import { PaymentAttemptsHistory } from '@/components/PaymentAttemptsHistory';

// Document 15 §35 : les zones de chargement sont annoncées (WCAG 4.1.3).
vi.mock('@/hooks/useAppointments', () => ({ usePractitionerAppointments: () => ({ isLoading: true, data: undefined }) }));
vi.mock('@/hooks/useConsultationReports', () => ({ useConsultationReportByAppointment: () => ({ data: null }) }));
vi.mock('@/hooks/usePaymentAttempts', () => ({ usePaymentAttempts: () => ({ isLoading: true, data: undefined }) }));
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

// Document 15 §37 : mêmes règles pour les indicateurs des listes, fenêtres, champs et paiements.
const BUTTONS = /^(Button|button|AlertDialogAction|AlertDialogCancel|DropdownMenuItem|SelectItem|a|Link)$/;
/** Icône d'état dans une liste, accompagnée de son libellé : décorative, sans zone annoncée. */
const STATUS_ICONS = new Set(['components/PaymentAttemptsHistory.tsx', 'components/AddressSearchInput.tsx']);

it('chaque indicateur hors bouton est décoratif et placé dans une zone annoncée', () => {
  const offenders: string[] = [];
  const announces = (node: ts.Node): boolean => {
    const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
    if (opening && (/^(LoadingState|Alert)$/.test(opening.tagName.getText())
      || opening.attributes.properties.some((a) => a.name?.getText() === 'role' && /status|alert/.test(a.getText())))) return true;
    return ts.forEachChild(node, (child) => (announces(child) ? true : undefined)) ?? false;
  };
  for (const file of (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && !f.includes('__tests__') && !f.startsWith(join('components', 'ui')))) {
    const source = ts.createSourceFile(file, readFileSync(join('src', file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node, parents: ts.JsxElement[]) => {
      const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
      if (opening) {
        const attributes = opening.attributes.properties;
        const spins = attributes.some((a) => a.name?.getText() === 'className' && /animate-spin/.test(a.getText()));
        if (spins && !parents.some((p) => BUTTONS.test(p.openingElement.tagName.getText()))) {
          const hidden = attributes.some((a) => a.name?.getText() === 'aria-hidden');
          // Zone annoncée : un ancêtre, ou le conteneur (ou son parent) qui porte le texte d'état.
          const announced = STATUS_ICONS.has(file) || parents.some((p) => {
            const o = p.openingElement;
            return /^(LoadingState|Alert)$/.test(o.tagName.getText())
              || o.attributes.properties.some((a) => a.name?.getText() === 'role' && /status|alert/.test(a.getText()));
          }) || parents.slice(-2).some((p) => announces(p));
          if (!hidden || !announced) offenders.push(`src/${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
        }
      }
      ts.forEachChild(node, (child) => visit(child, ts.isJsxElement(node) ? [...parents, node] : parents));
    };
    visit(source, []);
  }
  expect(offenders).toEqual([]);
});

it('fenêtre de sélection et historique des tentatives : le chargement est annoncé', () => {
  render(<AppointmentSelectionDialog open onOpenChange={vi.fn()} practitionerId="pr1" onSelectAppointment={vi.fn()} />);
  expect(screen.getByRole('status')).toHaveTextContent('Chargement des consultations…');
  cleanup();
  render(<PaymentAttemptsHistory appointmentId="apt-1" />);
  expect(screen.getByRole('status')).toHaveTextContent('Chargement de l’historique des tentatives…');
});
