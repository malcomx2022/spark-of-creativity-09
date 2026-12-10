import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api, onTableChange } from '@/lib/api';
import type { Notification, NotificationPreferences } from '@/types/profile';
import { toast } from '@/hooks/use-toast';
import { playNotificationSound } from '@/lib/notification-sound';

/** Nombre de notifications chargées par l'onglet (dernières en date). */
export const NOTIFICATIONS_PAGE_LIMIT = 50;

type NotificationWithFlag = Notification & { isNew?: boolean };

export function useNotifications(userId?: string) {
  const queryClient = useQueryClient();

  // Listen to realtime notifications (l'API ne diffuse que celles de l'utilisateur connecté)
  useEffect(() => {
    if (!userId) return;

    const queryKey = ['notifications', userId];

    const off = onTableChange('notifications', async (event) => {
      if (event.op !== 'INSERT') {
        // Mise à jour (lecture) ou suppression : rafraîchir la liste
        queryClient.invalidateQueries({ queryKey });
        return;
      }

      // L'événement ne contient pas la ligne : refetch puis détection des nouvelles notifications
      const previous = queryClient.getQueryData<NotificationWithFlag[]>(queryKey);
      const knownIds = new Set((previous ?? []).map((n) => n.id));
      await queryClient.invalidateQueries({ queryKey });
      const next = queryClient.getQueryData<NotificationWithFlag[]>(queryKey) ?? [];
      const fresh = previous === undefined ? [] : next.filter((n) => !knownIds.has(n.id));
      if (fresh.length === 0) return;

      // Play notification sound
      playNotificationSound();

      // Flag the new notifications for the entrance animation
      const freshIds = new Set(fresh.map((n) => n.id));
      queryClient.setQueryData<NotificationWithFlag[]>(queryKey, (old) =>
        (old ?? []).map((n) => (freshIds.has(n.id) ? { ...n, isNew: true } : n))
      );

      // Show a toast for each new notification
      for (const notification of fresh) {
        toast({
          title: notification.title,
          description: notification.message,
          duration: 5000,
        });
      }

      // Remove the isNew flag after animation completes
      setTimeout(() => {
        queryClient.setQueryData<NotificationWithFlag[]>(queryKey, (old) =>
          (old ?? []).map((n) => (freshIds.has(n.id) ? { ...n, isNew: false } : n))
        );
      }, 1000);
    });

    return off;
  }, [userId, queryClient]);

  return useQuery<Notification[]>({
    queryKey: ['notifications', userId],
    queryFn: async () => {
      if (!userId) return [];
      const data = await api.get<Notification[]>('/notifications', { query: { limit: NOTIFICATIONS_PAGE_LIMIT } });
      return data || [];
    },
    enabled: !!userId,
    staleTime: 10000, // ✅ Cache pendant 10 secondes
  });
}

/**
 * Nombre total de notifications non lues : `GET /notifications/unread-count` (document 15 §87).
 * Les compteurs étaient calculés sur les 50 dernières notifications seulement : une notification non lue plus
 * ancienne n'était ni comptée ni proposée à « Tout marquer comme lu ». Clé sous ['notifications', userId] :
 * le temps réel et les mutations existantes la rechargent avec la liste.
 */
export function useUnreadNotificationsCount(userId?: string) {
  return useQuery({
    queryKey: ['notifications', userId, 'unread-count'],
    queryFn: async () => (await api.get<{ unread: number }>('/notifications/unread-count')).unread,
    enabled: !!userId,
    staleTime: 10000,
  });
}

/** Notifications non lues, y compris au-delà des 50 dernières (`GET /notifications?unreadOnly=true`), pour le filtre « Non lues ». */
export function useUnreadNotifications(userId: string | undefined, enabled: boolean) {
  return useQuery<Notification[]>({
    queryKey: ['notifications', userId, 'unread-list'],
    queryFn: async () => (await api.get<Notification[]>('/notifications', { query: { limit: NOTIFICATIONS_PAGE_LIMIT, unreadOnly: true } })) || [],
    enabled: !!userId && enabled,
    staleTime: 10000,
  });
}

/**
 * Notifications plus anciennes que la première page (document 15 §88) : pages de 50 par décalage
 * (`GET /notifications?offset=`), chargées seulement sur demande. `unreadOnly` suit le filtre « Non lues ».
 */
