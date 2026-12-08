import { useState, useEffect, useCallback, useRef } from 'react';
import { readStoredPosition, storePosition } from '@/lib/geolocation-storage';

interface UserPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
  altitude?: number | null;
  altitudeAccuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
}

interface GeolocationQuality {
  level: 'excellent' | 'good' | 'fair' | 'poor';
  message: string;
  color: string;
}

interface UseGeolocationOptions {
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
  watchPosition?: boolean;
  maxAcceptableAccuracy?: number; // Précision maximale acceptée, en mètres (plus bas = meilleur)
  minAcceptableAccuracy?: number; // Précision visée : au-delà, une nouvelle mesure est tentée
  retryAttempts?: number; // Nombre total de mesures pour affiner la position
}

interface UseGeolocationReturn {
  position: UserPosition | null;
  error: string | null;
  loading: boolean;
  requestPosition: () => void;
  quality: GeolocationQuality | null;
  isRefining: boolean; // Indicates if position is being refined
}

const MAX_CACHE_AGE = 180000; // 3 minutes
const RETRY_DELAY_MS = 1000;

const ERROR_MESSAGES = {
  PERMISSION_DENIED: '🚫 Permission GPS refusée. Pour utiliser la recherche automatique, vous devez autoriser l\'accès à votre localisation dans les paramètres de votre navigateur. Sinon, passez en mode manuel pour saisir votre adresse.',
  POSITION_UNAVAILABLE: '📡 Position GPS indisponible. Vérifiez que le GPS de votre appareil est activé et que vous êtes dans une zone avec une bonne réception satellite. Si le problème persiste, utilisez le mode manuel.',
  TIMEOUT: '⏱️ Délai de localisation dépassé. Le GPS prend trop de temps à répondre. Essayez de vous rapprocher d\'une fenêtre ou d\'un lieu ouvert, puis cliquez sur "Réessayer". Vous pouvez aussi utiliser le mode manuel.',
  UNKNOWN: '❓ Erreur inconnue de géolocalisation. Veuillez vérifier que votre appareil et navigateur supportent la géolocalisation, puis réessayez. En cas d\'échec, utilisez le mode manuel.',
  NOT_SUPPORTED: '❌ Votre navigateur ne supporte pas la géolocalisation. Veuillez passer en mode manuel pour saisir votre adresse ou utilisez un navigateur plus récent (Chrome, Firefox, Safari, Edge).',
  LOW_ACCURACY: '⚠️ La précision GPS est insuffisante. Essayez de vous déplacer vers un lieu plus dégagé (pas de bâtiments hauts, pas en intérieur) pour améliorer la précision.',
};

/**
 * Évalue la qualité de la géolocalisation selon la précision
 */
function evaluateGeolocationQuality(accuracy: number): GeolocationQuality {
  if (accuracy <= 20) {
    return { level: 'excellent', message: 'Excellente précision GPS (±' + Math.round(accuracy) + 'm)', color: 'text-green-600' };
  } else if (accuracy <= 50) {
    return { level: 'good', message: 'Bonne précision GPS (±' + Math.round(accuracy) + 'm)', color: 'text-blue-600' };
  } else if (accuracy <= 100) {
    return { level: 'fair', message: 'Précision acceptable (±' + Math.round(accuracy) + 'm)', color: 'text-yellow-600' };
  }
  return { level: 'poor', message: 'Précision faible (±' + Math.round(accuracy) + 'm)', color: 'text-orange-600' };
}

function errorMessageFor(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED: return ERROR_MESSAGES.PERMISSION_DENIED;
    case err.POSITION_UNAVAILABLE: return ERROR_MESSAGES.POSITION_UNAVAILABLE;
    case err.TIMEOUT: return ERROR_MESSAGES.TIMEOUT;
    default: return ERROR_MESSAGES.UNKNOWN;
  }
}

function toUserPosition(geoPosition: GeolocationPosition): UserPosition {
  return {
    latitude: geoPosition.coords.latitude,
    longitude: geoPosition.coords.longitude,
    accuracy: Math.round(geoPosition.coords.accuracy),
    timestamp: Date.now(),
    altitude: geoPosition.coords.altitude,
    altitudeAccuracy: geoPosition.coords.altitudeAccuracy,
    heading: geoPosition.coords.heading,
    speed: geoPosition.coords.speed,
  };
}

