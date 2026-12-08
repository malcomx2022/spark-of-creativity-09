import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

// Document 15 §29 : à 320 px, un en-tête « titre + bouton » sur une seule ligne sortait de l'écran
// (« Actualiser », « Ajouter un créneau », « Gérer »…). Ces rangées doivent pouvoir passer à la ligne.
afterEach(cleanup);

const sourceFiles = () => (readdirSync('src', { recursive: true }) as string[])
  .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__') && !file.startsWith(join('components', 'ui')));

it('aucun en-tête « titre + action » sur une ligne insécable', () => {
  const offenders: string[] = [];
  for (const file of sourceFiles()) {
    const lines = readFileSync(join('src', file), 'utf8').split('\n');
    lines.forEach((line, index) => {
      if (line.trim() !== '<div className="flex items-center justify-between">') return;
      const next = lines[index + 1]?.trim() ?? '';
      const title = lines[index + 2] ?? '';
      const block = lines.slice(index, index + 30).join('\n');
      const isHeader = /^<div( className="flex items-center gap-[23]")?>$/.test(next) && /<h2|<CardTitle/.test(title);
      if (isHeader && /<Button|Dialog|<Badge/.test(block)) offenders.push(`src/${file}:${index + 1}`);
    });
  }
  expect(offenders).toEqual([]);
});

it('cases à cocher et boutons radio : zone tactile élargie sans changer le dessin', () => {
  render(
    <>
      <Checkbox aria-label="Accepter" />
      <RadioGroup aria-label="Choix"><RadioGroupItem value="a" aria-label="A" /></RadioGroup>
    </>,
  );
  for (const control of [screen.getByRole('checkbox'), screen.getByRole('radio')]) {
    expect(control).toHaveClass('h-4', 'w-4', 'relative', 'after:absolute', 'after:-inset-1.5');
  }
});
