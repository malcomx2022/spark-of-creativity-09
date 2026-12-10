import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useMutateAppointment } from '@/hooks/useAppointments';
import { api, errorMessage } from '@/lib/api';

interface ConsultationConfirmationProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointmentId: string;
  practitionerName: string;
  onConfirmed?: () => void;
}

/**
 * Document 15 §51 : réponse du patient à une consultation terminée par le praticien
 * (`awaiting_confirmation`). Confirmer → `POST /appointments/:id/confirm` (completed) ; signaler un
 * problème → `POST /disputes` (litige transmis à l'équipe). Les textes décrivent les règles de l'API :
 * confirmation automatique après 24 h, versement au praticien selon le délai de retenue du paiement.
 * §55 : un litige actif suspend la confirmation automatique et retient les fonds jusqu'à sa résolution.
 */
export function ConsultationConfirmation({
  open,
  onOpenChange,
  appointmentId,
  practitionerName,
  onConfirmed,
}: ConsultationConfirmationProps) {
  const confirmAppointment = useMutateAppointment();
  const queryClient = useQueryClient();
  const [isReporting, setIsReporting] = useState(false);
  const [issueDescription, setIssueDescription] = useState('');
  const [showIssueForm, setShowIssueForm] = useState(false);
  const isProcessing = confirmAppointment.isPending || isReporting;

  const handleOpenChange = (next: boolean) => {
    if (isProcessing) return;
    if (!next) {
      setShowIssueForm(false);
      setIssueDescription('');
    }
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    try {
      // Confirmation par le patient → completed (patient_confirmed_at posé par l'API) ; listes rafraîchies par le hook.
      await confirmAppointment.mutateAsync({ id: appointmentId, action: 'confirm' });
      toast({
        title: 'Consultation confirmée',
        description: 'Merci, la consultation est enregistrée comme terminée.',
      });
      onConfirmed?.();
      onOpenChange(false);
    } catch (error) {
      toast({
        title: 'Erreur',
        description: errorMessage(error, 'Impossible de confirmer la consultation. Réessayez.'),
        variant: 'destructive',
      });
    }
  };

  const handleReportIssue = async () => {
    if (!issueDescription.trim()) {
      toast({
        title: 'Description requise',
        description: 'Veuillez décrire le problème rencontré.',
        variant: 'destructive',
      });
      return;
    }

    setIsReporting(true);
    try {
      // Litige : l'API vérifie que le rendez-vous concerne le patient et prévient les administrateurs.
      await api.post('/disputes', {
        appointmentId,
        subject: `Problème avec la consultation - ${practitionerName}`,
        description: issueDescription.trim(),
        priority: 'high',
      });
      // Document 15 §83 : le signalement apparaît aussitôt dans l'onglet « Signalements ».
      void queryClient.invalidateQueries({ queryKey: ['disputes'] });
      toast({
        title: 'Problème signalé',
        description: 'Notre équipe va examiner votre signalement. Suivez son traitement dans l’onglet « Signalements ». La consultation ne sera pas confirmée automatiquement pendant cet examen.',
      });
      setShowIssueForm(false);
      setIssueDescription('');
      onOpenChange(false);
    } catch (error) {
      toast({
        title: 'Erreur',
        description: errorMessage(error, 'Impossible de signaler le problème. Réessayez.'),
        variant: 'destructive',
      });
    } finally {
      setIsReporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Confirmation de consultation</DialogTitle>
          <DialogDescription>
            Votre consultation avec {practitionerName} s'est-elle bien déroulée ?
          </DialogDescription>
        </DialogHeader>

        {!showIssueForm ? (
          <div className="space-y-4">
            <Alert>
              <AlertDescription className="text-sm">
                En confirmant, vous indiquez que la consultation a bien eu lieu. Si elle n'a pas eu lieu ou
                s'est mal passée, signalez-le : notre équipe examinera votre demande.
              </AlertDescription>
            </Alert>

            <div className="flex flex-col gap-3">
              <Button
                onClick={handleConfirm}
                disabled={isProcessing}
                className="w-full h-auto min-h-11 whitespace-normal"
                size="lg"
              >
                <CheckCircle2 aria-hidden="true" className="mr-2 h-5 w-5 shrink-0" />
                {confirmAppointment.isPending ? 'Confirmation…' : 'Oui, tout s\'est bien passé'}
              </Button>

              <Button
                onClick={() => setShowIssueForm(true)}
                disabled={isProcessing}
                variant="destructive"
                className="w-full h-auto min-h-11 whitespace-normal"
                size="lg"
              >
                <XCircle aria-hidden="true" className="mr-2 h-5 w-5 shrink-0" />
                Non, j'ai un problème à signaler
              </Button>
            </div>

            <p className="text-xs text-center text-muted-foreground">
              Sans réponse de votre part sous 24 h après la fin de la consultation, elle est confirmée automatiquement, sauf si vous signalez un problème.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Décrivez le problème rencontré. Notre équipe examinera votre demande.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="consultation-issue">Description du problème *</Label>
              <Textarea
                id="consultation-issue"
                placeholder="Que s'est-il passé ? (consultation non effectuée, comportement inapproprié, etc.)"
                value={issueDescription}
                onChange={(e) => setIssueDescription(e.target.value)}
                rows={5}
                maxLength={5000}
                className="resize-none"
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => setShowIssueForm(false)}
                disabled={isProcessing}
                variant="outline"
                className="flex-1"
              >
                Retour
              </Button>
              <Button
                onClick={handleReportIssue}
                disabled={isProcessing}
                variant="destructive"
                className="flex-1"
              >
                {isReporting ? 'Envoi…' : 'Signaler le problème'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
