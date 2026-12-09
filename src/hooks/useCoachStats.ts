import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, onTableChange } from '@/lib/api';

/** Réponse de `GET /stats/coach` : compteurs et revenus nets calculés par l'API sur toutes les données. */
export interface CoachStats {
  upcomingSessions: number;
  upcomingAppointments: number;
  totalParticipants: number;
  /** Part revenant au coach : 1 − `payment_commission_rate` configuré. */
  revenueRate: number;
  sessionsRevenue: number;
  appointmentsRevenue: number;
  totalRevenue: number;
}

/**
 * Indicateurs du tableau de bord coach (document 15 §62). Ils étaient recalculés dans le navigateur sur les
 * 100 derniers éléments avec un taux fixe de 63 %, alors que la commission est configurée (5 % par défaut).
 */
export function useCoachStats(enabled: boolean) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['coach-stats'],
    queryFn: () => api.get<CoachStats>('/stats/coach'),
    enabled,
  });

  // Mêmes déclencheurs que les listes du tableau de bord : un rendez-vous ou une séance qui change.
  useEffect(() => {
    if (!enabled) return;
    return onTableChange(['appointments', 'group_sessions', 'group_session_participants'], () => {
      queryClient.invalidateQueries({ queryKey: ['coach-stats'] });
    });
  }, [enabled, queryClient]);

  return query;
}
