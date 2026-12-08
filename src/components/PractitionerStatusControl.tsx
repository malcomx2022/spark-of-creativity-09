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
import type { PractitionerTrackingStatus } from '@/types/appointment';

interface PractitionerStatusControlProps {
  appointmentId: string;
  currentStatus: PractitionerTrackingStatus;
  patientName: string;
  patientAddress: string;
  appointmentTime: string;
  onStatusChange?: (newStatus: PractitionerTrackingStatus) => void;
}

/** Statuts acceptés par `PATCH /appointments/:id/practitioner-status` (`assigned` est l'état initial). */
type ProgressStatus = Exclude<PractitionerTrackingStatus, 'assigned'>;

interface PractitionerStatusBody {
  status: ProgressStatus;
  latitude?: number;
  longitude?: number;
}

/** Intervalle minimal entre deux envois de position pendant le trajet. */
export const POSITION_UPDATE_INTERVAL_MS = 30_000;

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
}: PractitionerStatusControlProps) {
  const queryClient = useQueryClient();
  const [isUpdating, setIsUpdating] = useState(false);
  // Statut affiché : celui de la liste, puis celui confirmé par l'API sans attendre le rechargement.
  const [status, setStatus] = useState<PractitionerTrackingStatus>(currentStatus);
  useEffect(() => setStatus(currentStatus), [currentStatus]);

  const config = STATUS_CONFIG[status];

  const updateStatus = async (newStatus: ProgressStatus) => {
    setIsUpdating(true);

    try {
      const body: PractitionerStatusBody = { status: newStatus };

      // La position n'est demandée que pendant le trajet (en route, arrivé).
      if (newStatus === 'en_route' || newStatus === 'arrived') {
        try {
          const position = await new Promise<GeolocationPosition>((resolve, reject) => {
            if (!('geolocation' in navigator)) return reject(new Error('Géolocalisation non disponible'));
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 10000,
            });
          });
          body.latitude = position.coords.latitude;
          body.longitude = position.coords.longitude;
        } catch {
          toast({
            title: 'GPS non disponible',
            description: 'Le statut est mis à jour, mais votre position ne sera pas partagée avec le patient.',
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

  // Partage continu de la position pendant le trajet, au plus une fois toutes les 30 secondes.
  const lastSentRef = useRef(0);
  useEffect(() => {
    if (status !== 'en_route') return;
    if (!('geolocation' in navigator)) return;

    let stopped = false;
    let inFlight = false;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now();
        if (stopped || inFlight || now - lastSentRef.current < POSITION_UPDATE_INTERVAL_MS) return;
        inFlight = true;
        lastSentRef.current = now;
        api
          .patch(`/appointments/${appointmentId}/practitioner-status`, {
            status: 'en_route',
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          } satisfies PractitionerStatusBody)
          .catch((error) => {
            // Le rendez-vous a avancé ou a été annulé : arrêter le partage.
            if (isApiError(error) && (error.status === 409 || error.status === 403 || error.status === 404)) {
              stopped = true;
              navigator.geolocation.clearWatch(watchId);
              void queryClient.invalidateQueries({ queryKey: ['appointments'] });
            }
          })
          .finally(() => { inFlight = false; });
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 27000 },
    );

    return () => {
      stopped = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [appointmentId, status, queryClient]);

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

        {status === 'en_route' && (
          <Alert>
            <Navigation className="h-4 w-4" />
            <AlertDescription>
              Votre position est partagée avec le patient (mise à jour toutes les 30 secondes) tant que cette page reste ouverte. Elle sera effacée au début de la consultation.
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

        {status === 'in_progress' && (
          <Alert variant="default">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Une fois la consultation terminée, remplissez le compte-rendu
              dans l'onglet "Comptes-rendus"
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
