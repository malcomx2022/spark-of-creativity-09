import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Navigation,
  MapPin,
  Play,
  CheckCircle2,
  Clock,
  AlertCircle
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { api, errorMessage, isApiError } from '@/lib/api';
import { recordActivity } from '@/lib/idle-activity';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import type { PractitionerTrackingStatus } from '@/types/appointment';

interface PractitionerStatusControlProps {
  appointmentId: string;
  currentStatus: PractitionerTrackingStatus;
  patientName: string;
  patientAddress: string;
  appointmentTime: string;
  onStatusChange?: (newStatus: PractitionerTrackingStatus) => void;
  /** Rappel du rapport pendant la visite : faux pour le coach, qui n'a pas d'onglet « Rapports ». */
  reportHint?: boolean;
}

/** Statuts acceptés par `PATCH /appointments/:id/practitioner-status` (`assigned` est l'état initial). */
type ProgressStatus = Exclude<PractitionerTrackingStatus, 'assigned'>;

interface PractitionerStatusBody {
  status: ProgressStatus;
  latitude?: number;
  longitude?: number;
}

/** Intervalle entre deux envois de position pendant le trajet (minimum et cadence garantie). */
export const POSITION_UPDATE_INTERVAL_MS = 30_000;

/** Position indisponible : accès refusé par l'utilisateur ou GPS sans signal. */
type LocationIssue = 'denied' | 'unavailable';

const PERMISSION_DENIED = 1;

