import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProfessionalProfileSection } from '@/components/dashboard/practitioner/ProfessionalProfileSection';
import type { PractitionerProfile } from '@/types/practitioner';

const mocks = vi.hoisted(() => ({ patch: vi.fn(), toast: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { patch: mocks.patch, get: vi.fn() }, errorMessage: (_e: unknown, f: string) => f }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/components/dashboard/AvatarUpload', () => ({ AvatarUpload: () => null }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const practitioner = {
  id: 'p1', user_id: 'u1', name: 'Praticien Recette', kyc_status: 'pending', bio: 'Bio',
  years_experience: 5, intervention_radius: 10, diplomas: [], languages: [], communes_served: [],
} as unknown as PractitionerProfile;

async function editMode() {
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><ProfessionalProfileSection practitionerId="p1" practitionerData={practitioner} /></QueryClientProvider>);
  await user.click(screen.getByRole('button', { name: 'Modifier' }));
  return user;
}

// Document 15 §69 : un champ vidé devenait NaN, partait en null, et l'API répondait en anglais.
it('champ numérique vidé : message français, aucun envoi', async () => {
  const user = await editMode();
  await user.clear(screen.getByLabelText("Années d'expérience"));
  await user.click(screen.getByRole('button', { name: 'Sauvegarder' }));

  expect(mocks.patch).not.toHaveBeenCalled();
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'Années d’expérience invalides (doit être un nombre entier entre 0 et 70)', variant: 'destructive' }));
});

it('rayon hors bornes : message français, aucun envoi', async () => {
  const user = await editMode();
  const radius = screen.getByLabelText("Rayon d'intervention (km)");
  expect(radius).toHaveAttribute('min', '1');
  expect(radius).toHaveAttribute('max', '100');
  await user.clear(radius);
  await user.type(radius, '150');
  await user.click(screen.getByRole('button', { name: 'Sauvegarder' }));

  expect(mocks.patch).not.toHaveBeenCalled();
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'Rayon d’intervention invalide (doit être entre 1 et 100 km)' }));
});

it('valeurs valides : envoyées en nombres', async () => {
  mocks.patch.mockResolvedValue({});
  const user = await editMode();
  const years = screen.getByLabelText("Années d'expérience");
  await user.clear(years);
  await user.type(years, '12');
  await user.click(screen.getByRole('button', { name: 'Sauvegarder' }));

  expect(mocks.patch).toHaveBeenCalledWith('/practitioners/me', expect.objectContaining({ yearsExperience: 12, interventionRadius: 10 }));
});
