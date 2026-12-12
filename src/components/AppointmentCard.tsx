import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Calendar, Clock, MapPin, User, FileText, MessageSquare, Info, Copy, Check, Star } from 'lucide-react';
import type { Appointment } from '@/types/appointment';
import { ContactDialog } from '@/components/ContactDialog';
import { ConsultationConfirmation } from '@/components/ConsultationConfirmation';
import { ReviewDialog } from '@/components/ReviewDialog';
import { useAuthUser } from '@/hooks/useAuthUser';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { formatDateFull } from '@/lib/date-utils';
import { formatAmount } from '@/lib/payment-config';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

// Formater la durée en format lisible (1h30 au lieu de 90 min)
function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (mins === 0) return `${hours}h`;
  return `${hours}h${mins.toString().padStart(2, '0')}`;
}

interface AppointmentCardProps {
  appointment: Appointment;
  userRole: 'patient' | 'practitioner';
  onCancel?: (id: string) => void;
  onConfirm?: (id: string) => void;
  onReject?: (id: string) => void;
  onComplete?: (id: string) => void;
  onPaymentRequired?: (appointmentId: string) => void;
  /**
   * Patient : paiement attendu (`pending_payment`, ou `confirmed` sans paiement réglé, calculé par
   * l'appelant à partir des paiements). Document 15 §101 : seule la carte propose « Payer maintenant ».
   */
  paymentDue?: boolean;
  /**
   * Document 15 §101 : masque « Écrire » quand l'écran affiche déjà « Écrire au praticien »
   * (suivi du praticien sous la carte du patient), pour ne pas proposer deux fois le même message.
   */
  hideContact?: boolean;
  disabled?: boolean;
  /**
   * Patient, consultation terminée : `false` propose « Laisser un avis », `true` indique l'avis envoyé,
   * absent (avis non chargés) n'affiche rien. Document 15 §82.
   */
  reviewed?: boolean;
}

