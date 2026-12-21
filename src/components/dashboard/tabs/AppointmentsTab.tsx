import { useEffect, useState, useMemo } from 'react';
import { AppointmentCard } from '@/components/AppointmentCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NewAppointmentDialog } from '@/components/NewAppointmentDialog';
import { PractitionerTracking } from '@/components/PractitionerTracking';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '@/lib/routes';
import { useAuthUser } from '@/hooks/useAuthUser';
import { usePatientAppointments, useMutateAppointment, useCreateAppointment } from '@/hooks/useAppointments';
import { usePatientReviews } from '@/hooks/useReviews';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { Loader2, AlertCircle, Calendar, Clock, CreditCard, FileText, RefreshCw, XCircle, ChevronLeft, ChevronRight, Filter, ArrowUpDown, CheckCircle2, TimerIcon, Ban } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatAmount } from '@/lib/payment-config';
import { getPersistedPaymentState, clearPersistedPaymentState, PersistedPaymentState } from '@/lib/payment-storage';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { devLog } from '@/lib/dev-log';
import { hasSettledPayment, SETTLED_PAYMENT_STATUS_QUERY } from '@/lib/settled-payment';
import { Illustration } from '@/components/Illustration';
import emptyAppointmentsIllustration from '@/assets/illustrations/vide-rendez-vous.svg';

/** Colonnes de `GET /payments` utilisées par l'onglet. */
interface PaymentSummary {
  id: string;
  appointment_id: string;
  status: string;
  payout_status: string | null;
}

interface AppointmentsTabProps {
  onPaymentRequired: (appointmentId: string) => void;
}

const appointmentCardId = (appointmentId: string) => `rdv-${appointmentId}`;

