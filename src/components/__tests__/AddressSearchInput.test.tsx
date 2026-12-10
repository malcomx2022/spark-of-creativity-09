import { afterEach, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { cleanup, render as rtlRender, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { AddressSearchInput } from '../AddressSearchInput';

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));

afterEach(cleanup);

// Le jeton Mapbox est lu dans la configuration publique partagée (TanStack Query), comme sous App.
const render = (ui: ReactElement) => rtlRender(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>,
);

it('un champ obligatoire affiche un seul astérisque, de la couleur du libellé', () => {
  render(<AddressSearchInput label="Adresse complète" value="" onChange={vi.fn()} required />);
  const label = screen.getByText('Adresse complète', { exact: false });
  expect(label.textContent?.match(/\*/g)).toHaveLength(1);
  // Convention de l'application : astérisque sans couleur propre (aucun élément rouge dans le libellé).
  expect(label.querySelector('.text-destructive')).toBeNull();
});

it('saisie libre (inscription patient) : le texte tapé est transmis sans choisir de suggestion', async () => {
  const onChange = vi.fn();
  function Harness() {
    const [address, setAddress] = useState('');
    return (
      <AddressSearchInput
        id="address"
        label="Adresse complète"
        value={address}
        onChange={(location) => { setAddress(location.address); onChange(location); }}
        required
        allowFreeText
        error="L'adresse doit contenir au moins 10 caractères"
      />
    );
  }
  render(<Harness />);
  const input = screen.getByLabelText(/Adresse complète/);
  expect(input).toHaveAttribute('id', 'address');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveClass('border-destructive');
  await userEvent.type(input, 'Carré 1027 Djidjè Cotonou');
  expect(onChange).toHaveBeenLastCalledWith({ address: 'Carré 1027 Djidjè Cotonou' });
  expect(input).toHaveValue('Carré 1027 Djidjè Cotonou');
  expect(input).toHaveFocus();
});

it('sans saisie libre (praticien : coordonnées GPS requises), le texte tapé seul ne remplit pas le champ', async () => {
  const onChange = vi.fn();
  render(<AddressSearchInput label="Adresse" value="" onChange={onChange} />);
  await userEvent.type(screen.getByRole('textbox'), 'Cotonou centre');
  expect(onChange).not.toHaveBeenCalled();
});

it('le conteneur du champ ne porte pas les attributs ARIA d’un bouton (ancre, pas déclencheur)', async () => {
  const { container } = render(<AddressSearchInput id="address" label="Adresse" value="" onChange={vi.fn()} />);
  expect(container.querySelector('[aria-haspopup], div[type="button"]')).toBeNull();
  // Le clic dans le champ ouvre toujours la liste (aucune régression d'ouverture).
  await userEvent.click(screen.getByLabelText('Adresse'));
  expect(document.querySelector('[data-radix-popper-content-wrapper]')).not.toBeNull();
});