export function AppointmentCard({ appointment, userRole, onCancel, onConfirm, onReject, onComplete, onPaymentRequired, paymentDue, hideContact = false, disabled = false, reviewed }: AppointmentCardProps) {
  const { data: user } = useAuthUser();
  const [contactDialogOpen, setContactDialogOpen] = useState(false);
  const [confirmAcceptOpen, setConfirmAcceptOpen] = useState(false);
  const [confirmRejectOpen, setConfirmRejectOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [addressCopied, setAddressCopied] = useState(false);
  const [consultationConfirmationOpen, setConsultationConfirmationOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const canReview = userRole === 'patient' && appointment.status === 'completed' && reviewed === false;
  // Document 15 §51 : consultation terminée par le praticien, en attente de la réponse du patient.
  const awaitingPatientConfirmation = appointment.status === 'awaiting_confirmation';

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(appointment.address);
      setAddressCopied(true);
      toast({
        title: 'Adresse copiée',
        description: 'L\'adresse a été copiée dans le presse-papiers.',
      });
      setTimeout(() => setAddressCopied(false), 2000);
    } catch {
      toast({
        title: 'Erreur',
        description: 'Impossible de copier l\'adresse.',
        variant: 'destructive',
      });
    }
  };
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'confirmed':
        return 'bg-green-500/10 text-green-700 border-green-500/20';
      case 'pending_payment':
        return 'bg-amber-500/10 text-amber-700 border-amber-500/20';
      case 'awaiting_practitioner':
        return 'bg-orange-500/10 text-orange-700 border-orange-500/20';
      case 'pending':
        return 'bg-yellow-500/10 text-yellow-700 border-yellow-500/20';
      case 'in-progress':
        return 'bg-blue-500/10 text-blue-700 border-blue-500/20';
      case 'awaiting_confirmation':
        return 'bg-indigo-500/10 text-indigo-700 border-indigo-500/20';
      case 'completed':
        return 'bg-gray-500/10 text-gray-700 border-gray-500/20';
      case 'cancelled_unpaid':
      case 'cancelled':
        return 'bg-red-500/10 text-red-700 border-red-500/20';
      case 'rejected':
        return 'bg-red-500/10 text-red-700 border-red-500/20';
      default:
        return 'bg-gray-500/10 text-gray-700 border-gray-500/20';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'confirmed':
        return 'Confirmé';
      case 'pending_payment':
        return '💳 Paiement requis';
      case 'awaiting_practitioner':
        return 'En attente praticien';
      case 'pending':
        return 'En attente';
      case 'in-progress':
        return 'En cours';
      case 'awaiting_confirmation':
        return userRole === 'patient' ? 'À confirmer' : 'En attente du patient';
      case 'completed':
        return 'Terminé';
      case 'cancelled':
        return 'Annulé';
      case 'cancelled_unpaid':
        return 'Annulé (non payé)';
      case 'rejected':
        return 'Refusé';
      default:
        return status;
    }
  };

  return (
    <Card className="hover:shadow-lg transition-shadow">
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <CardTitle className="text-lg">
              {userRole === 'patient' ? appointment.practitionerName : appointment.patientName}
            </CardTitle>
            <p className="text-sm text-muted-foreground">{appointment.specialty}</p>
          </div>
          <Badge className={getStatusColor(appointment.status)}>
            {getStatusLabel(appointment.status)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex items-center gap-2 text-sm">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <span>{formatDateFull(appointment.date)}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <span>{appointment.time} ({formatDuration(appointment.duration)})</span>
          </div>
          <div className="flex items-center gap-2 text-sm col-span-2">
            <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="truncate max-w-[300px] cursor-help">{appointment.address}</span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-sm">
                  <p>{appointment.address}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 flex-shrink-0"
              onClick={handleCopyAddress}
              title="Copier l'adresse"
            >
              {addressCopied ? (
                <Check className="h-3 w-3 text-green-500" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </Button>
          </div>
          <div className="flex items-center gap-2 text-sm col-span-2">
            <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="truncate max-w-[350px] cursor-help">{appointment.reason}</span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-md">
                  <p>{appointment.reason}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>

        {appointment.notes && (
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-sm text-muted-foreground">{appointment.notes}</p>
          </div>
        )}

        {userRole === 'patient' && appointment.status === 'pending_payment' && (
          <Alert className="bg-green-50 border-green-200 dark:bg-green-950/30 dark:border-green-800">
            <Info className="h-4 w-4 text-green-600 dark:text-green-400" />
            <AlertDescription className="text-sm text-green-700 dark:text-green-300">
              ✅ {appointment.practitionerName} a accepté votre demande ! Veuillez effectuer le paiement pour confirmer définitivement votre rendez-vous.
            </AlertDescription>
          </Alert>
        )}

        {userRole === 'patient' && appointment.status === 'awaiting_practitioner' && (
          <Alert className="bg-blue-50 border-blue-200 dark:bg-blue-950/30 dark:border-blue-800">
            <Info className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <AlertDescription className="text-sm text-blue-700 dark:text-blue-300">
              Votre demande a été envoyée à {appointment.practitionerName}. Le praticien répondra généralement sous 30 minutes. Vous recevrez une notification dès qu'il acceptera.
            </AlertDescription>
          </Alert>
        )}

        {awaitingPatientConfirmation && (
          <Alert className="bg-indigo-50 border-indigo-200 dark:bg-indigo-950/30 dark:border-indigo-800">
            <Info className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <AlertDescription className="text-sm text-indigo-700 dark:text-indigo-300">
              {userRole === 'patient'
                ? `${appointment.practitionerName} a terminé la consultation. Confirmez qu'elle a bien eu lieu ou signalez un problème. Sans réponse sous 24 h et sans signalement, elle est confirmée automatiquement.`
                : 'Consultation terminée. Le patient a 24 h pour la confirmer ou signaler un problème ; sans réponse ni signalement, elle est confirmée automatiquement.'}
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          {userRole === 'patient' && awaitingPatientConfirmation && (
            <Button onClick={() => setConsultationConfirmationOpen(true)} size="sm" className="flex-1">
              Confirmer la consultation
            </Button>
          )}
          {userRole === 'practitioner' && appointment.status === 'awaiting_practitioner' && onConfirm && onReject && (
            <>
              <Button
                onClick={() => setConfirmAcceptOpen(true)}
                size="sm"
                className="flex-1"
                disabled={disabled}
              >
                Accepter
              </Button>
              <Button
                onClick={() => setConfirmRejectOpen(true)}
                size="sm"
                variant="destructive"
                className="flex-1"
                disabled={disabled}
              >
                Refuser
              </Button>
            </>
          )}
          {userRole === 'patient' && (appointment.status === 'pending_payment' || (paymentDue === true && appointment.status === 'confirmed')) && onPaymentRequired && (
            <Button onClick={() => onPaymentRequired(appointment.id)} size="sm" className="flex-1" data-action="pay">
              💳 Payer maintenant
            </Button>
          )}
          {userRole === 'practitioner' && (appointment.status === 'confirmed' || appointment.status === 'in-progress') && onComplete && (
            <Button onClick={() => onComplete(appointment.id)} size="sm" variant="secondary" className="flex-1">
              Terminer
            </Button>
          )}
          {canReview && (
            <Button onClick={() => setReviewOpen(true)} size="sm" className="flex-1">
              <Star className="h-4 w-4 mr-1" aria-hidden="true" />
              Laisser un avis
            </Button>
          )}
          {userRole === 'patient' && appointment.status === 'completed' && reviewed === true && (
            <Badge variant="secondary" className="self-center">
              <Star className="h-3 w-3 mr-1 fill-yellow-400 text-yellow-400" aria-hidden="true" />
              Avis envoyé
            </Badge>
          )}
          {/* Consultation déjà terminée : le patient confirme ou signale un problème, il ne l'annule pas. */}
          {appointment.status !== 'completed' && appointment.status !== 'cancelled' && appointment.status !== 'rejected' && !awaitingPatientConfirmation && onCancel && (
            <Button onClick={() => setConfirmCancelOpen(true)} size="sm" variant="outline" className="flex-1">
              Annuler
            </Button>
          )}
          {/* Envoie un message dans la conversation du rendez-vous (ce n'est pas un appel). */}
          {!hideContact && (
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              onClick={() => setContactDialogOpen(true)}
            >
              <MessageSquare className="h-4 w-4 mr-1" aria-hidden="true" />
              Écrire
            </Button>
          )}
        </div>
      </CardContent>

      {canReview && (
        <ReviewDialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          appointmentId={appointment.id}
          practitionerName={appointment.practitionerName}
        />
      )}

      {userRole === 'patient' && awaitingPatientConfirmation && (
        <ConsultationConfirmation
          open={consultationConfirmationOpen}
          onOpenChange={setConsultationConfirmationOpen}
          appointmentId={appointment.id}
          practitionerName={appointment.practitionerName}
        />
      )}

      {user?.id && (
        <ContactDialog
          open={contactDialogOpen}
          onOpenChange={setContactDialogOpen}
          appointment={appointment}
          userId={user.id}
          userRole={userRole}
        />
      )}

      {/* Dialog de confirmation d'acceptation */}
      <AlertDialog open={confirmAcceptOpen} onOpenChange={setConfirmAcceptOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer l'acceptation</AlertDialogTitle>
            <AlertDialogDescription>
              Voulez-vous accepter ce rendez-vous avec <strong>{appointment.patientName}</strong> le{' '}
              <strong>{formatDateFull(appointment.date)}</strong> à <strong>{appointment.time}</strong> ?
              <br /><br />
              Le patient recevra une demande de paiement de <strong>{formatAmount(appointment.paymentAmount || 15000)}</strong> pour confirmer définitivement.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onConfirm?.(appointment.id);
                setConfirmAcceptOpen(false);
              }}
            >
              Accepter le rendez-vous
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog de confirmation de refus */}
      <AlertDialog open={confirmRejectOpen} onOpenChange={setConfirmRejectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer le refus</AlertDialogTitle>
            <AlertDialogDescription>
              Voulez-vous refuser ce rendez-vous avec <strong>{appointment.patientName}</strong> ?
              <br /><br />
              Le système recherchera automatiquement un praticien alternatif pour le patient.
              Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onReject?.(appointment.id);
                setConfirmRejectOpen(false);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Refuser le rendez-vous
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Document 15 §30 : l'annulation est définitive ; une simple pression sur Entrée ne doit pas la déclencher. */}
      <AlertDialog open={confirmCancelOpen} onOpenChange={setConfirmCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler ce rendez-vous ?</AlertDialogTitle>
            <AlertDialogDescription>
              Rendez-vous avec <strong>{userRole === 'patient' ? appointment.practitionerName : appointment.patientName}</strong> le{' '}
              <strong>{formatDateFull(appointment.date)}</strong> à <strong>{appointment.time}</strong>.
              <br /><br />
              {userRole === 'patient' ? 'Le praticien' : 'Le patient'} sera prévenu. Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Garder le rendez-vous</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onCancel?.(appointment.id);
                setConfirmCancelOpen(false);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Annuler le rendez-vous
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
