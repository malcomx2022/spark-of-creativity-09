import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pressableProps } from '@/lib/pressable';
import { AppointmentSelectionDialog } from '@/components/dashboard/practitioner/AppointmentSelectionDialog';

// Document 15 §36 : toute action proposée à la souris l'est aussi au clavier (WCAG 2.1.1, 4.1.2).
vi.mock('@/hooks/useAppointments', () => ({
  usePractitionerAppointments: () => ({
    isLoading: false,
    data: {
      data: [
        { id: 'apt-1', patientName: 'Awa Patiente', date: '2026-12-01', time: '10:00', reason: 'Pansement', status: 'completed' },
        { id: 'apt-2', patientName: 'Koffi Patient', date: '2026-12-02', time: '11:00', reason: 'Suivi', status: 'completed' },
      ],
    },
  }),
}));
vi.mock('@/hooks/useConsultationReports', () => ({
  useConsultationReportByAppointment: (id: string) => ({ data: id === 'apt-2' ? { id: 'report-2' } : null }),
}));
afterEach(cleanup);

function Zone({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <div {...pressableProps(onPress, { disabled })} aria-label="Zone">
      <input aria-label="Champ intérieur" />
    </div>
  );
}

it('zone cliquable : bouton focalisable, activé par Entrée et Espace, pas par une saisie intérieure', async () => {
  const user = userEvent.setup();
  const onPress = vi.fn();
  render(<Zone onPress={onPress} />);
  const zone = screen.getByRole('button', { name: 'Zone' });
  await user.tab();
  expect(zone).toHaveFocus();
  await user.keyboard('{Enter}');
  await user.keyboard(' ');
  expect(onPress).toHaveBeenCalledTimes(2);
  screen.getByLabelText('Champ intérieur').focus();
  await user.keyboard('a b{Enter}');
  expect(onPress).toHaveBeenCalledTimes(2);
  await user.click(zone);
  expect(onPress).toHaveBeenCalledTimes(3);
});

it('zone désactivée : annoncée comme telle et sans effet', async () => {
  const user = userEvent.setup();
  const onPress = vi.fn();
  render(<Zone onPress={onPress} disabled />);
  const zone = screen.getByRole('button', { name: 'Zone' });
  expect(zone).toHaveAttribute('aria-disabled', 'true');
  zone.focus();
  await user.keyboard('{Enter}');
  await user.click(zone);
  expect(onPress).not.toHaveBeenCalled();
});

it('rapport de consultation : le praticien choisit la consultation au clavier', async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  render(<AppointmentSelectionDialog open onOpenChange={vi.fn()} practitionerId="pr1" onSelectAppointment={onSelect} />);
  const [first, withReport] = screen.getAllByRole('button').filter((button) => /Patient/.test(button.textContent ?? ''));
  expect(withReport).toHaveAttribute('aria-disabled', 'true');
  first.focus();
  await user.keyboard('{Enter}');
  expect(onSelect).toHaveBeenCalledWith('apt-1', 'Awa Patiente', '2026-12-01');
  withReport.focus();
  await user.keyboard('{Enter}');
  expect(onSelect).toHaveBeenCalledTimes(1);
});

const sourceFiles = () => (readdirSync('src', { recursive: true }) as string[])
  .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__') && !file.startsWith(join('components', 'ui')));

/** Éléments natifs ou composants qui sont déjà des commandes clavier. */
const INTERACTIVE = /^(a|button|input|select|textarea|label|summary|Button|Link|NavLink|Input|Textarea|Checkbox|Switch|RadioGroupItem|TabsTrigger|DropdownMenuItem|SelectItem|AlertDialogAction|AlertDialogCancel|ToastAction)$/;

it('aucun élément non interactif ne porte un clic sans équivalent clavier', () => {
  const offenders: string[] = [];
  for (const file of sourceFiles()) {
    const source = ts.createSourceFile(file, readFileSync(join('src', file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
      if (opening && !INTERACTIVE.test(opening.tagName.getText())) {
        const attributes = opening.attributes.properties;
        const hasClick = attributes.some((attribute) => attribute.name?.getText() === 'onClick');
        // Rôle explicite (pressableProps, role="…") ou commande intérieure dont le clic remonte.
        const keyboardReady = attributes.some((attribute) => attribute.name?.getText() === 'role'
          || (ts.isJsxSpreadAttribute(attribute) && /pressableProps\(|role:/.test(attribute.expression.getText())))
          || (ts.isJsxElement(node) && /<(Button|button|input|a)\b/.test(node.children.map((child) => child.getText()).join('')));
        if (hasClick && !keyboardReady) {
          offenders.push(`src/${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  expect(offenders).toEqual([]);
});

it('les cartes de l’espace patient ne réagissent plus seulement à Entrée', () => {
  const dashboard = readFileSync('src/pages/PatientDashboard.tsx', 'utf8');
  expect(dashboard).not.toMatch(/e\.key === 'Enter' &&/);
  // 12 cartes depuis la carte « Signalements » (document 15 §101), chacune signale l'onglet affiché.
  expect(dashboard.match(/pressableProps\(\(\) => setActiveTab\(/g)).toHaveLength(12);
  expect(dashboard.match(/aria-current=\{activeTab === "/g)).toHaveLength(12);
});

it('dépôt de fichier : le champ masqué montre son focus clavier sur la zone', () => {
  const upload = readFileSync('src/components/FileUploadInput.tsx', 'utf8');
  expect(upload).toMatch(/has-\[:focus-visible\]:ring-2/);
});
