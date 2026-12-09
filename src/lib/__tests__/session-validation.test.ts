import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_SESSION_PRICE, MIN_SESSION_PRICE, sanitizeSessionFormData, sessionFormSchema } from '@/lib/session-validation';

// Le formulaire coach ne doit pas accepter un prix que l'API ou PostgreSQL refuserait ensuite.
const root = join(__dirname, '..', '..', '..');
const apiDto = readFileSync(join(root, 'api/src/group-sessions/group-sessions.dto.ts'), 'utf8');
const schemaSql = readFileSync(join(root, 'db/native/schema.native.sql'), 'utf8');
const apiBound = (name: string) => Number(apiDto.match(new RegExp(`${name} = ([\\d_]+);`))?.[1].replace(/_/g, ''));

const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const session = (price: number) => ({
  session_name: 'Yoga matinal', session_type: 'groupe' as const, max_participants: 10, min_participants: 3,
  scheduled_date: tomorrow, start_time: '08:00', end_time: '09:00', price_per_person: price,
  location: 'Cotonou, Haie Vive', description: '',
});

describe('prix d’une séance de groupe', () => {
  it('reprend les bornes de l’API et de la contrainte SQL', () => {
    expect(MIN_SESSION_PRICE).toBe(apiBound('MIN_SESSION_PRICE'));
    expect(MAX_SESSION_PRICE).toBe(apiBound('MAX_SESSION_PRICE'));
    expect(schemaSql).toContain(`CHECK ((price_per_person >= ${MIN_SESSION_PRICE}))`);
  });

  it('refuse un prix sous le plancher et accepte le plancher', () => {
    const refused = sessionFormSchema.safeParse(session(MIN_SESSION_PRICE - 1));
    expect(refused.success).toBe(false);
    expect(refused.error?.issues[0].path).toEqual(['price_per_person']);
    expect(sessionFormSchema.safeParse(session(MIN_SESSION_PRICE)).success).toBe(true);
  });

  it('ramène un prix trop bas ou absent au plancher lors du nettoyage', () => {
    expect(sanitizeSessionFormData({ price_per_person: 5000 }).price_per_person).toBe(MIN_SESSION_PRICE);
    expect(sanitizeSessionFormData({}).price_per_person).toBe(MIN_SESSION_PRICE);
  });
});
