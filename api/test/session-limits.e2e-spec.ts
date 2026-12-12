/**
 * Durées de session par rôle et confirmation du mot de passe avant les opérations financières
 * (document 15 §102, db/native/150_session_limits.sql). Base PostgreSQL native réelle.
 */
import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'kysely';
import { createApp } from '../src/app.factory';
import { DatabaseService } from '../src/database/database.service';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'test-secret-test-secret-test-secret-123456';
process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
process.env.OTP_PROVIDER = 'fake';
process.env.EMAIL_PROVIDER = 'console';
process.env.DATABASE_URL = process.env.DATABASE_URL ?? 'postgresql://domicares_app:devpass@localhost:5433/domicares_dev';

const tag = Date.now().toString(36);
const password = 'Motdepasse#2026';
const emails = { patient: `session-patient-${tag}@domicares.test`, admin: `session-admin-${tag}@domicares.test` };
const DAY = 86_400_000;

describe('Durées de session par rôle et confirmation financière (e2e)', () => {
  let app: NestFastifyApplication;
  let db: DatabaseService;
  const ids: Record<string, string> = {};
  const access: Record<string, string> = {};

  const svc = <T>(fn: Parameters<DatabaseService['runAs']>[1]) => db.runAs({ role: 'service_role' }, fn) as Promise<T>;
  const tokenRow = (refreshToken: string) =>
    svc<{ expires_at: Date; family_started_at: Date; family_id: string }>((trx) =>
      sql`select expires_at, family_started_at, family_id from public.refresh_tokens where token_hash = encode(sha256(${refreshToken}::bytea), 'hex')`.execute(trx).then((r) => r.rows[0]),
    );
  const ageFamily = (familyId: string, ms: number) =>
    svc((trx) => sql`update public.refresh_tokens set family_started_at = now() - ${ms / 1000} * interval '1 second' where family_id = ${familyId}`.execute(trx));
  const login = async (key: keyof typeof emails) => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: emails[key], password } });
    expect(res.statusCode).toBe(200);
    access[key] = res.json().accessToken;
    return res.json().refreshToken as string;
  };
  const refresh = (refreshToken: string) => app.inject({ method: 'POST', url: '/api/auth/refresh', payload: { refreshToken } });
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    db = app.get(DatabaseService);
    for (const key of Object.keys(emails) as (keyof typeof emails)[]) {
      const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: emails[key], password, fullName: `Session ${key}` } });
      expect(res.statusCode).toBe(201);
      ids[key] = res.json().user.id;
    }
    await db.db.insertInto('user_roles').values({ user_id: ids.admin, role: 'finance' }).execute();
  });

  afterAll(async () => {
    if (!db) return;
    await svc((trx) => sql`delete from public.users where email in (${emails.patient}, ${emails.admin})`.execute(trx));
    await app.close();
  });

  it('patient : refresh glissant de 30 jours, session bornée à 90 jours depuis la connexion', async () => {
    const first = await login('patient');
    const row = await tokenRow(first);
    expect(Math.abs(row.family_started_at.getTime() - Date.now())).toBeLessThan(60_000);
    expect(row.expires_at.getTime() - row.family_started_at.getTime()).toBeGreaterThan(30 * DAY - 60_000);

    // 89 jours après la connexion : la rotation est permise, mais ne dépasse pas le 90e jour.
    await ageFamily(row.family_id, 89 * DAY);
    const rotated = await refresh(first);
    expect(rotated.statusCode).toBe(200);
    const next = await tokenRow(rotated.json().refreshToken);
    expect(next.family_id).toBe(row.family_id);
    expect(next.expires_at.getTime() - next.family_started_at.getTime()).toBeLessThanOrEqual(90 * DAY + 1000);
    expect(next.expires_at.getTime() - Date.now()).toBeLessThan(DAY + 60_000);

    // Au-delà de 90 jours : reconnexion exigée.
    await ageFamily(row.family_id, 90 * DAY + 60_000);
    const expired = await refresh(rotated.json().refreshToken);
    expect(expired.statusCode).toBe(401);
  });

  it('administrateur : refresh glissant de 30 min, session bornée à 12 h', async () => {
    const first = await login('admin');
    const row = await tokenRow(first);
    const ttl = row.expires_at.getTime() - row.family_started_at.getTime();
    expect(ttl).toBeGreaterThan(29 * 60_000);
    expect(ttl).toBeLessThanOrEqual(30 * 60_000 + 1000);

    await ageFamily(row.family_id, 11 * 3600_000 + 50 * 60_000);
    const rotated = await refresh(first);
    expect(rotated.statusCode).toBe(200);
    const next = await tokenRow(rotated.json().refreshToken);
    expect(next.expires_at.getTime() - Date.now()).toBeLessThanOrEqual(10 * 60_000 + 1000);

    await ageFamily(row.family_id, 12 * 3600_000 + 60_000);
    expect((await refresh(rotated.json().refreshToken)).statusCode).toBe(401);
  });

  it('remboursement et versement : mot de passe reconfirmé exigé (403 STEP_UP_REQUIRED), puis accepté', async () => {
    await login('admin');
    await login('patient');
    const refund = { paymentId: randomUUID(), reason: 'Contrôle confirmation', channel: 'manual', providerReference: `STEP-${tag}` };
    const routes = [
      { url: '/api/admin/finance/refunds', payload: refund },
      { url: `/api/admin/finance/refunds/${randomUUID()}/confirm`, payload: {} },
      { url: '/api/admin/finance/payouts', payload: { practitionerId: randomUUID(), description: 'Contrôle' } },
      { url: `/api/admin/finance/payout-batches/${randomUUID()}/process`, payload: undefined },
    ];
    for (const route of routes) {
      const res = await app.inject({ method: 'POST', url: route.url, headers: bearer(access.admin), ...(route.payload ? { payload: route.payload } : {}) });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ error: 'STEP_UP_REQUIRED' });
    }
    // Créer un lot ne fait pas sortir d'argent : pas de confirmation demandée.
    const batch = await app.inject({ method: 'POST', url: '/api/admin/finance/payout-batches', headers: bearer(access.admin), payload: {} });
    expect(batch.json()?.error).not.toBe('STEP_UP_REQUIRED');

    // Mauvais mot de passe : 401 et compteur d'échecs de connexion incrémenté.
    const wrong = await app.inject({ method: 'POST', url: '/api/auth/reauth', headers: bearer(access.admin), payload: { password: 'pas-le-bon' } });
    expect(wrong.statusCode).toBe(401);
    const counted = await svc<{ failed_login_attempts: number }>((trx) => trx.selectFrom('users').select('failed_login_attempts').where('id', '=', ids.admin).executeTakeFirstOrThrow());
    expect(counted.failed_login_attempts).toBe(1);

    const ok = await app.inject({ method: 'POST', url: '/api/auth/reauth', headers: bearer(access.admin), payload: { password } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().expiresIn).toBe(300);
    const stepUp = ok.json().stepUpToken as string;
    const reset = await svc<{ failed_login_attempts: number }>((trx) => trx.selectFrom('users').select('failed_login_attempts').where('id', '=', ids.admin).executeTakeFirstOrThrow());
    expect(reset.failed_login_attempts).toBe(0);

    // Avec la confirmation, la garde laisse passer : la réponse vient du service (paiement inconnu).
    for (const route of routes) {
      const res = await app.inject({ method: 'POST', url: route.url, headers: { ...bearer(access.admin), 'x-step-up-token': stepUp }, ...(route.payload ? { payload: route.payload } : {}) });
      expect(res.statusCode).not.toBe(403);
      expect(res.statusCode).toBeGreaterThanOrEqual(400);
    }

    // La confirmation n'est jamais un jeton d'accès, ni valable pour un autre compte.
    expect((await app.inject({ method: 'GET', url: '/api/auth/me', headers: bearer(stepUp) })).statusCode).toBe(401);
    const patientStepUp = await app.inject({ method: 'POST', url: '/api/auth/reauth', headers: bearer(access.patient), payload: { password } });
    expect(patientStepUp.statusCode).toBe(200);
    const foreign = await app.inject({ method: 'POST', url: '/api/admin/finance/refunds', headers: { ...bearer(access.admin), 'x-step-up-token': patientStepUp.json().stepUpToken }, payload: refund });
    expect(foreign.statusCode).toBe(403);
    expect(foreign.json()).toMatchObject({ error: 'STEP_UP_REQUIRED' });
  });
});
