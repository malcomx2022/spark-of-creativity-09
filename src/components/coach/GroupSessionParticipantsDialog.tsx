import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Phone, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LoadingState } from "@/components/LoadingState";
import { useGroupSessionParticipants, type GroupSessionParticipant } from "@/hooks/useGroupSessions";

const STATUS: Record<string, { label: string; className: string }> = {
  paid: { label: "Payé", className: "bg-green-700" },
  pending: { label: "Paiement en attente", className: "bg-amber-600" },
  refunded: { label: "Remboursé", className: "bg-gray-500" },
};

interface Props {
  sessionId: string;
  sessionName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Liste des inscrits d'une séance pour son coach (document 15 §86) : nom, état du paiement et, pour une inscription
 * payée seulement, le numéro de téléphone (l'API ne le transmet pas sinon).
 */
export function GroupSessionParticipantsDialog({ sessionId, sessionName, open, onOpenChange }: Props) {
  const { data, isLoading, isError, refetch, isFetching } = useGroupSessionParticipants(sessionId, open);
  const paid = data?.filter((p) => p.payment_status === "paid").length ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        {/* Marge à droite : le titre et le nom de la séance ne passent pas sous le bouton de fermeture. */}
        <DialogHeader className="pr-8">
          <DialogTitle>Participants</DialogTitle>
          <DialogDescription className="break-words">{sessionName}</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <LoadingState label="Chargement des participants…" className="flex items-center justify-center gap-2 py-6" />
        ) : isError ? (
          <div role="alert" className="space-y-3 py-4 text-sm">
            <p className="text-destructive">Impossible de charger les participants.</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
              Réessayer
            </Button>
          </div>
        ) : !data?.length ? (
          <p className="py-4 text-sm text-muted-foreground">Aucun inscrit pour le moment.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {data.length} inscrit{data.length > 1 ? "s" : ""}, dont {paid} payé{paid > 1 ? "s" : ""}. Le numéro de
              téléphone n’est visible que pour les inscriptions payées.
            </p>
            <ul aria-label="Participants" className="divide-y rounded-md border">
              {data.map((p: GroupSessionParticipant) => {
                const status = STATUS[p.payment_status ?? ""] ?? { label: "Statut inconnu", className: "bg-gray-500" };
                return (
                  <li key={p.id} className="flex flex-col gap-1 p-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium break-words min-w-0">{p.full_name || "Participant sans nom"}</span>
                      <Badge className={status.className}>{status.label}</Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Inscrit le {format(new Date(p.joined_at), "d MMMM yyyy 'à' HH:mm", { locale: fr })}
                    </span>
                    {p.phone && (
                      <a
                        href={`tel:${p.phone}`}
                        aria-label={`Appeler ${p.full_name || "le participant"} au ${p.phone}`}
                        className="inline-flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                        {p.phone}
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
