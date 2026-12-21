import { LoadingState } from '@/components/LoadingState';
import { getOwnPractitionerProfile } from "@/lib/api/practitioner-profile";
import { useDashboardTab } from '@/hooks/useDashboardTab';
import { useState, useMemo, lazy, Suspense } from 'react';
import { AppointmentCard } from '@/components/AppointmentCard';
import { PractitionerStatusControl } from '@/components/PractitionerStatusControl';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { 
  Calendar, 
  Clock, 
  CheckCircle2,
  AlertCircle,
  Loader2,
  User,
  DollarSign,
  FileText,
  Star,
  MessageSquare,
  HelpCircle,
  Shield,
  ClipboardCheck,
  Wallet,
  GraduationCap,
  Bell
} from 'lucide-react';
import { useAcademyEnabled } from '@/hooks/useAcademy';
import { useToast } from '@/hooks/use-toast';
import { useAuthUser } from '@/hooks/useAuthUser';
import { useMutateAppointment, usePractitionerAppointments } from '@/hooks/useAppointments';
import { useNotifications } from '@/hooks/useNotifications';
import { useQuery } from '@tanstack/react-query';
import { api, errorMessage, isApiError } from '@/lib/api';
import { getKYCMessage, calculateMonthlyTotalMinutes } from '@/lib/practitionerHelpers';
import Header from '@/components/Header';
import { SUPPORT_EMAIL } from '@/lib/contact';
import { useVisitIdleHold } from '@/hooks/useVisitIdleHold';
import { Illustration } from '@/components/Illustration';
import kycPendingIllustration from '@/assets/illustrations/verification-kyc.svg';

// Lazy load dashboard tabs
const ProfessionalProfileSection = lazy(() => import('@/components/dashboard/practitioner/ProfessionalProfileSection').then(m => ({ default: m.ProfessionalProfileSection })));
const AvailabilitySection = lazy(() => import('@/components/dashboard/practitioner/AvailabilitySection'));
const PayoutsSection = lazy(() => import('@/components/dashboard/practitioner/PayoutsSection'));
const PaymentInfoSection = lazy(() => import('@/components/dashboard/practitioner/PaymentInfoSection').then(m => ({ default: m.PaymentInfoSection })));
// Notes SOAP rapides (document 15 §48) ; les comptes rendus formels restent dans « Rapports ».
const CareNotesSection = lazy(() => import('@/components/dashboard/practitioner/CareNotesSection'));
const ReviewsSection = lazy(() => import('@/components/dashboard/practitioner/ReviewsSection'));
const NotificationsSection = lazy(() => import('@/components/dashboard/NotificationsSection').then(m => ({ default: m.NotificationsSection })));
const PractitionerMessagesSection = lazy(() => import('@/components/dashboard/practitioner/PractitionerMessagesSection').then(m => ({ default: m.PractitionerMessagesSection })));
const SupportSection = lazy(() => import('@/components/dashboard/SupportSection').then(m => ({ default: m.SupportSection })));
const ConsultationReportSection = lazy(() => import('@/components/dashboard/practitioner/ConsultationReportSection').then(m => ({ default: m.ConsultationReportSection })));
const LocationSection = lazy(() => import('@/components/dashboard/practitioner/LocationSection').then(m => ({ default: m.LocationSection })));
const AcademySection = lazy(() => import('@/components/dashboard/practitioner/AcademySection').then(m => ({ default: m.AcademySection })));
const DocumentsSection = lazy(() => import('@/components/dashboard/practitioner/DocumentsSection').then(m => ({ default: m.DocumentsSection })));

const PRACTITIONER_TABS = ['appointments', 'profile', 'availability', 'payment-info', 'payouts', 'reports', 'care-notes', 'messages', 'reviews', 'notifications', 'support', 'academy'] as const;

