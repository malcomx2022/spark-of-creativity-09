import { listNotificationsQuerySchema } from './notifications.dto';

// Document 15 §87 : le paramètre de requête `unreadOnly` est une chaîne ; « false » ne doit pas filtrer les non lues.
describe('listNotificationsQuerySchema', () => {
  it('lit unreadOnly=true et unreadOnly=false littéralement', () => {
    expect(listNotificationsQuerySchema.parse({ unreadOnly: 'true' }).unreadOnly).toBe(true);
    expect(listNotificationsQuerySchema.parse({ unreadOnly: 'false' }).unreadOnly).toBe(false);
    expect(listNotificationsQuerySchema.parse({}).unreadOnly).toBeUndefined();
    expect(listNotificationsQuerySchema.parse({}).limit).toBe(50);
  });

  it('refuse une valeur ambiguë', () => {
    expect(listNotificationsQuerySchema.safeParse({ unreadOnly: 'oui' }).success).toBe(false);
  });
});
