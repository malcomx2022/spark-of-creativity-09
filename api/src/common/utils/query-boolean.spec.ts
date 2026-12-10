import { adminDisputesQuerySchema } from '../../disputes/disputes.dto';
import { listNotificationsQuerySchema } from '../../notifications/notifications.dto';
import { listPractitionersQuerySchema } from '../../practitioners/practitioners.dto';

// Document 15 §90 : `z.coerce.boolean()` lisait « false » comme vrai ; `?onlineOnly=false` et `?overdue=false` filtraient.
describe('booléens de requête', () => {
  it.each([
    ['onlineOnly', listPractitionersQuerySchema],
    ['overdue', adminDisputesQuerySchema],
    ['unreadOnly', listNotificationsQuerySchema],
  ] as const)('%s : « true » et « false » lus littéralement, autre valeur refusée', (key, schema) => {
    expect((schema.parse({ [key]: 'true' }) as Record<string, unknown>)[key]).toBe(true);
    expect((schema.parse({ [key]: 'false' }) as Record<string, unknown>)[key]).toBe(false);
    expect((schema.parse({}) as Record<string, unknown>)[key]).toBeUndefined();
    expect(schema.safeParse({ [key]: '1' }).success).toBe(false);
    expect(schema.safeParse({ [key]: 'oui' }).success).toBe(false);
  });
});
