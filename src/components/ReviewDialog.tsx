import { useState } from 'react';
import { Star } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/hooks/use-toast';
import { useCreateReview } from '@/hooks/useReviews';
import { ApiError, errorMessage } from '@/lib/api';

/** Même limite que l'API (`createReviewSchema`). */
const COMMENT_MAX_LENGTH = 2000;
const RATING_LABELS = ['Très insatisfait', 'Insatisfait', 'Correct', 'Satisfait', 'Très satisfait'];

interface ReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointmentId: string;
  practitionerName: string;
}

/**
 * Document 15 §82 : évaluation d'une consultation terminée par le patient (POST /reviews).
 * L'API vérifie l'auteur, le statut et l'unicité ; un second envoi reçoit 409 (§81).
 */
export function ReviewDialog({ open, onOpenChange, appointmentId, practitionerName }: ReviewDialogProps) {
  const createReview = useCreateReview();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');

  const close = (next: boolean) => {
    if (!next) {
      setRating(0);
      setComment('');
    }
    onOpenChange(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating || createReview.isPending) return;
    try {
      await createReview.mutateAsync({ appointment_id: appointmentId, rating, comment });
      toast({ title: 'Merci pour votre avis', description: `Votre évaluation de ${practitionerName} a été enregistrée.` });
      close(false);
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 409) {
        // Déjà évalué (autre onglet, double envoi) ou consultation plus évaluable : le formulaire n'a plus d'objet.
        toast({ title: 'Avis non enregistré', description: error.message, variant: 'destructive' });
        close(false);
        return;
      }
      toast({ title: 'Erreur', description: errorMessage(error, 'Impossible d’enregistrer votre avis. Veuillez réessayer.'), variant: 'destructive' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="bg-background sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Évaluer la consultation</DialogTitle>
          <DialogDescription>Votre note, votre commentaire et votre nom seront visibles sur le profil public de {practitionerName}.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Note</legend>
            <div className="flex flex-wrap items-center gap-1">
              {[1, 2, 3, 4, 5].map((value) => (
                <label key={value} className="cursor-pointer rounded-md p-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                  <input
                    type="radio"
                    name={`rating-${appointmentId}`}
                    value={value}
                    checked={rating === value}
                    onChange={() => setRating(value)}
                    className="sr-only"
                    aria-label={`${value} sur 5 — ${RATING_LABELS[value - 1]}`}
                  />
                  <Star aria-hidden="true" className={`h-8 w-8 ${value <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground'}`} />
                </label>
              ))}
            </div>
            <p className="min-h-5 text-sm text-muted-foreground" aria-live="polite">
              {rating ? `${rating}/5 — ${RATING_LABELS[rating - 1]}` : 'Choisissez une note de 1 à 5.'}
            </p>
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor={`review-comment-${appointmentId}`}>Commentaire (facultatif)</Label>
            <Textarea
              id={`review-comment-${appointmentId}`}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={COMMENT_MAX_LENGTH}
              rows={4}
              placeholder="Ponctualité, écoute, qualité des soins…"
            />
            <p className="text-right text-xs text-muted-foreground">{comment.length}/{COMMENT_MAX_LENGTH}</p>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => close(false)} disabled={createReview.isPending}>
              Annuler
            </Button>
            <Button type="submit" disabled={!rating || createReview.isPending}>
              {createReview.isPending ? 'Envoi…' : 'Publier mon avis'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
