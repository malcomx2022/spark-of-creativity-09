import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AddressSearchInput } from '../AddressSearchInput';

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));

afterEach(cleanup);

const mark = () => screen.getByText('*', { selector: 'span' });

it('un champ obligatoire affiche un seul astérisque (ajouté par le composant)', () => {
  render(<AddressSearchInput label="Adresse complète" value="" onChange={vi.fn()} required />);
  const label = screen.getByText('Adresse complète', { exact: false });
  expect(label.textContent?.match(/\*/g)).toHaveLength(1);
});

it('astérisque rouge par défaut, couleur du libellé sur demande (inscription patient)', () => {
  const { unmount } = render(<AddressSearchInput label="Adresse" value="" onChange={vi.fn()} required />);
  expect(mark()).toHaveClass('text-destructive');
  unmount();
  render(<AddressSearchInput label="Adresse" value="" onChange={vi.fn()} required requiredMarkClassName="" />);
  expect(mark()).not.toHaveClass('text-destructive');
  expect(mark()).not.toHaveAttribute('class');
});
