import { api } from '@/lib/api';

/** Réponse de GET /config/public (lecture anonyme, sans donnée personnelle). */
export interface PublicConfig {
  mapboxToken: string | null;
  features: Record<string, boolean>;
  academyEnabled: boolean;
}

/**
 * Une seule entrée de cache pour tous les lecteurs (carte, recherche d'adresse, page d'accueil, Academy,
 * administration) : une seule requête par période, quel que soit le nombre d'écrans ouverts.
 */
export const PUBLIC_CONFIG_QUERY_KEY = ['public-config'] as const;

/**
 * Durée commune : les drapeaux (fonctionnalités de l'accueil, Academy) se modifient depuis l'administration
 * et doivent apparaître sans recharger la page ; le jeton Mapbox, lui, change rarement.
 */
export const PUBLIC_CONFIG_STALE_TIME = 5 * 60_000;

export const fetchPublicConfig = () => api.get<PublicConfig>('/config/public', { auth: false });

/** Jeton Mapbox intégré au build (VITE_MAPBOX_TOKEN), lu à l'appel ; chaîne vide = absent. */
export function getEnvMapboxToken(): string | null {
  return (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined) || null;
}
