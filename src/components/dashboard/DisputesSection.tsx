import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Clock, HelpCircle, RefreshCw, Search, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { LoadingState } from '@/components/LoadingState';
import { useAuthUser } from '@/hooks/useAuthUser';
import { MY_DISPUTES_PAGE_SIZE, useMyDisputes, type DisputeStatus } from '@/hooks/useDisputes';
import { errorMessage } from '@/lib/api';
import { formatDateFull } from '@/lib/date-utils';
import { ROUTES } from '@/lib/routes';

const STATUS: Record<DisputeStatus, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive'; icon: typeof Clock; text: string }> = {
  open: { label: 'Ouvert', variant: 'default', icon: Clock, text: 'Reçu par notre équipe, en attente de prise en charge.' },
  investigating: { label: 'En cours d’examen', variant: 'secondary', icon: Search, text: 'Notre équipe examine votre signalement.' },
  resolved: { label: 'Résolu', variant: 'outline', icon: CheckCircle2, text: 'Votre signalement a été traité.' },
  closed: { label: 'Fermé', variant: 'outline', icon: XCircle, text: 'Ce signalement est clos.' },
};

const dateTime = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Document 15 §83 : problèmes signalés après une consultation (`POST /disputes` depuis la confirmation),
 * leur statut et la résolution de l'équipe. Cible des notifications « Mise à jour de votre litige »
 * (`/dashboard?tab=disputes`).
 */
export function DisputesSection() {
  const navigate = useNavigate();
  const { data: user } = useAuthUser();
  const [page, setPage] = useState(0);
  const { data, isLoading, isError, error, refetch, isFetching } = useMyDisputes(user?.id, page);
  const disputes = data?.data ?? [];
  const total = data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / MY_DISPUTES_PAGE_SIZE));

  if (isLoading) return <LoadingState label="Chargement de vos signalements..." className="flex flex-col items-center justify-center py-12 gap-2" iconClassName="h-8 w-8 text-muted-foreground" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold flex flex-wrap items-center gap-2">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            Mes signalements
            {total > 0 && <Badge variant="secondary">{total}</Badge>}
          </h2>
          <p className="text-muted-foreground">Les problèmes signalés après une consultation et la réponse de notre équipe.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
          Actualiser
        </Button>
      </div>

      {isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{errorMessage(error, 'Impossible de charger vos signalements.')}</span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>Réessayer</Button>
          </AlertDescription>
        </Alert>
      ) : disputes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <CheckCircle2 className="h-12 w-12 text-muted-foreground mb-4" aria-hidden="true" />
            <p className="text-muted-foreground">Aucun signalement</p>
            <p className="text-sm text-muted-foreground mt-2 max-w-md">
              Si une consultation s’est mal passée, signalez-le depuis « Confirmer la consultation » sur le rendez-vous concerné.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-4" aria-label="Signalements">
          {disputes.map((d) => {
            const status = STATUS[d.status ?? 'open'] ?? STATUS.open;
            const Icon = status.icon;
            return (
              <li key={d.id}>
                <Card>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-medium min-w-0 break-words">{d.subject}</h3>
                      <Badge variant={status.variant} className="flex-shrink-0">
                        <Icon className="h-3 w-3 mr-1" aria-hidden="true" />
                        {status.label}
                      </Badge>
                    </div>
                    <dl className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
                      <div className="min-w-0"><dt className="inline">Signalé le </dt><dd className="inline">{dateTime(d.created_at)}</dd></div>
                      {d.appointment_date && (
                        <div className="min-w-0">
                          <dt className="inline">Consultation : </dt>
                          <dd className="inline">{formatDateFull(d.appointment_date)}{d.appointment_time ? ` à ${d.appointment_time.slice(0, 5)}` : ''}{d.practitioner_name ? ` avec ${d.practitioner_name}` : ''}</dd>
                        </div>
                      )}
                    </dl>
                    <div>
                      <p className="text-sm font-medium">Votre description</p>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">{d.description}</p>
                    </div>
                    {d.resolution && (d.status === 'resolved' || d.status === 'closed') ? (
                      <div className="rounded-md border bg-muted/50 p-3 text-sm">
                        <p className="font-medium">Réponse de notre équipe{d.resolved_at ? ` (${dateTime(d.resolved_at)})` : ''}</p>
                        <p className="text-muted-foreground whitespace-pre-wrap break-words">{d.resolution}</p>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">{status.text}</p>
                    )}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav className="flex flex-wrap items-center justify-between gap-2" aria-label="Pages des signalements">
          <p className="text-sm text-muted-foreground">Page {page + 1} sur {pages}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0 || isFetching}>
              <ChevronLeft className="h-4 w-4 mr-1" aria-hidden="true" />Précédent
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1 || isFetching}>
              Suivant<ChevronRight className="h-4 w-4 ml-1" aria-hidden="true" />
            </Button>
          </div>
        </nav>
      )}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-muted-foreground min-w-0">Une précision à apporter sur un signalement ? Écrivez au support en citant son objet.</p>
          <Button variant="outline" size="sm" onClick={() => navigate(`${ROUTES.DASHBOARD_PATIENT}?tab=support`)}>
            <HelpCircle className="h-4 w-4 mr-2" aria-hidden="true" />
            Contacter le support
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