function getPosition(options: PositionOptions) {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Géolocalisation non disponible'));
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * Première position du trajet : mesure GPS précise, puis, si elle tarde (intérieur, démarrage du
 * GPS), position approximative récente pour ne pas retarder le partage. Un refus n'est pas réessayé.
 */
async function readPosition() {
  try {
    return await getPosition({ enableHighAccuracy: true, timeout: 8000, maximumAge: 0 });
  } catch (error) {
    if (locationIssueOf(error) === 'denied') throw error;
    return getPosition({ enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 });
  }
}

function locationIssueOf(error: unknown): LocationIssue {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === PERMISSION_DENIED
    ? 'denied'
    : 'unavailable';
}

const STATUS_CONFIG: Record<PractitionerTrackingStatus, {
  label: string;
  color: string;
  icon: React.ReactNode;
  nextStatus?: ProgressStatus;
  nextLabel?: string;
}> = {
  assigned: {
    label: 'Assigné',
    color: 'bg-gray-500',
    icon: <Clock className="h-4 w-4" />,
    nextStatus: 'preparing',
    nextLabel: 'Je me prépare',
  },
  preparing: {
    label: 'En préparation',
    color: 'bg-blue-500',
    icon: <Clock className="h-4 w-4" />,
    nextStatus: 'en_route',
    nextLabel: 'Je suis en route',
  },
  en_route: {
    label: 'En route',
    color: 'bg-amber-500',
    icon: <Navigation className="h-4 w-4" />,
    nextStatus: 'arrived',
    nextLabel: 'Je suis arrivé',
  },
  arrived: {
    label: 'Arrivé',
    color: 'bg-green-500',
    icon: <MapPin className="h-4 w-4" />,
    nextStatus: 'in_progress',
    nextLabel: 'Démarrer la consultation',
  },
  in_progress: {
    label: 'Consultation en cours',
    color: 'bg-primary',
    icon: <Play className="h-4 w-4" />,
  },
};

export function PractitionerStatusControl({
  appointmentId,
  currentStatus,
  patientName,
  patientAddress,
  appointmentTime,
  onStatusChange,
  reportHint = true,
}: PractitionerStatusControlProps) {
  const queryClient = useQueryClient();
  const [isUpdating, setIsUpdating] = useState(false);
  // Statut affiché : celui de la liste, puis celui confirmé par l'API sans attendre le rechargement.
  const [status, setStatus] = useState<PractitionerTrackingStatus>(currentStatus);
  useEffect(() => setStatus(currentStatus), [currentStatus]);
  const [locationIssue, setLocationIssue] = useState<LocationIssue | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const lastSentRef = useRef(0);
  const sharing = status === 'en_route';
  // Pendant le trajet, l'écran reste allumé : une page masquée ou verrouillée n'envoie plus de position.
  useScreenWakeLock(sharing);

  const config = STATUS_CONFIG[status];

  const updateStatus = async (newStatus: ProgressStatus) => {
    setIsUpdating(true);

    try {
      const body: PractitionerStatusBody = { status: newStatus };

      // La position n'est demandée que pendant le trajet (en route, arrivé).
      let sentPosition = false;
      if (newStatus === 'en_route' || newStatus === 'arrived') {
        try {
          const position = await readPosition();
          body.latitude = position.coords.latitude;
          body.longitude = position.coords.longitude;
          sentPosition = true;
          setLocationIssue(null);
        } catch (error) {
          const issue = locationIssueOf(error);
          setLocationIssue(issue);
          toast({
            title: issue === 'denied' ? 'Accès à la position refusé' : 'Position introuvable',
            description: 'Le statut est mis à jour, mais le patient ne voit pas votre position. Suivez les indications affichées pour la partager.',
            variant: 'destructive',
          });
        }
      }

      // in_progress : l'API passe aussi le rendez-vous en cours, enregistre le début de consultation
      // et efface la position partagée.
      await api.patch(`/appointments/${appointmentId}/practitioner-status`, body);

      toast({
        title: 'Statut mis à jour',
        description: `Vous êtes maintenant « ${STATUS_CONFIG[newStatus].label} ».`,
      });

      if (sentPosition) lastSentRef.current = Date.now();
      setStatus(newStatus);
      onStatusChange?.(newStatus);
      void queryClient.invalidateQueries({ queryKey: ['appointments'] });
    } catch (error) {
      toast({
        title: 'Erreur',
        description: errorMessage(error, 'Impossible de mettre à jour le statut.'),
        variant: 'destructive',
      });
      // Statut déjà dépassé (autre appareil) : relire la liste.
      if (isApiError(error) && error.status === 409) void queryClient.invalidateQueries({ queryKey: ['appointments'] });
    } finally {
      setIsUpdating(false);
    }
  };

  // Partage continu de la position pendant le trajet : une position toutes les 30 secondes,
  // y compris à l'arrêt (relance périodique), et immédiatement au retour au premier plan.
  useEffect(() => {
    if (!sharing) return;
    if (!('geolocation' in navigator)) {
      setLocationIssue('unavailable');
      return;
    }

    let stopped = false;
    let inFlight = false;
    let watchId: number | null = null;

    const stop = () => {
      stopped = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = null;
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', onVisibility);
    };

    const send = (position: GeolocationPosition, force = false) => {
      setLocationIssue(null);
      const now = Date.now();
      if (stopped || inFlight) return;
      if (!force && now - lastSentRef.current < POSITION_UPDATE_INTERVAL_MS) return;
      inFlight = true;
      lastSentRef.current = now;
      api
        .patch(`/appointments/${appointmentId}/practitioner-status`, {
          status: 'en_route',
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        } satisfies PractitionerStatusBody)
        // Le partage du trajet est une activité : il ne doit pas déclencher la déconnexion pour inactivité.
        .then(() => recordActivity(Date.now()))
        .catch((error) => {
          // Le rendez-vous a avancé ou a été annulé : arrêter le partage.
          if (isApiError(error) && (error.status === 409 || error.status === 403 || error.status === 404)) {
            stop();
            void queryClient.invalidateQueries({ queryKey: ['appointments'] });
          }
        })
        .finally(() => { inFlight = false; });
    };
    const fail = (error: GeolocationPositionError) => {
      if (!stopped) setLocationIssue(locationIssueOf(error));
    };
    const refresh = (force: boolean) => {
      navigator.geolocation.getCurrentPosition(
        (position) => send(position, force),
        fail,
        { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
      );
    };
    function onVisibility() {
      if (document.visibilityState === 'visible') refresh(true);
    }

    watchId = navigator.geolocation.watchPosition((position) => send(position), fail, {
      enableHighAccuracy: true,
      maximumAge: 15_000,
      timeout: 27_000,
    });
    // À l'arrêt, le GPS peut ne plus signaler de nouvelle position : relance à chaque intervalle.
    const heartbeat = window.setInterval(() => {
      if (Date.now() - lastSentRef.current >= POSITION_UPDATE_INTERVAL_MS) refresh(false);
    }, POSITION_UPDATE_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibility);
    if (retryKey > 0) refresh(true);

    return stop;
  }, [appointmentId, sharing, queryClient, retryKey]);

  const showLocationHelp = locationIssue !== null && (status === 'en_route' || status === 'arrived');

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="text-lg">Suivi de visite</CardTitle>
            <CardDescription>
              Patient : {patientName} • {appointmentTime}
            </CardDescription>
          </div>
          <Badge className={`${config.color} text-white`}>
            <span className="flex items-center gap-1">
              {config.icon}
              {config.label}
            </span>
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex items-start gap-2 text-sm text-muted-foreground">
          <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>{patientAddress}</span>
        </div>

        {status === 'en_route' && !locationIssue && (
          <Alert>
            <Navigation className="h-4 w-4" />
            <AlertDescription>
              Votre position est partagée avec le patient toutes les 30 secondes. Gardez cette page ouverte
              pendant le trajet : l'écran reste allumé, et un téléphone verrouillé ou une autre application
              au premier plan interrompt le partage jusqu'à votre retour. La position est effacée au début de la consultation.
            </AlertDescription>
          </Alert>
        )}

        {showLocationHelp && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="space-y-2">
              {locationIssue === 'denied' ? (
                <>
                  <p>Le patient ne voit pas votre position : l'accès à la localisation est refusé pour DomiCares.</p>
                  <p>
                    iPhone : Réglages › Confidentialité et sécurité › Service de localisation › Safari (ou DomiCares
                    si l'application est installée) › « Lorsque l'app est active ». Android : icône à gauche de
                    l'adresse › Autorisations › Position › Autoriser.
                  </p>
                </>
              ) : (
                <p>Le patient ne voit pas votre position : le GPS ne répond pas. Activez la localisation du téléphone ou rapprochez-vous d'une fenêtre.</p>
              )}
              {status === 'en_route' && (
                <Button type="button" variant="outline" size="sm" className="whitespace-normal" onClick={() => setRetryKey(key => key + 1)}>
                  Réessayer de partager ma position
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}

        {status === 'arrived' && (
          <Alert className="border-green-500 bg-green-50">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertDescription className="text-green-800">
              Vous êtes arrivé. Le patient en est informé.
            </AlertDescription>
          </Alert>
        )}

        {status === 'in_progress' && (
          <Alert className="border-primary bg-primary/5">
            <Play className="h-4 w-4 text-primary" />
            <AlertDescription className="text-primary">
              Consultation en cours. Pensez à remplir le compte-rendu à la fin.
            </AlertDescription>
          </Alert>
        )}

        {config.nextStatus && (
          <Button
            onClick={() => { if (config.nextStatus) void updateStatus(config.nextStatus); }}
            disabled={isUpdating}
            className="w-full"
            size="lg"
          >
            {isUpdating ? (
              <>
                <Clock className="mr-2 h-5 w-5 animate-spin" />
                Mise à jour...
              </>
            ) : (
              <>
                {STATUS_CONFIG[config.nextStatus].icon}
                <span className="ml-2">{config.nextLabel}</span>
              </>
            )}
          </Button>
        )}

        {status === 'in_progress' && reportHint && (
          <Alert variant="default">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Une fois la consultation terminée, remplissez le compte-rendu
              dans l'onglet « Rapports ».
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
