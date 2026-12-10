import type { QueryClient } from '@tanstack/react-query';
import { fetchPublicConfig, getEnvMapboxToken, PUBLIC_CONFIG_QUERY_KEY, PUBLIC_CONFIG_STALE_TIME } from '@/lib/public-config';

/**
 * Jeton Mapbox hors composant (gestionnaire d'événement) : celui intégré au build (VITE_MAPBOX_TOKEN) en
 * priorité, sinon celui de l'API (MAPBOX_TOKEN), lu dans le cache partagé de la configuration publique. Les
 * deux proviennent de la même variable du VPS ; le repli couvre une image web construite sans jeton.
 * Renvoie null si aucun n'est configuré. Dans un composant, utiliser `useMapboxToken`.
 */
export async function resolveMapboxToken(queryClient: QueryClient): Promise<string | null> {
  const envToken = getEnvMapboxToken();
  if (envToken) return envToken;
  const config = await queryClient.fetchQuery({
    queryKey: PUBLIC_CONFIG_QUERY_KEY,
    queryFn: fetchPublicConfig,
    staleTime: PUBLIC_CONFIG_STALE_TIME,
  });
  return config.mapboxToken || null;
}
