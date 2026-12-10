import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { LoadingState } from '@/components/LoadingState';
import { toast } from '@/hooks/use-toast';
import { useAuthUser } from '@/hooks/useAuthUser';
import { useDisputeMessages, useSendDisputeMessage, type DisputeMessage } from '@/hooks/useDisputes';
import { errorMessage } from '@/lib/api';

/** Même limite que l'API (`disputeMessageSchema`). */
const MESSAGE_MAX_LENGTH = 5000;

interface DisputeThreadProps {
  disputeId: string;
  /** Auteur du signalement : distingue ses messages de ceux de l'équipe. */
  raisedBy: string;
  /** `admin` : l'équipe voit le nom des intervenants ; `party` : le déclarant voit « Équipe DomiCares ». */
  viewer: 'admin' | 'party';
  /** Litige fermé : l'API refuse tout nouveau message. */
  closed: boolean;
}

/**
 * Document 15 §84 : échanges entre le déclarant d'un litige et l'équipe (`GET`/`POST /disputes/:id/messages`).
 * L'autre partie du rendez-vous n'y a pas accès (règle de l'API).
 */
export function DisputeThread({ disputeId, raisedBy, viewer, closed }: DisputeThreadProps) {
  const { data: user } = useAuthUser();
  const { data: messages = [], isLoading, isError, error, refetch } = useDisputeMessages(disputeId);
  const send = useSendDisputeMessage(disputeId);
  const [draft, setDraft] = useState('');
  const inputId = `dispute-reply-${disputeId}`;

  const author = (m: DisputeMessage) => {
    if (m.sender_id === user?.id) return 'Vous';
    if (viewer === 'party') return 'Équipe DomiCares';
    return m.sender_id === raisedBy ? `${m.sender_name ?? 'Déclarant'} (déclarant)` : `${m.sender_name ?? 'Administrateur'} (équipe)`;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || send.isPending) return;
    try {
      await send.mutateAsync(text);
      setDraft('');
      toast({ title: 'Message envoyé', description: viewer === 'party' ? 'Notre équipe est prévenue.' : 'Le déclarant est prévenu.' });
    } catch (err) {
      toast({ title: 'Message non envoyé', description: errorMessage(err, 'Impossible d’envoyer le message. Réessayez.'), variant: 'destructive' });
    }
  };

  return (
    <section className="space-y-3" aria-label="Échanges">
      {isLoading ? (
        <LoadingState label="Chargement des échanges..." className="flex items-center gap-2 text-sm text-muted-foreground" iconClassName="h-4 w-4" />
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive">
          <span>{errorMessage(error, 'Impossible de charger les échanges.')}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>Réessayer</Button>
        </div>
      ) : messages.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun message pour le moment.</p>
      ) : (
        <ol className="space-y-2" aria-label="Messages">
          {messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <li key={m.id} className={`rounded-md border p-3 text-sm ${mine ? 'bg-primary/5' : 'bg-muted/50'}`}>
                <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{author(m)}</span>
                  <time dateTime={m.created_at}>{new Date(m.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words">{m.message}</p>
              </li>
            );
          })}
        </ol>
      )}

      {closed ? (
        <p className="text-sm text-muted-foreground">Ce litige est fermé : il n’accepte plus de message.</p>
      ) : (
        <form onSubmit={submit} className="space-y-2">
          <Label htmlFor={inputId}>{viewer === 'party' ? 'Écrire à notre équipe' : 'Répondre au déclarant'}</Label>
          <Textarea id={inputId} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={MESSAGE_MAX_LENGTH} rows={3} />
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={!draft.trim() || send.isPending}>
              <Send className="h-4 w-4 mr-2" aria-hidden="true" />
              {send.isPending ? 'Envoi…' : 'Envoyer'}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
