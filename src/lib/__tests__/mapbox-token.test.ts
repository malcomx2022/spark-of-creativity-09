import { afterEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { resolveMapboxToken } from '@/lib/mapbox-token';
import { PUBLIC_CONFIG_QUERY_KEY } from '@/lib/public-config';

// Jeton Mapbox : celui du build en priorité, sinon celui de GET /config/public (image web construite sans jeton).
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { get: mocks.get } }));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it('utilise le jeton du build sans appeler l’API', async () => {
  vi.stubEnv('VITE_MAPBOX_TOKEN', 'pk.build');
  expect(await resolveMapboxToken(new QueryClient())).toBe('pk.build');
  expect(mocks.get).not.toHaveBeenCalled();
});

it('sans jeton au build : lit la configuration publique, une seule fois grâce au cache partagé', async () => {
  vi.stubEnv('VITE_MAPBOX_TOKEN', '');
  mocks.get.mockResolvedValue({ mapboxToken: 'pk.api', features: {} });
  const client = new QueryClient();
  expect(await resolveMapboxToken(client)).toBe('pk.api');
  expect(await resolveMapboxToken(client)).toBe('pk.api');
  expect(mocks.get).toHaveBeenCalledTimes(1);
  expect(mocks.get).toHaveBeenCalledWith('/config/public', { auth: false });
  expect(client.getQueryData(PUBLIC_CONFIG_QUERY_KEY)).toMatchObject({ mapboxToken: 'pk.api' });
});

it('renvoie null quand aucun jeton n’est configuré', async () => {
  vi.stubEnv('VITE_MAPBOX_TOKEN', '');
  mocks.get.mockResolvedValue({ mapboxToken: null, features: {} });
  expect(await resolveMapboxToken(new QueryClient())).toBeNull();
});
