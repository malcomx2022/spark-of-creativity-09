import type { QueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Réponse de GET /config/public (lecture anonyme). */
export interface PublicConfig {
  mapboxToken: string | null;
  features?: Record<string, boolean>;
  academyEnabled?: boolean;
}

/** Clé partagée avec le suivi du praticien : une seule requête pour la configuration publique. */
export const PUBLIC_CONFIG_QUERY_KEY = ['public-config'] as const;
export const PUBLIC_CONFIG_STALE_TIME = 24 * 60 * 60 * 1000;

export const fetchPublicConfig = () => api.get<PublicConfig>('/config/public', { auth: false });

/**
 * Jeton Mapbox : celui intégré au build (VITE_MAPBOX_TOKEN) en priorité, sinon celui de l'API
 * (MAPBOX_TOKEN). Les deux proviennent de la même variable du VPS ; le repli couvre une image web
 * construite sans jeton. Renvoie null si aucun n'est configuré.
 */
export async function resolveMapboxToken(queryClient: QueryClient): Promise<string | null> {
  const envToken = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;
  if (envToken) return envToken;
  const config = await queryClient.fetchQuery({
    queryKey: PUBLIC_CONFIG_QUERY_KEY,
    queryFn: fetchPublicConfig,
    staleTime: PUBLIC_CONFIG_STALE_TIME,
  });
  return config.mapboxToken || null;
}
