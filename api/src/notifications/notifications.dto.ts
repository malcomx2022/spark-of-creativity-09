import { z } from 'zod';
import { queryBoolean } from '../common/utils/query-boolean';
import { isTrustedPushEndpoint } from './push-endpoint';

export const listNotificationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  // Document 15 §88 : lecture des notifications plus anciennes que la première page.
  offset: z.coerce.number().int().min(0).max(100000).default(0),
  // Document 15 §87 : `z.coerce.boolean()` lisait « false » comme vrai (chaîne non vide) ; valeur explicite exigée.
  unreadOnly: queryBoolean().optional(),
  // Document 15 §89 : filtre par type (au plus 10, séparés par des virgules), ex. alertes KYC de l'espace administrateur.
  types: z.string().regex(/^[a-z_]{1,40}(,[a-z_]{1,40}){0,9}$/).transform((v) => v.split(',')).optional(),
});
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

export const preferencesSchema = z.object({
  emailEnabled: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  whatsappEnabled: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
});
export type PreferencesDto = z.infer<typeof preferencesSchema>;

/** Abonnement Web Push tel que renvoyé par PushSubscription.toJSON() (src/lib/push-notifications.ts). */
export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2048).refine(isTrustedPushEndpoint, 'Service push non autorisé'),
  keys: z.object({ p256dh: z.string().min(10), auth: z.string().min(5) }),
  userAgent: z.string().max(512).optional(),
});
export type PushSubscriptionDto = z.infer<typeof pushSubscriptionSchema>;

export const unsubscribeSchema = z.object({ endpoint: z.string().url().max(2048) });
