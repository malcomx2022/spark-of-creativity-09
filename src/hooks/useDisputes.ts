import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type DisputeStatus = 'open' | 'investigating' | 'resolved' | 'closed';

/** Ligne de `GET /disputes` : litiges dont l'utilisateur est déclarant ou partie, avec le rendez-vous aplati. */
export interface MyDispute {
  id: string;
  appointment_id: string | null;
  subject: string;
  description: string;
  status: DisputeStatus | null;
  resolution: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string | null;
  appointment_date: string | null;
  appointment_time: string | null;
  practitioner_name: string | null;
  specialty: string | null;
}

export const MY_DISPUTES_PAGE_SIZE = 10;

/** Document 15 §83 : signalements de l'utilisateur, paginés par l'API (`page` commence à 0). */
export function useMyDisputes(userId: string | undefined, page: number) {
  return useQuery({
    queryKey: ['disputes', 'mine', userId, page],
    queryFn: () => api.get<{ data: MyDispute[]; count: number }>('/disputes', { query: { page, limit: MY_DISPUTES_PAGE_SIZE } }),
    enabled: !!userId,
    placeholderData: keepPreviousData,
  });
}
