import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProfileSection } from '@/components/dashboard/ProfileSection';

// Document 15 §53 : le numéro du profil suit le format béninois à 10 chiffres, comme à l'inscription.
// Avant la correction, « 0198722762 » partait tel quel et l'API enregistrait « +0198722762 ».
const mocks = vi.hoisted(() => ({ patch: vi.fn(), phone: '+0198722762' as string | null }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(), post: vi.fn(), patch: mocks.patch, put: vi.fn(), delete: vi.fn() },
}));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'u1' } }) }));
vi.mock('@/hooks/usePatientProfileData', () => ({
  usePatientProfileData: () => ({
    data: { profile: { id: 'u1', full_name: 'Awa Dossou', phone: mocks.phone, gender: 'femme', date_of_birth: '1990-01-01' }, contacts: [], addresses: [] },
    isLoading: false, isFetching: false, refetch: vi.fn(),
  }),
}));
vi.mock('@/components/dashboard/AvatarUpload', () => ({ AvatarUpload: () => <div data-testid="avatar-upload" /> }));
afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.phone = '+0198722762'; });

function mount(props: { showAvatar?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><ProfileSection {...props} /></QueryClientProvider>);
}

// Document 15 §101 : l'espace coach n'affiche que la photo du profil professionnel (verrouillée après KYC).
it('photo du profil personnel : affichée par défaut, absente dans l’espace coach', () => {
  mount();
  expect(screen.getByTestId('avatar-upload')).toBeInTheDocument();
  cleanup();
  mount({ showAvatar: false });
  expect(screen.queryByTestId('avatar-upload')).not.toBeInTheDocument();
  expect(screen.getByText('Informations personnelles')).toBeInTheDocument();
});

it('un numéro enregistré sans indicatif est repris au format +229 et envoyé ainsi', async () => {
  const user = userEvent.setup();
  mocks.patch.mockResolvedValue({ id: 'u1' });
  mount();
  expect(screen.getByLabelText('Téléphone')).toHaveValue('0198722762');
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/profile', expect.objectContaining({ phone: '+2290198722762' })));
});

it('un numéro qui ne commence pas par 01 est signalé et rien n’est envoyé', async () => {
  const user = userEvent.setup();
  mount();
  const field = screen.getByLabelText('Téléphone');
  await user.clear(field);
  await user.type(field, '0298722762');
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
  expect(await screen.findByText(/doit compter 10 chiffres et commencer par 01/)).toBeInTheDocument();
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(mocks.patch).not.toHaveBeenCalled();
});

it('sans numéro, le reste du profil est enregistré sans champ téléphone', async () => {
  const user = userEvent.setup();
  mocks.phone = null;
  mocks.patch.mockResolvedValue({ id: 'u1' });
  mount();
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
  expect(mocks.patch.mock.calls[0][1]).not.toHaveProperty('phone');
  expect(mocks.patch.mock.calls[0][1]).toMatchObject({ fullName: 'Awa Dossou' });
});
