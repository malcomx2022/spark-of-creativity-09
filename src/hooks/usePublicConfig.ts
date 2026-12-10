import { useQuery } from '@tanstack/react-query';
import {
  fetchPublicConfig,
  getEnvMapboxToken,
  PUBLIC_CONFIG_QUERY_KEY,
  PUBLIC_CONFIG_STALE_TIME,
  type PublicConfig,
} from '@/lib/public-config';

/** Configuration publique (GET /config/public), partagée par tous les écrans sous une seule clé de cache. */
export function usePublicConfig<T = PublicConfig>(select?: (config: PublicConfig) => T, enabled = true) {
  return useQuery<PublicConfig, Error, T, typeof PUBLIC_CONFIG_QUERY_KEY>({
    queryKey: PUBLIC_CONFIG_QUERY_KEY,
    queryFn: fetchPublicConfig,
    staleTime: PUBLIC_CONFIG_STALE_TIME,
    select,
    enabled,
  });
}

const selectMapboxToken = (config: PublicConfig) => config.mapboxToken || null;

/**
 * Jeton Mapbox : celui du build (VITE_MAPBOX_TOKEN) sans aucune requête, sinon celui de l'API.
 * `isLoading` reste vrai tant que la configuration publique est en cours de chargement.
 */
export function useMapboxToken() {
  const envToken = getEnvMapboxToken();
  const query = usePublicConfig(selectMapboxToken, !envToken);
  return {
    mapboxToken: envToken || query.data || null,
    isLoading: !envToken && query.isLoading,
    isError: !envToken && query.isError,
  };
}
