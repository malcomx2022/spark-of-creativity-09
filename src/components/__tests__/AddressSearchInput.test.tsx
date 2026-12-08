import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AddressSearchInput } from '../AddressSearchInput';

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));

afterEach(cleanup);

it('un champ obligatoire affiche un seul astérisque, de la couleur du libellé', () => {
  render(<AddressSearchInput label="Adresse complète" value="" onChange={vi.fn()} required />);
  const label = screen.getByText('Adresse complète', { exact: false });
  expect(label.textContent?.match(/\*/g)).toHaveLength(1);
  // Convention de l'application : astérisque sans couleur propre (aucun élément rouge dans le libellé).
  expect(label.querySelector('.text-destructive')).toBeNull();
});
