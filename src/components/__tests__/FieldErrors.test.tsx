import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PhoneInput } from '@/components/ui/phone-input';
import { AddressSearchInput } from '@/components/AddressSearchInput';
import { FileUploadInput } from '@/components/FileUploadInput';
import { GroupSessionForm, type GroupSessionFormData } from '@/components/coach/GroupSessionForm';

// Document 15 §32 : un lecteur d'écran doit annoncer l'erreur d'un champ avec le champ lui-même.
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: null }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
afterEach(cleanup);

const sourceFiles = () => (readdirSync('src', { recursive: true }) as string[])
  .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__'));

it('chaque message d’erreur de champ porte l’identifiant que le champ référence', () => {
  const offenders: string[] = [];
  for (const file of sourceFiles()) {
    readFileSync(join('src', file), 'utf8').split('\n').forEach((line, index) => {
      if (/<p [^>]*text-destructive[^>]*>\{\w+(\.\w+)*[Ee]rrors\.\w+\}<\/p>/.test(line) && !line.includes('id={fieldErrorId(')) {
        offenders.push(`src/${file}:${index + 1}`);
      }
    });
  }
  expect(offenders).toEqual([]);
});

const sessionData: GroupSessionFormData = {
  session_name: '', session_type: 'groupe', max_participants: 10, min_participants: 3, scheduled_date: '',
  start_time: '', end_time: '', price_per_person: 10000, location: '', description: '',
};

it('formulaire de séance : chaque champ en erreur est invalide et décrit par son message', () => {
  const errors = {
    session_name: 'Nom requis', price_per_person: 'Prix trop bas', scheduled_date: 'Date requise',
    location: 'Lieu requis', description: 'Description trop longue',
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GroupSessionForm formData={sessionData} onChange={vi.fn()} fieldErrors={errors} />
    </QueryClientProvider>,
  );
  for (const [id, message] of Object.entries(errors)) {
    const field = document.getElementById(id) as HTMLElement;
    expect(field, id).toHaveAttribute('aria-invalid', 'true');
    expect(field, id).toHaveAccessibleDescription(message);
  }
  // Le lieu (sans identifiant fourni auparavant) est relié à son libellé, avec un seul astérisque.
  const location = document.getElementById('location') as HTMLInputElement;
  expect(screen.getByLabelText(/^Lieu/)).toBe(location);
  expect(location.labels?.[0].textContent?.replace(/\s+/g, ' ').trim()).toBe('Lieu *');
  // Un champ sans erreur n'est ni invalide ni décrit.
  expect(document.getElementById('start_time')).not.toHaveAttribute('aria-invalid');
  expect(document.getElementById('start_time')).not.toHaveAttribute('aria-describedby');
});

it('adresse sans identifiant fourni : libellé et erreur reliés au champ', () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AddressSearchInput label="Adresse" value="" onChange={vi.fn()} error="Adresse introuvable" /></QueryClientProvider>);
  const field = screen.getByLabelText('Adresse');
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(field).toHaveAccessibleDescription('Adresse introuvable');
});

it('téléphone : aide de format puis erreur décrivent le champ, sans écraser une description externe', () => {
  const { rerender } = render(<PhoneInput aria-label="Téléphone" value="" onChange={vi.fn()} localNumberLength={10} />);
  const field = screen.getByLabelText('Téléphone');
  expect(field).toHaveAccessibleDescription('Saisissez 10 chiffres sans espaces');
  expect(field).not.toHaveAttribute('aria-invalid');

  rerender(
    <>
      <PhoneInput aria-label="Téléphone" value="" onChange={vi.fn()} localNumberLength={10} error="Numéro invalide" aria-describedby="externe" />
      <p id="externe">Numéro béninois.</p>
    </>,
  );
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(field).toHaveAccessibleDescription('Numéro béninois. Numéro invalide');
});

it('pièce jointe : l’erreur décrit le champ fichier', () => {
  render(<FileUploadInput id="doc" label="Diplôme" file={null} onChange={vi.fn()} error="Fichier trop volumineux" />);
  const field = document.getElementById('doc') as HTMLElement;
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(field).toHaveAccessibleDescription('Fichier trop volumineux');
});
