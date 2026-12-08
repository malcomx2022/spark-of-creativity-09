import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PasswordInput } from '../password-input';

afterEach(cleanup);

it('masque le mot de passe par défaut et l\'affiche au clic, sans soumettre le formulaire', async () => {
  const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
  render(
    <form onSubmit={onSubmit}>
      <label htmlFor="password">Mot de passe</label>
      <PasswordInput id="password" defaultValue="Secret#2026" />
    </form>,
  );
  const input = screen.getByLabelText('Mot de passe');
  expect(input).toHaveAttribute('type', 'password');

  const toggle = screen.getByRole('button', { name: 'Afficher le mot de passe' });
  expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(toggle);
  expect(input).toHaveAttribute('type', 'text');
  expect(screen.getByRole('button', { name: 'Masquer le mot de passe' })).toHaveAttribute('aria-pressed', 'true');
  expect(onSubmit).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: 'Masquer le mot de passe' }));
  expect(input).toHaveAttribute('type', 'password');
});
