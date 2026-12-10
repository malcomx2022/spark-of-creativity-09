import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type DisputeStatus = 'open' | 'investigating' | 'resolved' | 'closed';

/** Ligne de `GET /disputes` : litiges dont l'utilisateur est déclarant ou partie, avec le rendez-vous aplati. */
export interface MyDispute {
  id: string;
  raised_by: string;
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

/** Message de `GET /disputes/:id/messages` (déclarant et administrateurs seulement). */
export interface DisputeMessage {
  id: string;
  dispute_id: string;
  sender_id: string;
  message: string;
  created_at: string;
  sender_name: string | null;
}

/** Document 15 §84 : fil d'échanges d'un litige, lu à l'ouverture. */
export function useDisputeMessages(disputeId: string, enabled = true) {
  return useQuery({
    queryKey: ['disputes', 'messages', disputeId],
    queryFn: () => api.get<DisputeMessage[]>(`/disputes/${disputeId}/messages`),
    enabled,
  });
}

/** Envoi d'un message : l'API prévient l'autre côté (déclarant ou équipe) et refuse un litige fermé. */
export function useSendDisputeMessage(disputeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (message: string) => api.post<DisputeMessage>(`/disputes/${disputeId}/messages`, { message }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['disputes', 'messages', disputeId] }),
  });
}
