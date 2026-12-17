/**
 * Inscription praticien avec confirmation d'e-mail obligatoire : le dossier est envoyé dès l'inscription
 * avec le jeton remis par POST /auth/register (POST /practitioners/register/pending), sans attendre
 * une première connexion sur le même navigateur.
 */
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'kysely';
import { createApp } from '../src/app.factory';
import { DatabaseService } from '../src/database/database.service';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'test-secret-test-secret-test-secret-123456';
process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
process.env.OTP_PROVIDER = 'fake';
process.env.EMAIL_PROVIDER = 'console';
process.env.SMS_PROVIDER = 'console';
process.env.STORAGE_PROVIDER = 'fake';
process.env.DATABASE_URL = process.env.DATABASE_URL ?? 'postgresql://domicares_app:devpass@localhost:5433/domicares_dev';

const tag = Date.now().toString(36);
const suffix = String(Date.now()).slice(-6);
const emails = { doc: `pend-doc-${tag}@domicares.test`, patient: `pend-pat-${tag}@domicares.test` };
const password = 'Motdepasse#2026';
const docPhone = `+229018${suffix}1`;
const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n%fake\n').toString('base64');

const payload = (phone: string) => ({
  profile: { fullName: 'Doc Pending', phone },
  practitioner: { name: 'Doc Pending', phone, specialty: 'Généraliste', practitionerType: 'medecin' },
  documents: { idDocument: pdf, licenseDocument: pdf },
});

describe('Inscription praticien avant confirmation de l’e-mail (e2e)', () => {
  let app: NestFastifyApplication;
  let db: DatabaseService;
  const registration: Record<string, { id: string; token?: string }> = {};

  async function signup(key: keyof typeof emails, extra: Record<string, unknown> = {}) {
    const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: emails[key], password, fullName: `User ${key}`, ...extra } });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ requiresEmailVerification: true, session: null });
    registration[key] = { id: res.json().user.id, token: res.json().registrationToken };
  }
  const pending = (token: string | undefined, body = payload(docPhone)) =>
    app.inject({ method: 'POST', url: '/api/practitioners/register/pending', headers: token ? { 'x-registration-token': token } : {}, payload: body });

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    db = app.get(DatabaseService);
    await signup('doc', { userType: 'practitioner', practitionerType: 'medecin' });
    await signup('patient');
  });

  afterAll(async () => {
    if (!db) return;
    await db.runAs({ role: 'service_role' }, async (trx) => {
      const ids = Object.values(registration).map((r) => r.id);
      await sql`delete from public.files where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.practitioners where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.users where id = any(${ids}::uuid[])`.execute(trx);
    });
    await app.close();
  });

  it('jeton remis au seul compte praticien', () => {
    expect(registration['doc'].token).toEqual(expect.any(String));
    expect(registration['patient'].token).toBeUndefined();
  });

  it('le jeton ne vaut pas session', async () => {
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { authorization: `Bearer ${registration['doc'].token}` } });
    expect(me.statusCode).toBe(401);
  });

  it('sans jeton ou avec un jeton invalide : 401', async () => {
    expect((await pending(undefined)).statusCode).toBe(401);
    expect((await pending('pas-un-jeton')).statusCode).toBe(401);
  });

  it('crée la fiche praticien avant confirmation, de façon idempotente', async () => {
    const res = await pending(registration['doc'].token);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ success: true, alreadyExists: false, practitioner: { kyc_status: 'pending' } });
    const row = await db.db.selectFrom('practitioners').select(['user_id', 'can_accept_missions']).where('user_id', '=', registration['doc'].id).executeTakeFirst();
    expect(row).toMatchObject({ can_accept_missions: false });
    const again = await pending(registration['doc'].token);
    expect(again.json().alreadyExists).toBe(true);
  });

  it('refusé pour un compte non praticien, même avec un jeton valide pour ce compte', async () => {
    const tokens = app.get((await import('../src/auth/tokens.service')).TokensService);
    const token = await tokens.signPractitionerRegistrationToken(registration['patient'].id);
    const res = await pending(token, payload(`+229018${suffix}2`));
    expect(res.statusCode).toBe(403);
  });
});