export default function PractitionerDashboard() {
  // Onglet Academy (lien des notifications ?tab=academy) seulement quand l'intégration Akambi est activée.
  const { data: academyEnabled = false } = useAcademyEnabled();
  const practitionerTabs = useMemo(() => PRACTITIONER_TABS.filter((tab) => tab !== 'academy' || academyEnabled), [academyEnabled]);
  const [activeTab, setActiveTab] = useDashboardTab(practitionerTabs, 'appointments');
  const { data: user, isLoading: isLoadingUser } = useAuthUser();
  const { toast } = useToast();
  const [processingAppointment, setProcessingAppointment] = useState<string | null>(null);
  // ✅ CORRECTION P2-6: Augmenter la pagination par défaut pour les praticiens actifs
  const [awaitingLimit, setAwaitingLimit] = useState(20);
  const [confirmedLimit, setConfirmedLimit] = useState(20);
  const [completedLimit, setCompletedLimit] = useState(15);
  const practitionerUserId = user?.id;
  
  // 🔔 Activer les notifications en temps réel
  useNotifications(practitionerUserId);
  const practitionerName =
    (user?.metadata?.full_name as string | undefined) ||
    user?.email ||
    'Praticien';

  // Récupérer les données du praticien
  const { data: practitioner, isLoading: practitionerLoading } = useQuery({
    queryKey: ["practitioner", practitionerUserId],
    queryFn: async () => {
      if (!practitionerUserId) return null;
      try {
        return await getOwnPractitionerProfile();
      } catch (error) {
        if (isApiError(error, 404)) return null;
        throw error;
      }
    },
    enabled: !!practitionerUserId,
  });

  const practitionerId = practitioner?.id;

  const {
    data: appointmentsResult,
    isLoading: isLoadingAppointments,
    isError,
  } = usePractitionerAppointments(practitionerId, 0, 200);
  
  const appointments = useMemo(() => appointmentsResult?.data || [], [appointmentsResult?.data]);
  // Document 15 §102 : une visite en cours retient la déconnexion pour inactivité.
  useVisitIdleHold(appointments);

  const mutateAppointment = useMutateAppointment();

  // ✅ CORRECTION P0-1: Vérifier les deux conditions KYC pour cohérence avec useAppointments
  const canProcessAppointments = practitioner?.can_accept_missions && practitioner?.kyc_status === 'approved';

  const handleAccept = async (appointmentId: string) => {
    if (processingAppointment === appointmentId) return;

    // Bloquer si le compte n'est pas validé (vérifier les deux conditions)
    if (!canProcessAppointments) {
      toast({
        title: 'Compte non activé',
        description: 'Votre compte doit être validé (KYC approuvé) avant d\'accepter des consultations.',
        variant: 'destructive'
      });
      return;
    }
    
    setProcessingAppointment(appointmentId);
    try {
      // Ex Edge Function handle-appointment-response : l'API passe le rendez-vous en pending_payment et notifie le patient
      try {
        await api.post(`/appointments/${appointmentId}/respond`, { action: 'accept' });
      } catch (error) {
        if (isApiError(error, 409)) {
          toast({
            title: 'Rendez-vous déjà traité',
            description: 'Ce rendez-vous a déjà été accepté ou refusé.',
          });
          mutateAppointment.mutate({ id: appointmentId, action: 'refresh' });
          return;
        }
        throw error;
      }
      await mutateAppointment.mutateAsync({ id: appointmentId, action: 'refresh' });

      toast({
        title: 'Rendez-vous accepté',
        description: 'Le patient a été notifié et peut maintenant procéder au paiement.'
      });
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.error('Appointment accept error:', error);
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

  const handleReject = async (appointmentId: string) => {
    if (processingAppointment === appointmentId) return;

    // Bloquer si le compte n'est pas validé (vérifier les deux conditions)
    if (!canProcessAppointments) {
      toast({
        title: 'Compte non activé',
        description: 'Votre compte doit être validé (KYC approuvé) avant de refuser des consultations.',
        variant: 'destructive'
      });
      return;
    }
    
    setProcessingAppointment(appointmentId);
    try {
      // L'API cherche un praticien de remplacement et notifie le patient
      let response: { success?: boolean; status?: string; reassignedTo?: { id: string; name: string } | null } | null = null;
      try {
        response = await api.post(`/appointments/${appointmentId}/respond`, { action: 'reject' });
      } catch (error) {
        if (isApiError(error, 409)) {
          toast({
            title: 'Rendez-vous déjà traité',
            description: 'Ce rendez-vous a déjà été accepté ou refusé.',
          });
          mutateAppointment.mutate({ id: appointmentId, action: 'refresh' });
          return;
        }
        throw error;
      }
      // Le statut peut être 'rejected' ou 'awaiting_practitioner' si réassigné
      await mutateAppointment.mutateAsync({ id: appointmentId, action: 'refresh' });

      toast({
        title: 'Rendez-vous refusé',
        description: response?.reassignedTo
          ? `Le rendez-vous a été réassigné à ${response.reassignedTo.name}.`
          : 'Aucun praticien alternatif n\'a été trouvé. Le patient a été notifié.'
      });
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.error('Appointment reject error:', error);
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

  const handleStatusUpdate = async (id: string, status: 'completed' | 'cancelled') => {
    // ✅ CORRECTION P1-1: Vérifier practitioner ET practitionerId ensemble
    if (!practitioner || !practitionerId) {
      toast({
        title: 'Action impossible',
        description: 'Données du praticien non disponibles. Veuillez rafraîchir la page.',
        variant: 'destructive',
      });
      return;
    }

    try {
      // `cancel` annule aussi le paiement en attente côté API ; `complete` enregistre la fin de consultation
      await mutateAppointment.mutateAsync(status === 'cancelled' ? { id, action: 'cancel' } : { id, action: 'complete' });

      const messages = {
        completed: {
          title: 'Consultation terminée',
          description: 'Le rendez-vous a été marqué comme terminé.'
        },
        cancelled: {
          title: '✅ Rendez-vous annulé',
          description: 'Le patient a été notifié. Le paiement en attente a été annulé si nécessaire.',
          variant: 'destructive' as const
        }
      } as const;

      toast(messages[status]);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Appointment status update error:', error);
      }
      toast({
        title: 'Erreur',
        description: 'Impossible de mettre à jour le rendez-vous.',
        variant: 'destructive'
      });
    }
  };

  const categorizedAppointments = useMemo(() => ({
    awaiting: appointments.filter(apt => apt.status === 'awaiting_practitioner'),
    pendingPayment: appointments.filter(apt => apt.status === 'pending_payment'),
    // Confirmés et consultations commencées : le praticien doit pouvoir suivre puis terminer la visite.
    confirmed: appointments.filter(apt => apt.status === 'confirmed' || apt.status === 'in-progress'),
    // Terminées : confirmées par le patient, ou en attente de sa confirmation (24 h, document 15 §51).
    completed: appointments.filter(apt => apt.status === 'completed' || apt.status === 'awaiting_confirmation'),
  }), [appointments]);

  const isLoading = isLoadingUser || isLoadingAppointments || practitionerLoading;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 flex items-center justify-center">
        <div role="status" className="flex items-center gap-2 text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          <span>Chargement...</span>
        </div>
      </div>
    );
  }

  if (!practitioner) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 p-6">
        <div className="container mx-auto">
          <Card>
            <CardHeader>
              <CardTitle>Profil praticien introuvable</CardTitle>
              <CardDescription>
                Veuillez compléter votre inscription en tant que praticien.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20">
      <Header />
      <main className="container mx-auto px-4 py-8 mt-20">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">Tableau de bord Praticien</h1>
          {/* ✅ CORRECTION P2-1: Fallback pour practitioner.name */}
          <p className="text-muted-foreground">Bienvenue, {practitioner?.name || practitionerName || 'Praticien'}</p>
        </div>

        {/* Alerte pour les comptes non opérationnels */}
        {/* ✅ CORRECTION P0-1: Utiliser canProcessAppointments pour cohérence */}
        {!canProcessAppointments && (
          <Card className="mb-8 border-orange-500 bg-orange-50 dark:bg-orange-950/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-orange-700 dark:text-orange-400">
                <AlertCircle className="h-5 w-5" />
                ⚠️ Compte non opérationnel
              </CardTitle>
              <CardDescription className="text-orange-600 dark:text-orange-300">
                {getKYCMessage(practitioner.kyc_status, practitioner.kyc_comment)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="bg-white/50 dark:bg-black/20 p-4 rounded-lg border border-orange-200 dark:border-orange-800">
                <p className="text-sm font-semibold text-orange-800 dark:text-orange-300 mb-2">
                  🚫 Restrictions actuelles :
                </p>
                <ul className="list-disc list-inside text-sm text-orange-700 dark:text-orange-400 space-y-1">
                  <li>Vous ne pouvez pas accepter de nouvelles consultations</li>
                  <li>Vous ne pouvez pas refuser de consultations</li>
                  <li>Vous pouvez consulter votre dashboard et compléter votre profil</li>
                </ul>
              </div>
              {practitioner.kyc_status === 'pending' && (
                <div className="mt-4 flex flex-col-reverse items-start gap-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-muted-foreground">
                      📋 Documents en cours de vérification :
                    </p>
                    <ul className="list-disc list-inside text-sm text-muted-foreground mt-2 space-y-1">
                      <li>Pièce d'identité</li>
                      <li>Licence d'exercice</li>
                      <li>Diplômes et certifications</li>
                    </ul>
                  </div>
                  {/* Lot P1 (docs/design/01) : dossier en attente de vérification. */}
                  <Illustration src={kycPendingIllustration} className="mx-0 w-24 sm:w-32 shrink-0" />
                </div>
              )}
              {practitioner.kyc_status === 'incomplete' && (
                <p className="text-sm text-muted-foreground mt-4">
                  Veuillez compléter votre dossier dans l'onglet "Profil" ou contactez le support : {SUPPORT_EMAIL}
                </p>
              )}
              {practitioner.kyc_status === 'rejected' && (
                <p className="text-sm text-muted-foreground mt-4">
                  Veuillez contacter le support pour plus d'informations : {SUPPORT_EMAIL}
                </p>
              )}
            </CardContent>
          </Card>
        )}


        {/* Cartes de résumé */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle as="p" className="text-sm font-medium">À traiter</CardTitle>
              <AlertCircle className="h-4 w-4 text-orange-500 flex-shrink-0" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{categorizedAppointments.awaiting.length}</div>
              <p className="text-xs text-muted-foreground">Demandes</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle as="p" className="text-sm font-medium">Confirmés</CardTitle>
              <Calendar className="h-4 w-4 text-green-500 flex-shrink-0" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{categorizedAppointments.confirmed.length}</div>
              <p className="text-xs text-muted-foreground">À venir</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle as="p" className="text-sm font-medium">Terminés</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-blue-500 flex-shrink-0" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{categorizedAppointments.completed.length}</div>
              <p className="text-xs text-muted-foreground">Ce mois</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle as="p" className="text-sm font-medium">Temps total</CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {calculateMonthlyTotalMinutes(appointments)} min
              </div>
              <p className="text-xs text-muted-foreground">Ce mois</p>
            </CardContent>
          </Card>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <div className="border-b">
            <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-muted scrollbar-track-transparent">
              <TabsList className="inline-flex h-auto w-full min-w-max justify-start bg-transparent p-0 gap-0">
                <TabsTrigger value="appointments" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <Calendar className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm">RDV</span>
                </TabsTrigger>
                <TabsTrigger value="profile" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <User className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm">Profil</span>
                </TabsTrigger>
                <TabsTrigger value="availability" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <Clock className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm hidden sm:inline">Disponibilités</span>
                  <span className="text-sm sm:hidden">Dispo</span>
                </TabsTrigger>
                <TabsTrigger value="payment-info" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <Wallet className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm hidden md:inline">Coordonnées</span>
                  <span className="text-sm md:hidden">Pay</span>
                </TabsTrigger>
                <TabsTrigger value="payouts" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <DollarSign className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm">Revenus</span>
                </TabsTrigger>
                <TabsTrigger value="reports" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <ClipboardCheck className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm">Rapports</span>
                </TabsTrigger>
                <TabsTrigger value="care-notes" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <FileText className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm hidden sm:inline">Notes de soin</span>
                  <span className="text-sm sm:hidden">Notes</span>
                </TabsTrigger>
                <TabsTrigger value="messages" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <MessageSquare className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm">Messages</span>
                </TabsTrigger>
                <TabsTrigger value="reviews" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <Star className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm">Avis</span>
                </TabsTrigger>
                {/* Document 15 §101 : l'onglet existait (liens ?tab=notifications) sans entrée dans la barre. */}
                <TabsTrigger value="notifications" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <Bell className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm hidden sm:inline">Notifications</span>
                  <span className="text-sm sm:hidden">Notifs</span>
                </TabsTrigger>
                {academyEnabled && (
                  <TabsTrigger value="academy" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                    <GraduationCap className="h-4 w-4 flex-shrink-0" />
                    <span className="text-sm">Academy</span>
                  </TabsTrigger>
                )}
                <TabsTrigger value="support" className="flex items-center gap-1.5 px-3 py-2.5 data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none bg-transparent">
                  <HelpCircle className="h-4 w-4 flex-shrink-0" />
                  <span className="text-sm">Support</span>
                </TabsTrigger>
              </TabsList>
            </div>
          </div>

          <TabsContent value="appointments" className="space-y-6">
            <div className="mb-6">
              <h2 className="text-2xl font-bold">Mes consultations</h2>
              <CardDescription>Confirmez, terminez ou annulez vos rendez-vous en un clic.</CardDescription>
            </div>

            <Tabs defaultValue="awaiting">
              <TabsList className="flex-wrap h-auto">
                <TabsTrigger value="awaiting">
                  À traiter ({categorizedAppointments.awaiting.length})
                </TabsTrigger>
                <TabsTrigger value="pending-payment">
                  💳 Paiement ({categorizedAppointments.pendingPayment.length})
                </TabsTrigger>
                <TabsTrigger value="confirmed">
                  Confirmés ({categorizedAppointments.confirmed.length})
                </TabsTrigger>
                <TabsTrigger value="completed">
                  Terminés ({categorizedAppointments.completed.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="awaiting" className="space-y-4 mt-4">
                {categorizedAppointments.awaiting.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <CheckCircle2 className="h-12 w-12 text-muted-foreground mb-4" />
                      <p className="text-muted-foreground">Aucune demande en attente</p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {categorizedAppointments.awaiting.slice(0, awaitingLimit).map(appointment => (
                      <div key={appointment.id} className="relative">
                        {processingAppointment === appointment.id && (
                          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm z-10 flex items-center justify-center rounded-lg">
                            <div role="status" className="flex items-center gap-2 text-muted-foreground">
                              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                              <span>Traitement en cours...</span>
                            </div>
                          </div>
                        )}
                        <AppointmentCard
                          appointment={appointment}
                          userRole="practitioner"
                          onConfirm={() => handleAccept(appointment.id)}
                          onReject={() => handleReject(appointment.id)}
                          disabled={!canProcessAppointments}
                        />
                      </div>
                    ))}
                    {categorizedAppointments.awaiting.length > awaitingLimit && (
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => setAwaitingLimit(prev => prev + 10)}
                      >
                        Voir plus ({categorizedAppointments.awaiting.length - awaitingLimit} demandes restantes)
                      </Button>
                    )}
                  </>
                )}
              </TabsContent>

              <TabsContent value="pending-payment" className="space-y-4 mt-4">
                {categorizedAppointments.pendingPayment.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <DollarSign className="h-12 w-12 text-muted-foreground mb-4" />
                      <p className="text-muted-foreground">Aucun rendez-vous en attente de paiement</p>
                      <p className="text-xs text-muted-foreground mt-2">
                        Les rendez-vous apparaîtront ici après que vous les ayez acceptés, en attendant le paiement du patient.
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <Card className="border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/20 mb-4">
                      <CardContent className="py-3">
                        <p className="text-sm text-amber-700 dark:text-amber-300">
                          💳 Ces rendez-vous ont été acceptés et attendent le paiement du patient.
                          Vous serez notifié dès que le paiement sera confirmé.
                        </p>
                      </CardContent>
                    </Card>
                    {categorizedAppointments.pendingPayment.map(appointment => (
                      <AppointmentCard
                        key={appointment.id}
                        appointment={appointment}
                        userRole="practitioner"
                        onCancel={() => handleStatusUpdate(appointment.id, 'cancelled')}
                      />
                    ))}
                  </>
                )}
              </TabsContent>

              <TabsContent value="confirmed" className="space-y-4 mt-4">
                {categorizedAppointments.confirmed.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <Calendar className="h-12 w-12 text-muted-foreground mb-4" />
                      <p className="text-muted-foreground">Aucun rendez-vous confirmé</p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {categorizedAppointments.confirmed.slice(0, confirmedLimit).map(appointment => (
                      <div key={appointment.id} className="space-y-3">
                        <AppointmentCard
                          appointment={appointment}
                          userRole="practitioner"
                          onComplete={() => handleStatusUpdate(appointment.id, 'completed')}
                          onCancel={() => handleStatusUpdate(appointment.id, 'cancelled')}
                        />
                        <PractitionerStatusControl
                          appointmentId={appointment.id}
                          currentStatus={appointment.practitionerStatus ?? 'assigned'}
                          patientName={appointment.patientName}
                          patientAddress={appointment.address}
                          appointmentTime={appointment.time}
                        />
                      </div>
                    ))}
                    {categorizedAppointments.confirmed.length > confirmedLimit && (
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => setConfirmedLimit(prev => prev + 10)}
                      >
                        Voir plus ({categorizedAppointments.confirmed.length - confirmedLimit} rendez-vous restants)
                      </Button>
                    )}
                  </>
                )}
              </TabsContent>

              <TabsContent value="completed" className="space-y-4 mt-4">
                {categorizedAppointments.completed.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <CheckCircle2 className="h-12 w-12 text-muted-foreground mb-4" />
                      <p className="text-muted-foreground">Aucune consultation terminée</p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {categorizedAppointments.completed.slice(0, completedLimit).map(appointment => (
                      <AppointmentCard
                        key={appointment.id}
                        appointment={appointment}
                        userRole="practitioner"
                      />
                    ))}
                    {categorizedAppointments.completed.length > completedLimit && (
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => setCompletedLimit(prev => prev + 10)}
                      >
                        Voir plus ({categorizedAppointments.completed.length - completedLimit} consultations restantes)
                      </Button>
                    )}
                  </>
                )}
              </TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="profile">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <div className="space-y-6">
                <ProfessionalProfileSection
                  practitionerId={practitioner.id}
                  practitionerData={practitioner}
                />
                <LocationSection
                  practitionerId={practitioner.id}
                  practitionerData={practitioner}
                />
                <DocumentsSection practitionerData={practitioner} />
              </div>
            </Suspense>
          </TabsContent>

          <TabsContent value="availability">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <AvailabilitySection
                practitionerId={practitioner.id}
                practitionerData={practitioner}
              />
            </Suspense>
          </TabsContent>

          <TabsContent value="payment-info">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <PaymentInfoSection
                practitionerId={practitioner.id}
                practitionerName={practitioner.name}
              />
            </Suspense>
          </TabsContent>

          <TabsContent value="payouts" className="space-y-6">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <PayoutsSection practitionerId={practitioner.id} />
            </Suspense>
          </TabsContent>


          <TabsContent value="reports">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <ConsultationReportSection practitionerId={practitionerId || ''} />
            </Suspense>
          </TabsContent>

          <TabsContent value="care-notes">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <CareNotesSection practitionerId={practitioner.id} />
            </Suspense>
          </TabsContent>

          <TabsContent value="reviews">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <ReviewsSection practitionerId={practitioner.id} />
            </Suspense>
          </TabsContent>

          <TabsContent value="messages">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <PractitionerMessagesSection />
            </Suspense>
          </TabsContent>

          <TabsContent value="notifications">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <NotificationsSection />
            </Suspense>
          </TabsContent>

          <TabsContent value="support">
            <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
              <SupportSection />
            </Suspense>
          </TabsContent>

          {academyEnabled && (
            <TabsContent value="academy">
              <Suspense fallback={<LoadingState label="Chargement de la section…" visibleLabel={false} className="flex items-center justify-center py-12" iconClassName="h-4 w-4 text-current" />}>
                <AcademySection />
              </Suspense>
            </TabsContent>
          )}
        </Tabs>
      </main>
    </div>
  );
}
