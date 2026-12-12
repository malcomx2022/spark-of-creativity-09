import { LoadingState } from '@/components/LoadingState';
import { getOwnPractitionerProfile } from "@/lib/api/practitioner-profile";
import { useDashboardTab } from '@/hooks/useDashboardTab';
import { PractitionerMessagesSection } from '@/components/dashboard/practitioner/PractitionerMessagesSection';
import { useState, useMemo, lazy, Suspense } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  User,
  Bell,
  HelpCircle,
  Users,
  ClipboardList,
  Loader2,
  Wallet
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage, isApiError } from "@/lib/api";
import { useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import { useCoachGroupSessions } from "@/hooks/useGroupSessions";
import { usePractitionerAppointments, useMutateAppointment } from "@/hooks/useAppointments";
import { useCoachStats } from "@/hooks/useCoachStats";
import { CoachStatsCards } from "@/components/coach/CoachStatsCards";
import { useVisitIdleHold } from '@/hooks/useVisitIdleHold';

// Lazy load tabs
const SessionsTab = lazy(() => import("@/components/dashboard/coach/tabs/SessionsTab"));
const AppointmentsTab = lazy(() => import("@/components/dashboard/coach/tabs/AppointmentsTab"));
const AvailabilityTab = lazy(() => import("@/components/dashboard/coach/tabs/AvailabilityTab"));
const ProfileTab = lazy(() => import("@/components/dashboard/coach/tabs/ProfileTab"));
const NotificationsTab = lazy(() => import("@/components/dashboard/coach/tabs/NotificationsTab"));
const SupportTab = lazy(() => import("@/components/dashboard/coach/tabs/SupportTab"));
const CoachPayoutsSection = lazy(() => import("@/components/dashboard/coach/CoachPayoutsSection"));
const PaymentInfoSection = lazy(() => import("@/components/dashboard/practitioner/PaymentInfoSection").then(m => ({ default: m.PaymentInfoSection })));

const COACH_TABS = ['sessions', 'appointments', 'revenue', 'availability', 'profile', 'notifications', 'support', 'messages'] as const;

export default function CoachDashboard() {
  const [activeTab, setActiveTab] = useDashboardTab(COACH_TABS, 'sessions');
  const { data: user, isLoading: isLoadingUser } = useAuthUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  // Fetch coach profile
  const { data: coach, isLoading: isLoadingCoach } = useQuery({
    queryKey: ['coach-profile', user?.id],
    queryFn: async () => {
      if (!user?.id) return null;

      try {
        const me = await getOwnPractitionerProfile();
        return me.practitioner_type === 'coach_sportif' ? me : null;
      } catch (error) {
        if (isApiError(error, 404)) return null;
        throw error;
      }
    },
    enabled: !!user?.id,
  });

  const {
    sessions,
    isLoading: isLoadingSessions,
    cancelSessionAsync,
    isCancelling,
    confirmSessionAsync,
    isConfirming,
    completeSessionAsync,
    isCompleting,
  } = useCoachGroupSessions(!!coach);

  // Fetch individual appointments for coach
  const {
    data: appointmentsResult,
    isLoading: isLoadingAppointments,
  } = usePractitionerAppointments(coach?.id, 0, 100);
  
  const appointments = useMemo(() => appointmentsResult?.data || [], [appointmentsResult?.data]);
  // Document 15 §102 : une visite en cours retient la déconnexion pour inactivité.
  useVisitIdleHold(appointments);

  const mutateAppointment = useMutateAppointment();
  const [processingAppointment, setProcessingAppointment] = useState<string | null>(null);
  const [sessionsLimit, setSessionsLimit] = useState(10);

  // Document 15 §62 : indicateurs calculés par l'API (GET /stats/coach), sur toutes les données et avec la
  // commission configurée, et non plus ici sur les 100 derniers éléments avec un taux fixe.
  const { data: coachStats } = useCoachStats(!!coach);

  const handleCancelSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setCancelDialogOpen(true);
  };

  const handleConfirmCancelSession = async () => {
    if (!selectedSessionId) return;

    try {
      await cancelSessionAsync(selectedSessionId);
      setCancelDialogOpen(false);
      setSelectedSessionId(null);
    } catch (error) {
      // L'erreur est déjà gérée par le hook (toast affiché)
      // On garde le dialog ouvert pour permettre de réessayer
      console.error('Erreur annulation séance:', error);
    }
  };

  const handleConfirmSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setConfirmDialogOpen(true);
  };

  // Document 15 §85 : clôture d'une séance passée (POST /group-sessions/:id/complete), seule voie vers « terminee ».
  const handleCompleteSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setCompleteDialogOpen(true);
  };

  const handleConfirmCompleteSession = async () => {
    if (!selectedSessionId) return;
    try {
      await completeSessionAsync(selectedSessionId);
      setCompleteDialogOpen(false);
      setSelectedSessionId(null);
    } catch (error) {
      // Toast affiché par le hook ; la fenêtre reste ouverte pour réessayer.
      console.error('Erreur clôture séance:', error);
    }
  };

  const handleConfirmConfirmSession = async () => {
    if (!selectedSessionId) return;

    try {
      await confirmSessionAsync(selectedSessionId);
      setConfirmDialogOpen(false);
      setSelectedSessionId(null);
    } catch (error) {
      // L'erreur est déjà gérée par le hook (toast affiché)
      // On garde le dialog ouvert pour permettre de réessayer
      console.error('Erreur confirmation séance:', error);
    }
  };

  const handleAcceptAppointment = async (appointmentId: string) => {
    if (processingAppointment === appointmentId) return;
    
    setProcessingAppointment(appointmentId);
    try {
      // POST /appointments/:id/respond : passage en pending_payment et notification du patient
      try {
        await api.post(`/appointments/${appointmentId}/respond`, { action: 'accept' });
      } catch (error) {
        if (isApiError(error, 409)) {
          toast({
            title: 'Rendez-vous déjà traité',
            description: 'Ce rendez-vous a déjà été accepté ou refusé.',
          });
          return;
        }
        throw error;
      }

      // L'edge function met déjà à jour le statut à 'pending_payment'
      // Invalider les queries pour rafraîchir les données
      await queryClient.invalidateQueries({ queryKey: ['appointments', 'practitioner', coach?.id] });

      toast({
        title: 'Rendez-vous accepté',
        description: 'Le patient a été notifié et peut maintenant procéder au paiement.'
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Error:', error);
      }
      toast({
        title: 'Erreur',
        description: errorMessage(error, 'Impossible d\'accepter le rendez-vous.'),
        variant: 'destructive'
      });
    } finally {
      setProcessingAppointment(null);
    }
  };

  /**
   * Document 15 §101 : « Terminer » et « Annuler » sur un rendez-vous individuel confirmé, comme
   * dans l'espace praticien (`complete` enregistre la fin de consultation, `cancel` annule aussi
   * le paiement en attente et retient les fonds d'un rendez-vous payé, document 15 §100).
   */
  const handleStatusUpdate = async (appointmentId: string, status: 'completed' | 'cancelled') => {
    if (processingAppointment === appointmentId) return;
    setProcessingAppointment(appointmentId);
    try {
      await mutateAppointment.mutateAsync(status === 'cancelled' ? { id: appointmentId, action: 'cancel' } : { id: appointmentId, action: 'complete' });
      toast(status === 'completed'
        ? { title: 'Consultation terminée', description: 'Le rendez-vous a été marqué comme terminé.' }
        : { title: '✅ Rendez-vous annulé', description: 'Le client a été notifié. Le paiement en attente a été annulé si nécessaire.', variant: 'destructive' });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Appointment status update error:', error);
      }
      toast({
        title: 'Erreur',
        description: errorMessage(error, 'Impossible de mettre à jour le rendez-vous.'),
        variant: 'destructive'
      });
    } finally {
      setProcessingAppointment(null);
    }
  };

  const handleRejectAppointment = async (appointmentId: string) => {
    if (processingAppointment === appointmentId) return;
    
    setProcessingAppointment(appointmentId);
    try {
      // L'API cherche un remplaçant et notifie le patient ; on relit ensuite le rendez-vous
      try {
        await api.post(`/appointments/${appointmentId}/respond`, { action: 'reject' });
      } catch (error) {
        if (isApiError(error, 409)) {
          toast({
            title: 'Rendez-vous déjà traité',
            description: 'Ce rendez-vous a déjà été accepté ou refusé.',
          });
          return;
        }
        throw error;
      }

      await mutateAppointment.mutateAsync({ id: appointmentId, action: 'refresh' });

      toast({
        title: 'Rendez-vous refusé',
        description: 'Le patient a été notifié.'
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Error:', error);
      }
      toast({
        title: 'Erreur',
        description: errorMessage(error, 'Impossible de refuser le rendez-vous.'),
        variant: 'destructive'
      });
    } finally {
      setProcessingAppointment(null);
    }
  };

  if (isLoadingUser || isLoadingCoach) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-secondary/20 to-primary-glow/10 flex items-center justify-center">
        <div role="status" className="text-center">
          <div aria-hidden="true" className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Chargement...</p>
        </div>
      </div>
    );
  }

  if (!coach) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-secondary/20 to-primary-glow/10">
        <Header />
        <main className="pt-24 pb-12">
          <div className="container mx-auto px-4">
            <Card className="max-w-md mx-auto">
              <CardHeader>
                <CardTitle>Profil non trouvé</CardTitle>
                <CardDescription>
                  Votre profil de coach sportif n'a pas été trouvé.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={() => navigate('/')}>
                  Retour à l'accueil
                </Button>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-secondary/20 to-primary-glow/10">
      <Header />
      
      <main className="pt-24 pb-12">
        <div className="container mx-auto px-4">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2">
              Bienvenue, Coach {coach.name} 👋
            </h1>
            <p className="text-muted-foreground">
              Gérez vos séances de coaching et suivez vos statistiques
            </p>
          </div>

          {/* Stats Cards */}
          <CoachStatsCards stats={coachStats} />

          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
            <div className="overflow-x-auto">
            <TabsList className="inline-flex min-w-max min-h-12 h-auto justify-start">
              <TabsTrigger value="sessions" className="gap-2">
                <Users className="h-4 w-4" />
                <span className="sm:hidden">Séan.</span>
                <span className="hidden sm:inline">Séances</span>
              </TabsTrigger>
              <TabsTrigger value="appointments" className="gap-2">
                <ClipboardList className="h-4 w-4" />
                <span className="sm:hidden">RDV</span>
                <span className="hidden sm:inline">Rendez-vous</span>
              </TabsTrigger>
              <TabsTrigger value="revenue" className="gap-2">
                <Wallet className="h-4 w-4" />
                <span className="sm:hidden">Rev.</span>
                <span className="hidden sm:inline">Revenus</span>
              </TabsTrigger>
              <TabsTrigger value="availability" className="gap-2">
                <Calendar className="h-4 w-4" />
                <span className="sm:hidden">Dispo</span>
                <span className="hidden sm:inline">Disponibilité</span>
              </TabsTrigger>
              <TabsTrigger value="profile" className="gap-2">
                <User className="h-4 w-4" />
                <span className="sm:hidden">Prof.</span>
                <span className="hidden sm:inline">Profil</span>
              </TabsTrigger>
              <TabsTrigger value="notifications" className="gap-2">
                <Bell className="h-4 w-4" />
                <span className="sm:hidden">Not.</span>
                <span className="hidden sm:inline">Notifications</span>
              </TabsTrigger>
              <TabsTrigger value="support" className="gap-2">
                <HelpCircle className="h-4 w-4" />
                <span className="sm:hidden">Aide</span>
                <span className="hidden sm:inline">Support</span>
              </TabsTrigger>
              <TabsTrigger value="messages">Messages</TabsTrigger>
            </TabsList>
            </div>

            <TabsContent value="messages"><PractitionerMessagesSection /></TabsContent>
            <TabsContent value="sessions">
              <Suspense fallback={
                <LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-8 w-8 text-primary" />
              }>
                <SessionsTab 
                  coach={coach}
                  sessions={sessions}
                  isLoadingSessions={isLoadingSessions}
                  onCancelSession={handleCancelSession}
                  onConfirmSession={handleConfirmSession}
                  onCompleteSession={handleCompleteSession}
                />
              </Suspense>
            </TabsContent>

            <TabsContent value="appointments">
              <Suspense fallback={
                <LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-8 w-8 text-primary" />
              }>
                <AppointmentsTab
                  appointments={appointments}
                  isLoadingAppointments={isLoadingAppointments}
                  processingAppointment={processingAppointment}
                  onAcceptAppointment={handleAcceptAppointment}
                  onRejectAppointment={handleRejectAppointment}
                  onCompleteAppointment={(id) => handleStatusUpdate(id, 'completed')}
                  onCancelAppointment={(id) => handleStatusUpdate(id, 'cancelled')}
                />
              </Suspense>
            </TabsContent>

            <TabsContent value="revenue">
              <Suspense fallback={
                <LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-8 w-8 text-primary" />
              }>
                <div className="space-y-6">
                  <PaymentInfoSection practitionerId={coach.id} practitionerName={coach.name} />
                  <CoachPayoutsSection coachId={coach.id} coachName={coach.name} />
                </div>
              </Suspense>
            </TabsContent>

            <TabsContent value="availability">
              <Suspense fallback={
                <LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-8 w-8 text-primary" />
              }>
                <AvailabilityTab practitionerId={coach.id} practitionerData={coach} />
              </Suspense>
            </TabsContent>

            <TabsContent value="profile">
              <Suspense fallback={
                <LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-8 w-8 text-primary" />
              }>
                <ProfileTab practitionerId={coach.id} practitionerData={coach} />
              </Suspense>
            </TabsContent>

            <TabsContent value="notifications">
              <Suspense fallback={
                <LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-8 w-8 text-primary" />
              }>
                <NotificationsTab />
              </Suspense>
            </TabsContent>

            <TabsContent value="support">
              <Suspense fallback={
                <LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-8 w-8 text-primary" />
              }>
                <SupportTab />
              </Suspense>
            </TabsContent>
          </Tabs>
        </div>
      </main>

      {/* Cancel Session Dialog */}
      <AlertDialog open={cancelDialogOpen} onOpenChange={(open) => !isCancelling && setCancelDialogOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler la séance ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. Les participants seront notifiés de l'annulation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>Non</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmCancelSession} disabled={isCancelling}>
              {isCancelling ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Annulation...</>
              ) : (
                "Oui, annuler"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Complete Session Dialog */}
      <AlertDialog open={completeDialogOpen} onOpenChange={(open) => !isCompleting && setCompleteDialogOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clôturer la séance ?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirmez que la séance a bien eu lieu. Elle passera au statut « Terminée » et ses revenus seront comptés
              dans votre tableau de bord. Une séance clôturée ne peut plus être modifiée ni annulée.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCompleting}>Non</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmCompleteSession} disabled={isCompleting}>
              {isCompleting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Clôture...</>
              ) : (
                "Oui, clôturer"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Session Dialog */}
      <AlertDialog open={confirmDialogOpen} onOpenChange={(open) => !isConfirming && setConfirmDialogOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la séance ?</AlertDialogTitle>
            <AlertDialogDescription>
              Les participants seront notifiés de la confirmation de la séance.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isConfirming}>Non</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmConfirmSession} disabled={isConfirming}>
              {isConfirming ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Confirmation...</>
              ) : (
                "Oui, confirmer"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