export function useOlderNotifications(userId: string | undefined, unreadOnly: boolean, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['notifications', userId, 'older', unreadOnly ? 'unread' : 'all'],
    queryFn: ({ pageParam }) =>
      api.get<Notification[]>('/notifications', {
        query: { limit: NOTIFICATIONS_PAGE_LIMIT, offset: pageParam, ...(unreadOnly ? { unreadOnly: true } : {}) },
      }),
    initialPageParam: NOTIFICATIONS_PAGE_LIMIT,
    getNextPageParam: (last, pages) => (last.length < NOTIFICATIONS_PAGE_LIMIT ? undefined : NOTIFICATIONS_PAGE_LIMIT * (pages.length + 1)),
    enabled: !!userId && enabled,
  });
}

export function useMarkNotificationAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      notificationId,
    }: {
      notificationId: string;
      userId?: string;
    }) => {
      await api.post<Notification>(`/notifications/${notificationId}/read`);
    },
    onSuccess: (_data, variables) => {
      if (variables?.userId) {
        queryClient.invalidateQueries({ queryKey: ['notifications', variables.userId] });
      } else {
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
      }
    },
  });
}

export function useMarkAllNotificationsAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (_userId: string) => {
      await api.post<{ updated: number }>('/notifications/read-all');
    },
    onSuccess: (_data, userId) => {
      queryClient.invalidateQueries({ queryKey: ['notifications', userId] });
      toast({
        title: 'Notifications marquées comme lues',
        description: 'Toutes vos notifications ont été marquées comme lues.',
      });
    },
    onError: () => {
      toast({
        title: 'Erreur',
        description: 'Impossible de marquer les notifications comme lues.',
        variant: 'destructive',
      });
    },
  });
}

export function useDeleteNotification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      notificationId,
      userId,
    }: {
      notificationId: string;
      userId: string;
    }) => {
      await api.delete<{ deleted: boolean }>(`/notifications/${notificationId}`);
      return userId;
    },
    onSuccess: (userId) => {
      queryClient.invalidateQueries({ queryKey: ['notifications', userId] });
      toast({
        title: 'Notification supprimée',
        description: 'La notification a été supprimée.',
      });
    },
    onError: () => {
      toast({
        title: 'Erreur',
        description: 'Impossible de supprimer la notification.',
        variant: 'destructive',
      });
    },
  });
}

export function useNotificationPreferences(userId?: string) {
  return useQuery<NotificationPreferences | null>({
    queryKey: ['notification-preferences', userId],
    queryFn: async () => {
      if (!userId) return null;
      // L'API renvoie les valeurs par défaut de la table si aucune ligne n'existe encore.
      return api.get<NotificationPreferences>('/notifications/preferences');
    },
    enabled: !!userId,
  });
}

export interface NotificationPreferencesUpdate {
  emailEnabled?: boolean;
  smsEnabled?: boolean;
  whatsappEnabled?: boolean;
  pushEnabled?: boolean;
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ data }: { userId?: string; data: NotificationPreferencesUpdate }) => {
      return api.put<NotificationPreferences>('/notifications/preferences', data);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['notification-preferences', variables.userId] });
    },
  });
}

/**
 * Types des alertes KYC reçues par les administrateurs (document 15 §89) : `kyc` est créé par l'API
 * (nouvelle demande, documents mis à jour) ; `kyc_pending` reste reconnu pour les notifications importées.
 */
export const ADMIN_KYC_NOTIFICATION_TYPES = ['kyc', 'kyc_pending'] as const;
/** Plafond de lecture des non lues d'un type : au-delà, le badge affiche « 99+ ». */
export const UNREAD_BY_TYPE_LIMIT = 200;

/**
 * Notifications non lues de certains types, lues par l'API (`types=`) et non parmi les 50 dernières.
 * Clé sous `['notifications', userId]` : le temps réel et les mutations de lecture la rechargent.
 */
export function useUnreadNotificationsOfTypes(userId: string | undefined, types: readonly string[], enabled = true) {
  const typeList = types.join(',');
  return useQuery<Notification[]>({
    queryKey: ['notifications', userId, 'unread-types', typeList],
    queryFn: () => api.get<Notification[]>('/notifications', { query: { limit: UNREAD_BY_TYPE_LIMIT, unreadOnly: true, types: typeList } }),
    enabled: !!userId && enabled,
  });
}
