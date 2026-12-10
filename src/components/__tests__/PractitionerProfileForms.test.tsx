import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PractitionerProfile } from '@/types/practitioner';
import { ProfessionalProfileSection } from '@/components/dashboard/practitioner/ProfessionalProfileSection';
import { LocationSection } from '@/components/dashboard/practitioner/LocationSection';

// Document 15 §47 : dans l'onglet profil du praticien, un rechargement des données (dépôt d'un document ou d'une
// photo) ne doit pas effacer une saisie en cours ; « Annuler » rétablit les valeurs enregistrées ; un enregistrement
// recharge les données affichées.
const mocks = vi.hoisted(() => ({ patch: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(async () => null), patch: mocks.patch },
}));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn(), useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/components/dashboard/AvatarUpload', () => ({ AvatarUpload: () => null }));
vi.mock('@/components/AddressSearchInput', () => ({ AddressSearchInput: () => null }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const saved = {
  id: 'p1', user_id: 'u1', name: 'Koffi Kiné', kyc_status: 'pending', bio: 'Kiné à Cotonou depuis 2015',
  diplomas: ['DE Kiné'], languages: ['Français'], years_experience: 9, intervention_radius: 10,
  communes_served: ['Cotonou'], license_number: 'ORD-1', address: 'Haie Vive, Cotonou', latitude: 6.36, longitude: 2.4,
} as unknown as PractitionerProfile;

function setup(node: (data: PractitionerProfile) => ReactNode) {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrap = (data: PractitionerProfile) => <QueryClientProvider client={client}>{node(data)}</QueryClientProvider>;
  const view = render(wrap(saved));
  return { invalidate, rerender: (data: PractitionerProfile) => view.rerender(wrap(data)) };
}
const profile = (data: PractitionerProfile) => <ProfessionalProfileSection practitionerId="p1" practitionerData={data} />;

it('profil : un rechargement des données pendant la modification conserve la saisie', async () => {
  const user = userEvent.setup();
  const { rerender } = setup(profile);
  await user.click(screen.getByRole('button', { name: 'Modifier' }));
  await user.clear(screen.getByLabelText('Biographie'));
  await user.type(screen.getByLabelText('Biographie'), 'Nouvelle biographie');
  // Dépôt d'un document KYC ou d'une photo : la requête du praticien renvoie un nouvel objet.
  rerender({ ...saved } as PractitionerProfile);
  expect(screen.getByLabelText('Biographie')).toHaveValue('Nouvelle biographie');
});

it('profil : « Annuler » rétablit les valeurs enregistrées', async () => {
  const user = userEvent.setup();
  setup(profile);
  await user.click(screen.getByRole('button', { name: 'Modifier' }));
  await user.type(screen.getByLabelText('Biographie'), ' — texte abandonné');
  await user.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(screen.getByLabelText('Biographie')).toHaveValue('Kiné à Cotonou depuis 2015');
});

it('profil : l’enregistrement recharge les données du praticien', async () => {
  const user = userEvent.setup();
  mocks.patch.mockResolvedValue({});
  const { invalidate } = setup(profile);
  await user.click(screen.getByRole('button', { name: 'Modifier' }));
  await user.click(screen.getByRole('button', { name: 'Sauvegarder' }));
  expect(mocks.patch).toHaveBeenCalledWith('/practitioners/me', expect.objectContaining({ bio: 'Kiné à Cotonou depuis 2015' }));
  await vi.waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['practitioner', 'u1'] }));
});

it('localisation : l’enregistrement recharge les données du praticien', async () => {
  const user = userEvent.setup();
  mocks.patch.mockResolvedValue({});
  const { invalidate } = setup((data) => <LocationSection practitionerId="p1" practitionerData={data} />);
  await user.click(screen.getByRole('button', { name: 'Modifier ma localisation' }));
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
  expect(mocks.patch).toHaveBeenCalledWith('/practitioners/me', { address: 'Haie Vive, Cotonou', latitude: 6.36, longitude: 2.4 });
  await vi.waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['practitioner', 'u1'] }));
});

it('localisation GPS : sans jeton au build, l’adresse est retrouvée avec le jeton de l’API', async () => {
  const user = userEvent.setup();
  vi.stubEnv('VITE_MAPBOX_TOKEN', '');
  const { api } = await import('@/lib/api');
  vi.mocked(api.get).mockResolvedValueOnce({ mapboxToken: 'pk.api' });
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ features: [{ place_name: 'Fidjrossè, Cotonou' }] })));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), {
    geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 6.35, longitude: 2.38 } } as GeolocationPosition) },
  }));
  try {
    setup((data) => <LocationSection practitionerId="p1" practitionerData={data} />);
    await user.click(screen.getByRole('button', { name: 'Modifier ma localisation' }));
    await user.click(screen.getByRole('button', { name: /position GPS actuelle/i }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/2.38,6.35.json?access_token=pk.api')));
    expect(api.get).toHaveBeenCalledWith('/config/public', { auth: false });
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(mocks.patch).toHaveBeenCalledWith('/practitioners/me', { address: 'Fidjrossè, Cotonou', latitude: 6.35, longitude: 2.38 });
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
