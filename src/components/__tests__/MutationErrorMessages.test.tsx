import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { ApiError } from '@/lib/api';
import { AddAvailabilityDialog } from '@/components/AddAvailabilityDialog';
import { AddExceptionDialog } from '@/components/AddExceptionDialog';
import { AddEmergencyContactDialog } from '@/components/AddEmergencyContactDialog';
import { EditEmergencyContactDialog } from '@/components/EditEmergencyContactDialog';
import { ProfileSection } from '@/components/dashboard/ProfileSection';

// Document 15 §49 : un seul toast est visible (TOAST_LIMIT = 1). Le message de l'API (409, 400…)
// doit rester celui que l'utilisateur lit : ni remplacé par un second toast générique, ni ignoré.
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, put: mocks.put, delete: vi.fn() },
}));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'u1' } }) }));
vi.mock('@/hooks/usePatientProfileData', () => ({
  usePatientProfileData: () => ({
    data: { profile: { id: 'u1', full_name: 'Awa Dossou', phone: '0197000000', gender: 'femme', date_of_birth: '1990-01-01' }, contacts: [], addresses: [] },
    isLoading: false, isFetching: false, refetch: vi.fn(),
  }),
}));
vi.mock('@/components/dashboard/AvatarUpload', () => ({ AvatarUpload: () => null }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function mount(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}>{node}<Toaster /></QueryClientProvider>);
}

it('disponibilité : le chevauchement signalé par l’API reste affiché', async () => {
  const user = userEvent.setup();
  mocks.post.mockRejectedValue(new ApiError(409, 'Ce créneau chevauche une disponibilité existante'));
  mount(<AddAvailabilityDialog practitionerId="p1" />);
  await user.click(screen.getByRole('button', { name: /Ajouter un créneau|Ajouter/ }));
  await user.click(await screen.findByRole('button', { name: 'Ajouter' }));
  expect(await screen.findByText('Ce créneau chevauche une disponibilité existante')).toBeInTheDocument();
  expect(screen.queryByText(/Impossible d'ajouter le créneau/)).toBeNull();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

async function submitException(date: string) {
  const user = userEvent.setup();
  mount(<AddExceptionDialog practitionerId="p1" />);
  await user.click(screen.getByRole('button', { name: 'Ajouter une exception' }));
  await user.type(await screen.findByLabelText('Date'), date);
  await user.click(screen.getByRole('button', { name: 'Ajouter' }));
}

it('exception : une date déjà prise (409) est annoncée comme telle, la fenêtre reste ouverte (§74)', async () => {
  mocks.post.mockRejectedValue(new ApiError(409, 'Une exception existe déjà pour cette date : supprimez-la avant d’en ajouter une autre'));
  await submitException('2099-02-14');
  expect(await screen.findByText('Exception déjà existante')).toBeInTheDocument();
  expect(screen.getByText(/Une exception existe déjà pour le samedi 14 février 2099/)).toBeInTheDocument();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('exception : un autre refus de l’API affiche son message, pas un texte générique (§74)', async () => {
  mocks.post.mockRejectedValue(new ApiError(400, 'Données invalides', [{ path: 'reason', message: 'Trop long' }]));
  await submitException('2099-02-14');
  expect(await screen.findByText('Données invalides : Trop long')).toBeInTheDocument();
  expect(screen.queryByText(/Impossible d'ajouter l'exception/)).toBeNull();
});

it('profil : « numéro déjà utilisé » reste affiché', async () => {
  const user = userEvent.setup();
  mocks.patch.mockRejectedValue(new ApiError(409, 'Ce numéro de téléphone est déjà utilisé'));
  mount(<ProfileSection />);
  await user.click(await screen.findByRole('button', { name: /Enregistrer|Sauvegarder/ }));
  expect(await screen.findByText('Ce numéro de téléphone est déjà utilisé')).toBeInTheDocument();
  expect(screen.queryByText('Impossible de mettre à jour le profil.')).toBeNull();
});

it('contact d’urgence : le refus de l’API est affiché plutôt qu’un message générique', async () => {
  const user = userEvent.setup();
  mocks.post.mockRejectedValue(new ApiError(400, 'Nombre maximal de contacts atteint'));
  mount(<AddEmergencyContactDialog userId="u1" />);
  await user.click(screen.getByRole('button', { name: /Ajouter un contact/ }));
  await user.type(await screen.findByLabelText('Nom complet *'), 'Koffi Dossou');
  await user.type(screen.getByLabelText('Téléphone *'), '0197111111');
  await user.click(screen.getByRole('button', { name: 'Ajouter' }));
  expect(await screen.findByText('Nombre maximal de contacts atteint')).toBeInTheDocument();
});

it('modification d’un contact : un échec garde la fenêtre ouverte sans rejet non géré', async () => {
  const user = userEvent.setup();
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  try {
    mocks.patch.mockRejectedValue(new ApiError(400, 'Numéro de téléphone invalide'));
    const onOpenChange = vi.fn();
    mount(<EditEmergencyContactDialog open onOpenChange={onOpenChange} userId="u1" contact={{ id: 'c1', name: 'Koffi', phone: '+2290197111111' }} />);
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Numéro de téléphone invalide')).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(unhandled).toEqual([]);
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});
