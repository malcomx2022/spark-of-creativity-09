import { LoadingState } from '@/components/LoadingState';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertTriangle, CheckCircle2, Loader2, MapPin, MessageSquare, Navigation } from 'lucide-react';
import { api, onTableChange, subscribeAppointment } from '@/lib/api';
import type { PractitionerTrackingStatus } from '@/types/appointment';

const PractitionerTrackingMap = lazy(() => import('./PractitionerTrackingMap'));

const ENV_MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;

interface PublicConfig {
  mapboxToken: string | null;
}

/** Colonnes de suivi de `GET /appointments/:id` (position renvoyée seulement pendant le trajet). */
interface TrackedAppointment {
  practitioner_status?: string | null;
  practitioner_latitude?: number | string | null;
  practitioner_longitude?: number | string | null;
  practitioner_last_location_update?: string | null;
}

export interface PractitionerTrackingProps {
  appointmentId: string;
  practitionerName: string;
  patientAddress: string;
  /** Statut connu par la liste, affiché avant la première lecture. */
  initialStatus?: PractitionerTrackingStatus;
  onOpenMessaging?: () => void;
}

const TRACKING_LABELS: Record<PractitionerTrackingStatus, string> = {
  assigned: 'Rendez-vous confirmé',
  preparing: 'Se prépare',
  en_route: 'En route',
  arrived: 'Arrivé',
  in_progress: 'Consultation en cours',
};

const STATUS_COLORS: Record<PractitionerTrackingStatus, string> = {
  assigned: 'bg-gray-500',
  preparing: 'bg-blue-500',
  en_route: 'bg-amber-500',
  arrived: 'bg-green-600',
  in_progress: 'bg-primary',
};

const STATUS_MESSAGES: Record<PractitionerTrackingStatus, string> = {
  assigned: 'Vous serez prévenu dès que le praticien se mettra en route.',
  preparing: 'Le praticien se prépare pour votre rendez-vous.',
  en_route: 'Le praticien est en route vers votre adresse.',
  arrived: 'Le praticien est arrivé à votre adresse.',
  in_progress: 'La consultation est en cours.',
};

/** Au-delà, la position affichée n'est plus actualisée (envoi prévu toutes les 30 s). */
export const STALE_LOCATION_MS = 2 * 60 * 1000;

const isTrackingStatus = (value: unknown): value is PractitionerTrackingStatus => typeof value === 'string' && value in TRACKING_LABELS;

function coordinate(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Suivi du praticien côté patient : statut en temps réel et, pendant le trajet, sa position. */
export function PractitionerTracking({ appointmentId, practitionerName, patientAddress, initialStatus = 'assigned', onOpenMessaging }: PractitionerTrackingProps) {
  const [status, setStatus] = useState<PractitionerTrackingStatus>(initialStatus);
  const [location, setLocation] = useState<{ lat: number; lng: number; updatedAt: string | null } | null>(null);

  const { data: publicConfig } = useQuery({
    queryKey: ['public-config'],
    queryFn: () => api.get<PublicConfig>('/config/public', { auth: false }),
    enabled: !ENV_MAPBOX_TOKEN,
    staleTime: 24 * 60 * 60 * 1000,
  });
  const mapboxToken = ENV_MAPBOX_TOKEN || publicConfig?.mapboxToken || null;

  const refreshTracking = useCallback(async () => {
    try {
      const appointment = await api.get<TrackedAppointment>(`/appointments/${appointmentId}`);
      if (isTrackingStatus(appointment.practitioner_status)) setStatus(appointment.practitioner_status);
      const lat = coordinate(appointment.practitioner_latitude);
      const lng = coordinate(appointment.practitioner_longitude);
      setLocation(lat !== null && lng !== null ? { lat, lng, updatedAt: appointment.practitioner_last_location_update ?? null } : null);
    } catch {
      // Le statut affiché reste le dernier connu ; la prochaine notification relancera la lecture.
    }
  }, [appointmentId]);

  useEffect(() => {
    void refreshTracking();
    const unsubscribeRoom = subscribeAppointment(appointmentId);
    const offChanges = onTableChange('appointments', (event) => {
      if (event.id === appointmentId || event.appointment_id === appointmentId) void refreshTracking();
    });
    return () => {
      offChanges();
      unsubscribeRoom();
    };
  }, [appointmentId, refreshTracking]);

  const traveling = status === 'en_route' || status === 'arrived';
  const sharing = traveling && location !== null;

  // Rafraîchit « mise à jour il y a… » et la détection d'une position figée entre deux envois.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!sharing) return;
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [sharing]);
  const updatedAt = location?.updatedAt ? new Date(location.updatedAt) : null;
  const stale = status === 'en_route' && updatedAt !== null && now - updatedAt.getTime() > STALE_LOCATION_MS;

  return (
    <Card aria-live="polite">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <Navigation className="h-4 w-4 text-primary" aria-hidden="true" />
              Suivi de votre praticien
            </CardTitle>
            <CardDescription className="break-words">{practitionerName}</CardDescription>
          </div>
          <Badge className={`${STATUS_COLORS[status]} text-white`}>{TRACKING_LABELS[status]}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {status === 'arrived' ? (
          <Alert className="border-green-500 bg-green-50 text-green-800">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertDescription>{STATUS_MESSAGES.arrived}</AlertDescription>
          </Alert>
        ) : (
          <p className="text-sm text-muted-foreground">{STATUS_MESSAGES[status]}</p>
        )}

        <div className="flex items-start gap-2 text-sm">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 break-words text-muted-foreground">{patientAddress}</span>
        </div>

        {status === 'en_route' && !sharing && (
          <p className="text-sm text-muted-foreground">
            La position du praticien n'est pas encore disponible. Son statut reste mis à jour en temps réel.
          </p>
        )}

        {sharing && (
          <div className="space-y-2">
            {mapboxToken ? (
              <Suspense fallback={<LoadingState label="Chargement de la carte" visibleLabel={false} className="h-[300px] rounded-lg bg-muted" iconClassName="h-6 w-6 text-primary" />}>
                <PractitionerTrackingMap mapboxToken={mapboxToken} latitude={location.lat} longitude={location.lng} practitionerName={practitionerName} statusLabel={TRACKING_LABELS[status]} />
              </Suspense>
            ) : (
              <p className="text-sm text-muted-foreground">Carte indisponible pour le moment.</p>
            )}
            {updatedAt && (stale ? (
              <p className="flex items-start gap-1.5 text-xs text-amber-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Dernière position connue {formatDistanceToNow(updatedAt, { addSuffix: true, locale: fr })} : le téléphone
                  du praticien est peut-être en veille. Vous serez prévenu de son arrivée.
                </span>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Position mise à jour {formatDistanceToNow(updatedAt, { addSuffix: true, locale: fr })}
              </p>
            ))}
          </div>
        )}

        {onOpenMessaging && (
          <Button variant="outline" size="sm" className="whitespace-normal" onClick={onOpenMessaging}>
            <MessageSquare className="mr-2 h-4 w-4" aria-hidden="true" />
            Écrire au praticien
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
