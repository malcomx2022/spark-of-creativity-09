import { listNotificationsQuerySchema } from './notifications.dto';

// Document 15 §87 : le paramètre de requête `unreadOnly` est une chaîne ; « false » ne doit pas filtrer les non lues.
describe('listNotificationsQuerySchema', () => {
  it('lit unreadOnly=true et unreadOnly=false littéralement', () => {
    expect(listNotificationsQuerySchema.parse({ unreadOnly: 'true' }).unreadOnly).toBe(true);
    expect(listNotificationsQuerySchema.parse({ unreadOnly: 'false' }).unreadOnly).toBe(false);
    expect(listNotificationsQuerySchema.parse({}).unreadOnly).toBeUndefined();
    expect(listNotificationsQuerySchema.parse({}).limit).toBe(50);
    expect(listNotificationsQuerySchema.parse({}).offset).toBe(0);
    expect(listNotificationsQuerySchema.parse({ offset: '50' }).offset).toBe(50);
    expect(listNotificationsQuerySchema.safeParse({ offset: '-1' }).success).toBe(false);
  });

  it('refuse une valeur ambiguë', () => {
    expect(listNotificationsQuerySchema.safeParse({ unreadOnly: 'oui' }).success).toBe(false);
  });

  // Document 15 §89 : filtre par type pour les alertes KYC de l'espace administrateur.
  it('lit une liste de types et refuse un type mal formé', () => {
    expect(listNotificationsQuerySchema.parse({ types: 'kyc,kyc_pending' }).types).toEqual(['kyc', 'kyc_pending']);
    expect(listNotificationsQuerySchema.parse({}).types).toBeUndefined();
    expect(listNotificationsQuerySchema.safeParse({ types: 'KYC' }).success).toBe(false);
    expect(listNotificationsQuerySchema.safeParse({ types: 'kyc,' }).success).toBe(false);
    expect(listNotificationsQuerySchema.safeParse({ types: Array(11).fill('a').join(',') }).success).toBe(false);
  });
});