export default function AppointmentsTab({ onPaymentRequired }: AppointmentsTabProps) {
  const navigate = useNavigate();
  const { data: user } = useAuthUser();
  const patientId = user?.id;
  const patientName = (user?.metadata?.full_name as string | undefined) || user?.email || 'Patient';
  const queryClient = useQueryClient();

  const [orphanedPayment, setOrphanedPayment] = useState<PersistedPaymentState | null>(null);
  const [isRecoveringPayment, setIsRecoveringPayment] = useState(false);
  // Document 15 §101 : l'encadré « Paiement requis » renvoie vers la carte du rendez-vous,
  // qui porte seule « Payer maintenant » et « Annuler » (avec sa confirmation, document 15 §30).
  const [listTab, setListTab] = useState<'upcoming' | 'past'>('upcoming');

  // Pagination
  const [currentPage, setCurrentPage] = useState(0);
  const pageSize = 10;

  // Filtres
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const { data: appointmentsResult, isLoading, isError, refetch, isFetching } = usePatientAppointments(patientId, currentPage, pageSize);
  // Document 15 §82 : rendez-vous déjà évalués (50 derniers avis, comme l'onglet « Mes évaluations »).
  const { data: myReviews, isSuccess: reviewsLoaded } = usePatientReviews(patientId);
  const reviewedAppointmentIds = useMemo(() => new Set((myReviews ?? []).map((r) => r.appointment_id)), [myReviews]);
  const appointments = useMemo(() => appointmentsResult?.data || [], [appointmentsResult?.data]);
  const mutateAppointment = useMutateAppointment();
  const createAppointment = useCreateAppointment(patientId, patientName);

  // Vérifier les paiements orphelins au chargement
  useEffect(() => {
    const checkOrphanedPayment = async () => {
      const persistedPayment = getPersistedPaymentState();

      if (!persistedPayment) {
        setOrphanedPayment(null);
        return;
      }

      // Vérifier si le paiement est ancien (> 30 minutes = probablement expiré)
      const MAX_AGE_MS = 30 * 60 * 1000;
      if (Date.now() - persistedPayment.lastUpdated > MAX_AGE_MS) {
        devLog('[OrphanedPayment] Payment state too old, clearing');
        clearPersistedPaymentState();
        setOrphanedPayment(null);
        return;
      }

      // Vérifier si le paiement était en cours
      if (persistedPayment.paymentStatus !== 'pending') {
        clearPersistedPaymentState();
        setOrphanedPayment(null);
        return;
      }

      // Vérifier le statut réel du paiement côté serveur
      if (persistedPayment.paymentId) {
        try {
          const paymentData = await api.get<PaymentSummary>(`/payments/${persistedPayment.paymentId}`);

          if (paymentData) {
            if (paymentData.status === 'paid') {
              // Le paiement a réussi via webhook, nettoyer et rafraîchir
              clearPersistedPaymentState();
              setOrphanedPayment(null);
              // Document 15 §98 : préfixe des listes du patient (l'ancienne clé `patient-appointments` n'existait pas).
              queryClient.invalidateQueries({ queryKey: ['appointments', 'patient'] });
              queryClient.invalidateQueries({ queryKey: ['payments'] });
              toast({
                title: '✅ Paiement confirmé',
                description: 'Votre paiement précédent a été validé avec succès.',
              });
              return;
            } else if (paymentData.status === 'failed' || paymentData.status === 'canceled') {
              // Le paiement a échoué, nettoyer
              clearPersistedPaymentState();
              setOrphanedPayment(null);
              return;
            }
          }
        } catch (error) {
          console.error('[OrphanedPayment] Error checking payment status:', error);
        }
      }

      // Le paiement est vraiment orphelin
      devLog('[OrphanedPayment] Found orphaned payment:', persistedPayment.appointmentId);
      setOrphanedPayment(persistedPayment);
    };

    checkOrphanedPayment();
  }, [queryClient]);

  // Récupérer un paiement orphelin
  const handleRecoverPayment = async () => {
    if (!orphanedPayment) return;

    setIsRecoveringPayment(true);

    try {
      // Synchroniser le statut avec FedaPay
      if (orphanedPayment.paymentId) {
        let synced = false;
        try {
          await api.post(`/payments/${orphanedPayment.paymentId}/sync`);
          synced = true;
        } catch (error) {
          console.warn('[OrphanedPayment] Sync error:', errorMessage(error));
        }

        if (synced) {
          // Rafraîchir les données
          await queryClient.invalidateQueries({ queryKey: ['appointments', 'patient', patientId] });
          await queryClient.invalidateQueries({ queryKey: ['payments'] });

          // Revérifier le statut
          const paymentData = await api.get<PaymentSummary>(`/payments/${orphanedPayment.paymentId}`);

          if (paymentData?.status === 'paid') {
            clearPersistedPaymentState();
            setOrphanedPayment(null);
            toast({
              title: '✅ Paiement confirmé',
              description: 'Votre paiement a été validé avec succès.',
            });
            return;
          }
        }
      }

      // Le paiement n'est pas encore confirmé, proposer de réessayer
      toast({
        title: 'Paiement non finalisé',
        description: 'Le paiement n\'a pas encore été confirmé. Vous pouvez réessayer ou annuler.',
        variant: 'destructive',
      });

    } catch (error) {
      console.error('[OrphanedPayment] Recovery error:', error);
      toast({
        title: 'Erreur',
        description: 'Impossible de vérifier le statut du paiement.',
        variant: 'destructive',
      });
    } finally {
      setIsRecoveringPayment(false);
    }
  };

  // Annuler un paiement orphelin
  const handleDismissOrphanedPayment = async () => {
    if (!orphanedPayment) return;

    try {
      // Essayer d'annuler le paiement côté serveur (POST /payments/:id/cancel)
      let paymentId = orphanedPayment.paymentId;
      if (!paymentId && orphanedPayment.appointmentId) {
        const open = await api.get<PaymentSummary[]>('/payments', { query: { appointmentId: orphanedPayment.appointmentId, limit: 5 } });
        paymentId = open.find((p) => ['initiated', 'pending', 'authorized'].includes(p.status))?.id ?? null;
      }
      if (paymentId) {
        await api.post(`/payments/${paymentId}/cancel`);
      }
    } catch (error) {
      console.error('[OrphanedPayment] Cancel error:', error);
    }

    clearPersistedPaymentState();
    setOrphanedPayment(null);
    toast({
      title: 'Paiement annulé',
      description: 'Le paiement en cours a été annulé. Vous pouvez en créer un nouveau.',
    });
  };

  // Document 15 §97 : seuls les paiements encaissés décident du bandeau « Paiement requis ». Les lire tous
  // statuts confondus, limités aux 100 derniers, laissait un rendez-vous payé plus ancien à payer.
  const { data: payments } = useQuery({
    queryKey: ['payments', patientId, 'settled'],
    queryFn: async () => {
      if (!patientId) return [];
      // L'utilisateur est déduit du jeton
      return api.get<PaymentSummary[]>('/payments', { query: { status: SETTLED_PAYMENT_STATUS_QUERY, limit: 200 } });
    },
    enabled: !!patientId,
  });

  const handleCancel = async (id: string) => {
    try {
      // POST /appointments/:id/cancel (annule aussi le paiement en attente)
      await mutateAppointment.mutateAsync({ id, action: 'cancel' });
      toast({
        title: 'Rendez-vous annulé',
        description: 'Le rendez-vous a été annulé avec succès.'
      });
    } catch (error) {
      toast({
        title: 'Erreur',
        description: errorMessage(error, 'Impossible d\'annuler le rendez-vous.'),
        variant: 'destructive'
      });
    }
  };

  const confirmedAwaitingPayment = appointments?.filter(apt => {
    if (apt.status === 'pending_payment') return true;
    if (apt.status === 'confirmed') return !hasSettledPayment(payments, apt.id);
    return false;
  }) || [];
  const paymentDueIds = new Set(confirmedAwaitingPayment.map(apt => apt.id));

  /** Affiche la carte du rendez-vous (onglet « À venir », filtre retiré) puis la fait défiler à l'écran. */
  const showAppointmentCard = (appointmentId: string) => {
    setStatusFilter('all');
    setListTab('upcoming');
    window.setTimeout(() => {
      const card = document.getElementById(appointmentCardId(appointmentId));
      if (!card) return;
      card.scrollIntoView({ block: 'start' });
      (card.querySelector<HTMLElement>('[data-action="pay"]') ?? card.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
    }, 0);
  };

  // Statistiques des rendez-vous
  const stats = useMemo(() => {
    const allAppointments = appointments || [];
    return {
      total: allAppointments.length,
      confirmed: allAppointments.filter(a => a.status === 'confirmed').length,
      awaiting: allAppointments.filter(a => a.status === 'awaiting_practitioner' || a.status === 'pending_payment').length,
      completed: allAppointments.filter(a => a.status === 'completed').length,
      cancelled: allAppointments.filter(a => a.status === 'cancelled' || a.status === 'rejected').length,
    };
  }, [appointments]);

  // Filtrage et tri des rendez-vous
  const filteredAndSortedAppointments = useMemo(() => {
    let filtered = [...appointments];

    // Appliquer le filtre par statut
    if (statusFilter !== 'all') {
      filtered = filtered.filter(apt => {
        if (statusFilter === 'confirmed') return apt.status === 'confirmed';
        if (statusFilter === 'awaiting') return apt.status === 'awaiting_practitioner' || apt.status === 'pending_payment';
        if (statusFilter === 'to-confirm') return apt.status === 'awaiting_confirmation';
        if (statusFilter === 'completed') return apt.status === 'completed';
        if (statusFilter === 'cancelled') return apt.status === 'cancelled' || apt.status === 'rejected';
        return true;
      });
    }

    // Appliquer le tri
    filtered.sort((a, b) => {
      const dateA = new Date(`${a.date}T${a.time}`);
      const dateB = new Date(`${b.date}T${b.time}`);
      return sortOrder === 'asc' ? dateA.getTime() - dateB.getTime() : dateB.getTime() - dateA.getTime();
    });

    return filtered;
  }, [appointments, statusFilter, sortOrder]);

  const upcomingAppointments = filteredAndSortedAppointments.filter(
    apt => apt.status !== 'completed' && apt.status !== 'cancelled' && apt.status !== 'rejected'
  );
  const pastAppointments = filteredAndSortedAppointments.filter(
    apt => apt.status === 'completed' || apt.status === 'cancelled' || apt.status === 'rejected'
  );

  // Pagination
  const totalPages = Math.ceil((appointmentsResult?.count || 0) / pageSize);

  if (isLoading) {
    return (
      <div role="status" className="flex items-center justify-center py-12">
        <Loader2 aria-hidden="true" className="h-8 w-8 animate-spin text-muted-foreground" />
        <span className="sr-only">Chargement des rendez-vous…</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Document 15 §101 : message d'erreur unique de l'onglet (la page n'affiche plus le sien ici). */}
      {isError && (
        <Card role="alert" className="border-destructive">
          <CardContent className="flex flex-col sm:flex-row sm:items-center gap-4 py-4">
            <div className="flex min-w-0 items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
              <span>Une erreur est survenue lors du chargement de vos rendez-vous.</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={isFetching}
              onClick={() => {
                // Même relecture que la page : liste paginée, compteurs et paiements du patient.
                queryClient.invalidateQueries({ queryKey: ['appointments', 'patient', patientId] });
                queryClient.invalidateQueries({ queryKey: ['payments', patientId] });
              }}
            >
              Réessayer
            </Button>
          </CardContent>
        </Card>
      )}
      {/* Statistiques */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="text-lg font-bold">{stats.total}</p>
            </div>
          </div>
        </Card>
        <Card className="p-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-500" />
            <div>
              <p className="text-xs text-muted-foreground">Confirmés</p>
              <p className="text-lg font-bold text-green-700 dark:text-green-500">{stats.confirmed}</p>
            </div>
          </div>
        </Card>
        <Card className="p-3">
          <div className="flex items-center gap-2">
            <TimerIcon className="h-4 w-4 text-orange-500" />
            <div>
              <p className="text-xs text-muted-foreground">En attente</p>
              <p className="text-lg font-bold text-orange-600">{stats.awaiting}</p>
            </div>
          </div>
        </Card>
        <Card className="p-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-gray-500" />
            <div>
              <p className="text-xs text-muted-foreground">Terminés</p>
              <p className="text-lg font-bold text-gray-600">{stats.completed}</p>
            </div>
          </div>
        </Card>
        <Card className="p-3">
          <div className="flex items-center gap-2">
            <Ban className="h-4 w-4 text-red-500" />
            <div>
              <p className="text-xs text-muted-foreground">Annulés</p>
              <p className="text-lg font-bold text-red-600">{stats.cancelled}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Alerte paiement orphelin */}
      {orphanedPayment && (
        <Card className="border-orange-500 bg-orange-500/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-orange-600 flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              Paiement interrompu détecté
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Un paiement a été initié mais n'a pas été finalisé. Vérifiez son statut ou annulez-le.
            </p>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 space-y-2">
                <p className="text-sm">
                  <span className="text-muted-foreground">Montant:</span>{' '}
                  <span className="font-semibold">{formatAmount(orphanedPayment.amount)}</span>
                </p>
                <p className="text-sm">
                  <span className="text-muted-foreground">Opérateur:</span>{' '}
                  <span className="font-semibold uppercase">{orphanedPayment.paymentMethod}</span>
                </p>
                {orphanedPayment.appointmentId && (
                  <p className="text-sm">
                    <span className="text-muted-foreground">RDV ID:</span>{' '}
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="font-mono text-xs bg-muted px-1 rounded cursor-help">
                            {orphanedPayment.appointmentId.substring(0, 8)}...
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="font-mono text-xs">{orphanedPayment.appointmentId}</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Initié le {new Date(orphanedPayment.lastUpdated).toLocaleString('fr-FR')}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={handleRecoverPayment}
                  disabled={isRecoveringPayment}
                >
                  {isRecoveringPayment ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Vérification...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Vérifier le statut
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDismissOrphanedPayment}
                  disabled={isRecoveringPayment}
                >
                  <XCircle className="h-4 w-4 mr-2" />
                  Annuler
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {confirmedAwaitingPayment.length > 0 && (
        <Card className="border-destructive bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-destructive flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              Paiement requis ({confirmedAwaitingPayment.length})
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Les praticiens ont accepté ces rendez-vous. Procédez au paiement pour finaliser.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {confirmedAwaitingPayment.map(appointment => (
              <div key={appointment.id} className="p-4 bg-background rounded-lg border space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-semibold">{appointment.practitionerName}</p>
                    <p className="text-sm text-muted-foreground">{appointment.specialty}</p>
                  </div>
                  <Badge variant="destructive">Paiement requis</Badge>
                </div>
                {typeof appointment.paymentAmount === 'number' && (
                  <p className="text-sm font-semibold">{formatAmount(appointment.paymentAmount)}</p>
                )}
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>{new Date(appointment.date).toLocaleDateString('fr-FR')} à {appointment.time}</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-9 whitespace-normal text-left"
                  aria-label={`Voir le rendez-vous pour payer ou annuler : ${appointment.practitionerName}, le ${new Date(appointment.date).toLocaleDateString('fr-FR')}`}
                  onClick={() => showAppointmentCard(appointment.id)}
                >
                  <CreditCard className="h-4 w-4 mr-2 shrink-0" />
                  Voir le rendez-vous pour payer ou annuler
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold">Mes rendez-vous</h2>
          {!isError && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => refetch()}
              disabled={isFetching}
              title="Rafraîchir"
              aria-label="Rafraîchir les rendez-vous"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filtre par statut */}
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label="Filtrer les rendez-vous par statut" className="w-[150px] h-9">
              <Filter className="h-4 w-4 mr-2" />
              <SelectValue placeholder="Filtrer" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              <SelectItem value="confirmed">Confirmés</SelectItem>
              <SelectItem value="awaiting">En attente</SelectItem>
              <SelectItem value="to-confirm">À confirmer</SelectItem>
              <SelectItem value="completed">Terminés</SelectItem>
              <SelectItem value="cancelled">Annulés</SelectItem>
            </SelectContent>
          </Select>

          {/* Tri */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
            className="h-9"
          >
            <ArrowUpDown className="h-4 w-4 mr-2" />
            {sortOrder === 'desc' ? 'Plus récent' : 'Plus ancien'}
          </Button>

          {patientId && (
            <NewAppointmentDialog
              onSubmit={async (data) => {
                try {
                  const result = await createAppointment.mutateAsync(data);
                  toast({
                    title: 'Rendez-vous créé',
                    description: 'Votre rendez-vous a été créé. Veuillez procéder au paiement pour le confirmer.'
                  });
                  return result;
                } catch (error) {
                  toast({
                    title: 'Erreur',
                    description: error instanceof Error ? error.message : 'Impossible de créer le rendez-vous.',
                    variant: 'destructive'
                  });
                  throw error;
                }
              }}
            />
          )}
        </div>
      </div>
      
      <Tabs value={listTab} onValueChange={(value) => setListTab(value === 'past' ? 'past' : 'upcoming')} className="space-y-4">
        <TabsList>
          <TabsTrigger value="upcoming">À venir</TabsTrigger>
          <TabsTrigger value="past">Historique</TabsTrigger>
        </TabsList>

        <TabsContent value="upcoming" className="space-y-4">
          {upcomingAppointments.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Illustration src={emptyAppointmentsIllustration} className="mb-4" />
                <p className="text-muted-foreground">Aucun rendez-vous à venir</p>
                <p className="text-sm text-muted-foreground mt-2">
                  Utilisez le bouton "+ Nouveau rendez-vous" ci-dessus pour prendre rendez-vous.
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              {upcomingAppointments.map(appointment => (
                <div key={appointment.id} id={appointmentCardId(appointment.id)} className="space-y-4 scroll-mt-24">
                  <AppointmentCard
                    appointment={appointment}
                    userRole="patient"
                    onCancel={handleCancel}
                    onPaymentRequired={onPaymentRequired}
                    paymentDue={paymentDueIds.has(appointment.id)}
                    hideContact={appointment.status === 'confirmed' || appointment.status === 'in-progress'}
                  />
                  {(appointment.status === 'confirmed' || appointment.status === 'in-progress') && (
                    <PractitionerTracking
                      appointmentId={appointment.id}
                      practitionerName={appointment.practitionerName}
                      patientAddress={appointment.address}
                      initialStatus={appointment.practitionerStatus}
                      onOpenMessaging={() => navigate(`${ROUTES.DASHBOARD_PATIENT}?tab=messages&appointment=${encodeURIComponent(appointment.id)}`)}
                    />
                  )}
                </div>
              ))}
            </>
          )}
        </TabsContent>

        <TabsContent value="past" className="space-y-4">
          {pastAppointments.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Illustration src={emptyAppointmentsIllustration} className="mb-4" />
                <p className="text-muted-foreground">Aucun rendez-vous passé</p>
                <p className="text-sm text-muted-foreground mt-2">
                  Les rendez-vous terminés ou annulés apparaîtront ici.
                </p>
              </CardContent>
            </Card>
          ) : (
            pastAppointments.map(appointment => (
              <AppointmentCard
                key={appointment.id}
                appointment={appointment}
                userRole="patient"
                reviewed={reviewsLoaded ? reviewedAppointmentIds.has(appointment.id) : undefined}
              />
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t pt-4">
          <p className="text-sm text-muted-foreground">
            Page {currentPage + 1} sur {totalPages} ({appointmentsResult?.count || 0} rendez-vous)
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.max(0, p - 1))}
              disabled={currentPage === 0 || isFetching}
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Précédent
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.min(totalPages - 1, p + 1))}
              disabled={currentPage >= totalPages - 1 || isFetching}
            >
              Suivant
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

