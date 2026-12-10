import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api, errorMessage, onTableChange } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

export interface GroupSessionRow {
  id: string;
  coach_id: string;
  session_name: string;
  session_type: string;
  description?: string | null;
  max_participants: number;
  min_participants: number;
  current_participants: number | null;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  price_per_person: number;
  location: string;
  status: 'planifiee' | 'confirmee' | 'annulee' | 'terminee' | null;
  created_at: string;
  updated_at?: string;
  coach?: { id: string; name: string; image?: string | null; specialty?: string | null } | null;
  participants_paid?: number;
  participants_pending?: number;
}

interface SessionsPage {
  data: GroupSessionRow[];
  count: number;
}

/**
 * Séances de groupe à venir (catalogue public, filtrable par coach) : `GET /api/group-sessions`.
 * L'API ne renvoie que les séances planifiées / confirmées dont la date n'est pas passée.
 */
export function useGroupSessions(coachId?: string, page = 0, pageSize = 50) {
  const queryClient = useQueryClient();

  const { data: sessions, isLoading } = useQuery({
    queryKey: ['group-sessions', coachId, page],
    queryFn: () => api.get<SessionsPage>('/group-sessions', { query: { coachId, page, limit: pageSize }, auth: false }),
    enabled: true
  });

  // Temps réel : séances et inscriptions (current_participants) via la passerelle Socket.IO de l'API
  useEffect(() => {
    return onTableChange(['group_sessions', 'group_session_participants'], () => {
      queryClient.invalidateQueries({ queryKey: ['group-sessions'] });
    });
  }, [coachId, queryClient]);

  return {
    sessions: sessions?.data || [],
    count: sessions?.count || 0,
    isLoading,
  };
}

/**
 * La séance a commencé (date et heure de début passées), même règle que `GroupSessionsService.isPast` côté API :
 * l'inscription est fermée et le coach peut la clôturer.
 */
export function groupSessionStarted(session: Pick<GroupSessionRow, 'scheduled_date' | 'start_time'>, now = new Date()): boolean {
  return new Date(`${session.scheduled_date.slice(0, 10)}T${session.start_time}`) < now;
}

/** Séance ouverte (planifiée ou confirmée) dont l'heure de début est passée : elle attend la clôture du coach. */
export function groupSessionAwaitingClosure(session: { scheduled_date: string; start_time: string; status: string | null }, now = new Date()): boolean {
  return (session.status === 'planifiee' || session.status === 'confirmee') && groupSessionStarted(session, now);
}

const sessionStart = (s: GroupSessionRow) => new Date(`${s.scheduled_date.slice(0, 10)}T${s.start_time}`).getTime();

/**
 * Ordre d'affichage (document 15 §85) : d'abord les séances passées à clôturer, puis les séances à venir
 * (la plus proche en premier), enfin l'historique (terminées, annulées, la plus récente en premier).
 */
export function orderCoachSessions(sessions: GroupSessionRow[], now = new Date()): GroupSessionRow[] {
  const rank = (s: GroupSessionRow) => (groupSessionAwaitingClosure(s, now) ? 0 : (s.status === 'planifiee' || s.status === 'confirmee') && !groupSessionStarted(s, now) ? 1 : 2);
  return [...sessions].sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? sessionStart(a) - sessionStart(b) : sessionStart(b) - sessionStart(a)));
}

export const COACH_GROUP_SESSIONS_LIMIT = 100;

/**
 * Séances du coach connecté, tous statuts : `GET /group-sessions/coach` (document 15 §85).
 * Le tableau de bord lisait le catalogue public, limité aux séances ouvertes et non passées : une séance disparaissait
 * le lendemain sans pouvoir être clôturée, alors que seules les séances « terminee » comptent dans les revenus
 * (`GET /stats/coach`).
 */
export function useCoachGroupSessions(enabled: boolean) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['group-sessions', 'coach'],
    queryFn: () => api.get<SessionsPage>('/group-sessions/coach', { query: { page: 0, limit: COACH_GROUP_SESSIONS_LIMIT } }),
    enabled,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['group-sessions'] });
    queryClient.invalidateQueries({ queryKey: ['coach-stats'] });
  };
  const onError = (err: unknown) => {
    toast({ title: "Erreur", description: errorMessage(err), variant: "destructive" });
  };

  const cancelSession = useMutation({
    mutationFn: (sessionId: string) => api.post(`/group-sessions/${sessionId}/cancel`, {}),
    onError,
    onSuccess: () => {
      refresh();
      toast({ title: "Séance annulée", description: "La séance a été annulée avec succès" });
    },
  });

  const confirmSession = useMutation({
    mutationFn: (sessionId: string) => api.post(`/group-sessions/${sessionId}/confirm`, {}),
    onError,
    onSuccess: () => {
      refresh();
      toast({ title: "Séance confirmée", description: "La séance a été confirmée avec succès. Les participants inscrits ont été notifiés." });
    },
  });

  const completeSession = useMutation({
    mutationFn: (sessionId: string) => api.post(`/group-sessions/${sessionId}/complete`, {}),
    onError,
    onSuccess: () => {
      refresh();
      toast({ title: "Séance clôturée", description: "La séance est terminée : ses revenus sont comptés dans votre tableau de bord." });
    },
  });

  useEffect(() => {
    if (!enabled) return;
    return onTableChange(['group_sessions', 'group_session_participants'], () => {
      queryClient.invalidateQueries({ queryKey: ['group-sessions', 'coach'] });
    });
  }, [enabled, queryClient]);

  return {
    sessions: query.data?.data ?? [],
    count: query.data?.count ?? 0,
    isLoading: query.isLoading,
    cancelSessionAsync: cancelSession.mutateAsync,
    isCancelling: cancelSession.isPending,
    confirmSessionAsync: confirmSession.mutateAsync,
    isConfirming: confirmSession.isPending,
    completeSessionAsync: completeSession.mutateAsync,
    isCompleting: completeSession.isPending,
  };
}

/** Ligne de `GET /group-sessions/:id/participants` ; `phone` n'est transmis que pour une inscription payée (§86). */
export interface GroupSessionParticipant {
  id: string;
  patient_id: string;
  payment_status: 'pending' | 'paid' | 'refunded' | null;
  joined_at: string;
  full_name: string | null;
  phone: string | null;
}

/** Participants d'une séance du coach connecté (document 15 §86), chargés à l'ouverture de la liste. */
export function useGroupSessionParticipants(sessionId: string, enabled: boolean) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['group-sessions', 'participants', sessionId],
    queryFn: () => api.get<GroupSessionParticipant[]>(`/group-sessions/${sessionId}/participants`),
    enabled,
  });
  useEffect(() => {
    if (!enabled) return;
    return onTableChange(['group_session_participants'], () => {
      queryClient.invalidateQueries({ queryKey: ['group-sessions', 'participants', sessionId] });
    });
  }, [enabled, queryClient, sessionId]);
  return query;
}
