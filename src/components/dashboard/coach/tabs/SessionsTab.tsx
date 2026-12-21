import { groupSessionAwaitingClosure, orderCoachSessions, type GroupSessionRow } from "@/hooks/useGroupSessions";
import { useState, useMemo } from "react";
import { Card, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GroupSessionCard } from "@/components/coach/GroupSessionCard";
import { CreateGroupSessionDialog } from "@/components/coach/CreateGroupSessionDialog";
import { EditGroupSessionDialog } from "@/components/coach/EditGroupSessionDialog";
import { Illustration } from "@/components/Illustration";
import emptySessionsIllustration from "@/assets/illustrations/vide-seances.svg";

interface SessionsTabProps {
  coach: { id: string };
  sessions: GroupSessionRow[];
  isLoadingSessions: boolean;
  onCancelSession: (sessionId: string) => void;
  onConfirmSession: (sessionId: string) => void;
  onCompleteSession: (sessionId: string) => void;
}

export default function SessionsTab({
  coach,
  sessions,
  isLoadingSessions,
  onCancelSession,
  onConfirmSession,
  onCompleteSession,
}: SessionsTabProps) {
  const [editingSession, setEditingSession] = useState<GroupSessionRow>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [sessionsLimit, setSessionsLimit] = useState(10);

  const handleEditSession = (sessionId: string) => {
    const session = sessions?.find(s => s.id === sessionId);
    if (session) {
      setEditingSession(session);
      setEditDialogOpen(true);
    }
  };

  const sortedSessions = useMemo(() => orderCoachSessions(sessions ?? []), [sessions]);
  const awaitingClosure = useMemo(() => sortedSessions.filter((s) => groupSessionAwaitingClosure(s)).length, [sortedSessions]);

  const displayedSessions = sortedSessions.slice(0, sessionsLimit);
  const hasMoreSessions = sortedSessions.length > sessionsLimit;

  // Determine empty state message
  const getEmptyStateMessage = () => {
    if (!sessions || sessions.length === 0) {
      return {
        title: "Aucune séance créée pour le moment",
        subtitle: "Créez votre première séance de groupe"
      };
    }

    const now = new Date();
    const allInPast = sessions.every(s => new Date(s.scheduled_date) < now);
    const allCancelled = sessions.every(s => s.status === 'annulee');

    if (allCancelled) {
      return {
        title: "Toutes vos séances ont été annulées",
        subtitle: "Créez une nouvelle séance pour recommencer"
      };
    }

    if (allInPast) {
      return {
        title: "Toutes vos séances sont terminées",
        subtitle: "Créez une nouvelle séance à venir"
      };
    }

    return {
      title: "Aucune séance disponible",
      subtitle: "Créez une nouvelle séance"
    };
  };

  const emptyState = getEmptyStateMessage();

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between sm:items-center">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold">Mes séances de groupe</h2>
          <CardDescription>Gérez et créez vos séances de coaching</CardDescription>
        </div>
        <CreateGroupSessionDialog coachId={coach.id} />
      </div>

      {isLoadingSessions ? (
        <div role="status" className="text-center py-12">
          <div aria-hidden="true" className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Chargement des séances...</p>
        </div>
      ) : sortedSessions && sortedSessions.length > 0 ? (
        <>
          {awaitingClosure > 0 && (
            <p role="status" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {awaitingClosure === 1
                ? "1 séance passée attend votre clôture : ses revenus ne sont comptés qu'une fois la séance clôturée."
                : `${awaitingClosure} séances passées attendent votre clôture : leurs revenus ne sont comptés qu'une fois la séance clôturée.`}
            </p>
          )}
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Affichage {displayedSessions.length} sur {sortedSessions.length} séances
            </p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {displayedSessions.map((session) => (
              <GroupSessionCard
                key={session.id}
                session={session}
                isCoachView
                onEdit={handleEditSession}
                onCancel={onCancelSession}
                onConfirm={onConfirmSession}
                onComplete={onCompleteSession}
              />
            ))}
          </div>
          {hasMoreSessions && (
            <Button
              variant="outline"
              onClick={() => setSessionsLimit(prev => prev + 10)}
              className="w-full"
            >
              Voir plus
            </Button>
          )}
        </>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <Illustration src={emptySessionsIllustration} className="mb-4" />
            <p className="text-muted-foreground mb-2 font-semibold">
              {emptyState.title}
            </p>
            {/* Pas de second bouton « Créer une séance de groupe » : celui de l'en-tête reste visible. */}
            <p className="text-sm text-muted-foreground">
              {emptyState.subtitle}
            </p>
          </CardContent>
        </Card>
      )}

      <EditGroupSessionDialog
        session={editingSession}
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
      />
    </div>
  );
}