/**
 * Position de l'utilisateur. `requestPosition` affine la mesure (jusqu'à `retryAttempts` lectures) ;
 * `watchPosition` suit l'appareil en acceptant chaque position reçue, sans relance supplémentaire.
 * La dernière position est gardée 3 minutes dans l'onglet (voir `geolocation-storage.ts`) et
 * n'est jamais écrite dans la console.
 */
export function useGeolocation(options: UseGeolocationOptions = {}): UseGeolocationReturn {
  const {
    enableHighAccuracy = true,
    timeout = 15000,
    maximumAge = 0,
    watchPosition = false,
    maxAcceptableAccuracy = 50,
    minAcceptableAccuracy = 20,
    retryAttempts = 3,
  } = options;

  const [cached] = useState(() => {
    const stored = readStoredPosition(MAX_CACHE_AGE);
    return stored && stored.accuracy <= maxAcceptableAccuracy ? stored : null;
  });
  const [position, setPosition] = useState<UserPosition | null>(cached);
  const [quality, setQuality] = useState<GeolocationQuality | null>(cached ? evaluateGeolocationQuality(cached.accuracy) : null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isRefining, setIsRefining] = useState(false);

  // Chaque demande reçoit un numéro : une réponse d'une demande remplacée ou d'un écran fermé est ignorée.
  const requestIdRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const cancelPending = useCallback(() => {
    requestIdRef.current += 1;
    if (retryTimerRef.current !== null) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelPending();
    };
  }, [cancelPending]);

  const accept = useCallback((next: UserPosition, lowAccuracy: boolean) => {
    setPosition(next);
    setQuality(evaluateGeolocationQuality(next.accuracy));
    setError(lowAccuracy ? ERROR_MESSAGES.LOW_ACCURACY : null);
    setLoading(false);
    setIsRefining(false);
    storePosition(next);
  }, []);

  const fail = useCallback((err: GeolocationPositionError) => {
    setError(errorMessageFor(err));
    setLoading(false);
    setIsRefining(false);
  }, []);

  const requestPosition = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setError(ERROR_MESSAGES.NOT_SUPPORTED);
      return;
    }

    cancelPending();
    const requestId = requestIdRef.current;
    const isCurrent = () => mountedRef.current && requestIdRef.current === requestId;
    let best: UserPosition | null = null;
    let attempt = 0;

    setLoading(true);
    setError(null);
    setIsRefining(false);

    const geoOptions: PositionOptions = { enableHighAccuracy, timeout, maximumAge };

    const measure = () => {
      attempt += 1;
      navigator.geolocation.getCurrentPosition(
        (geoPosition) => {
          if (!isCurrent()) return;
          const next = toUserPosition(geoPosition);
          if (!best || next.accuracy < best.accuracy) best = next;
          const done = best.accuracy <= minAcceptableAccuracy || attempt >= retryAttempts || best.accuracy > maxAcceptableAccuracy;
          if (done) {
            accept(best, best.accuracy > maxAcceptableAccuracy);
            return;
          }
          // Précision acceptable mais améliorable : nouvelle mesure après une courte pause.
          setIsRefining(true);
          retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            if (isCurrent()) measure();
          }, RETRY_DELAY_MS);
        },
        (err) => {
          if (!isCurrent()) return;
          // Échec d'un affinage : garder la meilleure mesure obtenue.
          if (best) accept(best, best.accuracy > maxAcceptableAccuracy);
          else fail(err);
        },
        // Les mesures d'affinage doivent être fraîches.
        attempt === 1 ? geoOptions : { ...geoOptions, maximumAge: 0 },
      );
    };

    measure();
  }, [cancelPending, accept, fail, enableHighAccuracy, timeout, maximumAge, minAcceptableAccuracy, maxAcceptableAccuracy, retryAttempts]);

  // Suivi continu : chaque position reçue est acceptée telle quelle (pas d'affinage en boucle).
  useEffect(() => {
    if (!watchPosition) return;

    if (!('geolocation' in navigator)) {
      setError(ERROR_MESSAGES.NOT_SUPPORTED);
      return;
    }

    setLoading(true);
    const watchId = navigator.geolocation.watchPosition(
      (geoPosition) => {
        const next = toUserPosition(geoPosition);
        accept(next, next.accuracy > maxAcceptableAccuracy);
      },
      fail,
      { enableHighAccuracy, timeout, maximumAge },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [watchPosition, enableHighAccuracy, timeout, maximumAge, maxAcceptableAccuracy, accept, fail]);

  return {
    position,
    error,
    loading,
    requestPosition,
    quality,
    isRefining,
  };
}
