/**
 * Règles de créneau des rendez-vous (document 15 §103) sur PostgreSQL réel : plages du praticien,
 * durée comprise, chevauchement refusé (y compris en concurrence réelle), exceptions, créneaux libres
 * servis par l'API, acceptation et recherche alignées sur les mêmes règles.
 */
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'kysely';
import { createApp } from '../src/app.factory';
import { DatabaseService } from '../src/database/database.service';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'test-secret-test-secret-test-secret-123456';
process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
process.env.OTP_PROVIDER = 'fake';
process.env.EMAIL_PROVIDER = 'console';
process.env.SMS_PROVIDER = 'console';
process.env.STORAGE_PROVIDER = 'fake';
process.env.FEDAPAY_PROVIDER = 'fake';
process.env.FEDAPAY_WEBHOOK_SECRET = 'test-webhook-secret';
process.env.JOBS_ENABLED = 'false';
process.env.DATABASE_URL = process.env.DATABASE_URL ?? 'postgresql://domicares_app:devpass@localhost:5433/domicares_dev';

const tag = Date.now().toString(36);
const suffix = String(Date.now()).slice(-6);
const password = 'Motdepasse#2026';
const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n%fake\n').toString('base64');
const futureDate = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const dow = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

describe('Créneaux de rendez-vous (e2e, document 15 §103)', () => {
  let app: NestFastifyApplication;
  let db: DatabaseService;
  const tokens: Record<string, string> = {};
  const userIds: Record<string, string> = {};
  let practitionerId = '';
  /** Jour ouvert 08:00–12:00 ; jour de congé ; jour sans plage ouvert par exception. */
  const openDay = futureDate(30);
  const dayOff = futureDate(37);
  const extraDay = futureDate(31);

  const auth = (k: string) => ({ authorization: `Bearer ${tokens[k]}` });
  async function signup(key: string, extra: Record<string, unknown> = {}) {
    const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: `slot-${key}-${tag}@domicares.test`, password, fullName: `Slot ${key}`, ...extra } });
    expect(res.statusCode).toBe(201);
    tokens[key] = res.json().session.accessToken;
    userIds[key] = res.json().user.id;
  }
  const book = (key: string, date: string, time: string, duration?: number, specialty = 'Généraliste') =>
    app.inject({ method: 'POST', url: '/api/appointments', headers: auth(key), payload: { practitionerId, specialty, date, time, ...(duration ? { duration } : {}), reason: 'Contrôle créneau', address: 'Rue 12, Cotonou' } });
  const slots = (date: string, duration?: number) =>
    app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/slots`, headers: auth('patientA'), query: { date, ...(duration ? { duration: String(duration) } : {}) } });

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    db = app.get(DatabaseService);
    await signup('patientA', { phone: `+229019${suffix}6` });
    await signup('patientB', { phone: `+229019${suffix}7` });
    await signup('practitioner', { userType: 'practitioner', practitionerType: 'medecin' });
    await signup('admin');
    await db.db.insertInto('user_roles').values({ user_id: userIds['admin'], role: 'compliance' }).execute();
    const phone = `+229019${suffix}8`;
    const reg = await app.inject({
      method: 'POST', url: '/api/practitioners/register', headers: auth('practitioner'),
      payload: { profile: { fullName: 'Doc Créneau', phone }, practitioner: { name: 'Doc Créneau', phone, specialty: `Créneau ${tag}`, practitionerType: 'medecin', latitude: 6.37, longitude: 2.39 }, documents: { idDocument: pdf, licenseDocument: pdf } },
    });
    expect(reg.statusCode).toBe(201);
    practitionerId = reg.json().practitioner.id;
    expect((await app.inject({ method: 'POST', url: `/api/admin/kyc/${practitionerId}/decision`, headers: auth('admin'), payload: { status: 'approved' } })).statusCode).toBe(200);
    await app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner'), payload: { available: true, isOnline: true } });
    for (const date of [openDay, dayOff]) {
      const res = await app.inject({ method: 'POST', url: '/api/practitioners/me/availability', headers: auth('practitioner'), payload: { dayOfWeek: dow(date), startTime: '08:00', endTime: '12:00' } });
      expect([201, 409]).toContain(res.statusCode); // openDay et dayOff tombent le même jour de semaine (7 jours d'écart)
    }
    expect((await app.inject({ method: 'POST', url: '/api/practitioners/me/exceptions', headers: auth('practitioner'), payload: { date: dayOff, reason: 'Congé', isAvailable: false } })).statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: '/api/practitioners/me/exceptions', headers: auth('practitioner'), payload: { date: extraDay, isAvailable: true } })).statusCode).toBe(201);
  });

  afterAll(async () => {
    if (!db) return;
    await db.runAs({ role: 'service_role' }, async (trx) => {
      const ids = Object.values(userIds);
      await sql`delete from public.payment_events where payment_id in (select id from public.payments where patient_id = any(${ids}::uuid[]))`.execute(trx);
      await sql`delete from public.payment_attempts where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.payments where patient_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.appointments where practitioner_id::text = ${practitionerId} or patient_id = any(${ids.map(String)}::text[])`.execute(trx);
      await sql`delete from public.ledger_accounts where owner_id = any(${ids}::uuid[]) or owner_id in (select id from public.practitioners where user_id = any(${ids}::uuid[]))`.execute(trx);
      await sql`delete from public.practitioner_balances where practitioner_id = ${practitionerId}::uuid`.execute(trx);
      await sql`delete from public.files where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.practitioners where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.admin_audit_logs where admin_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.users where id = any(${ids}::uuid[])`.execute(trx);
    });
    await app.close();
  });

  it('créneaux libres servis par l’API : plage, durée comprise, authentification exigée', async () => {
    expect((await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/slots`, query: { date: openDay } })).statusCode).toBe(401);
    expect((await slots(openDay)).json()).toEqual({ date: openDay, duration: 60, slots: ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00'], reason: null });
    expect((await slots(openDay, 90)).json().slots).toEqual(['08:00', '08:30', '09:00', '09:30', '10:00', '10:30']);
    expect((await slots(dayOff)).json()).toMatchObject({ slots: [], reason: 'day_off' });
    expect((await slots(futureDate(32))).json().reason).toBe(dow(futureDate(32)) === dow(openDay) ? null : 'no_availability');
    expect((await slots('2020-01-06')).json()).toMatchObject({ slots: [], reason: 'past_day' });
    // Exception « disponible » un jour sans plage : journée type 08:00–18:00.
    const extra = (await slots(extraDay)).json();
    expect(extra.slots[0]).toBe('08:00');
    expect(extra.slots.at(-1)).toBe('17:00');
  });

  it('réservation hors plage, débordant de la plage ou un jour de congé : 409 SLOT_UNAVAILABLE', async () => {
    for (const [date, time, duration] of [[openDay, '13:00', undefined], [openDay, '11:30', 60], [openDay, '07:30', 60], [dayOff, '09:00', undefined]] as const) {
      const res = await book('patientA', date, time, duration);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ error: 'SLOT_UNAVAILABLE' });
    }
    // Exception « disponible » : réservable sans plage hebdomadaire.
    expect((await book('patientA', extraDay, '15:00')).statusCode).toBe(201);
  });

  it('deux demandes simultanées sur le même créneau : une seule est enregistrée, l’autre reçoit 409 SLOT_TAKEN', async () => {
    const results = await Promise.all([book('patientA', openDay, '09:00'), book('patientB', openDay, '09:30')]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.statusCode === 409)!.json()).toMatchObject({ error: 'SLOT_TAKEN' });
    const count = await db.runAs({ role: 'service_role' }, (trx) =>
      trx.selectFrom('appointments').select(sql<number>`count(*)::int`.as('n')).where('practitioner_id', '=', practitionerId).where(sql<string>`date::text`, '=', openDay).executeTakeFirstOrThrow());
    expect(count.n).toBe(1);
  });

  it('un créneau pris disparaît des créneaux libres et de la recherche ; l’annulation le libère', async () => {
    const taken = await db.runAs({ role: 'service_role' }, (trx) =>
      trx.selectFrom('appointments').select(['id', 'time']).where('practitioner_id', '=', practitionerId).where(sql<string>`date::text`, '=', openDay).executeTakeFirstOrThrow());
    const start = taken.time.slice(0, 5);
    const free = (await slots(openDay)).json().slots as string[];
    expect(free).not.toContain(start);
    expect(free).toContain('11:00');
    // Bord à bord accepté : fin à l'heure de début du rendez-vous existant.
    const before = start === '09:00' ? '08:00' : '08:30';
    expect(free).toContain(before);

    const search = await app.inject({ method: 'GET', url: '/api/practitioners/available', headers: auth('patientA'), query: { type: 'medecin', latitude: '6.37', longitude: '2.39', date: openDay, time: start, radiusKm: '5', limit: '50' } });
    expect(search.statusCode).toBe(200);
    const mine = (search.json().practitioners as { id: string; isAvailableAt: boolean }[]).find((p) => p.id === practitionerId);
    expect(mine?.isAvailableAt).toBe(false);
    const later = await app.inject({ method: 'GET', url: '/api/practitioners/available', headers: auth('patientA'), query: { type: 'medecin', latitude: '6.37', longitude: '2.39', date: openDay, time: '11:00', radiusKm: '5', limit: '50' } });
    expect((later.json().practitioners as { id: string; isAvailableAt: boolean }[]).find((p) => p.id === practitionerId)?.isAvailableAt).toBe(true);

    const owner = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('appointments').select('patient_id').where('id', '=', taken.id).executeTakeFirstOrThrow());
    const ownerKey = owner.patient_id === userIds['patientA'] ? 'patientA' : 'patientB';
    expect((await app.inject({ method: 'POST', url: `/api/appointments/${taken.id}/cancel`, headers: auth(ownerKey), payload: { reason: 'Empêchement' } })).statusCode).toBe(200);
    expect((await slots(openDay)).json().slots).toContain(start);
  });

  it('acceptation refusée si le praticien a déjà un rendez-vous sur ce créneau (409 SLOT_TAKEN)', async () => {
    const created = await book('patientA', openDay, '10:30');
    expect(created.statusCode).toBe(201);
    // Rendez-vous confirmé antérieur aux règles (donnée héritée) sur la même heure.
    await db.runAs({ role: 'service_role' }, (trx) => sql`insert into public.appointments (patient_id, patient_name, practitioner_id, practitioner_name, specialty, date, time, duration, address, reason, status)
      values (${userIds['patientB']}, 'Slot patientB', ${practitionerId}::uuid, 'Doc Créneau', 'Généraliste', ${openDay}::date, '10:45', 30, 'Rue 12', 'Donnée héritée', 'confirmed')`.execute(trx));
    const accept = await app.inject({ method: 'POST', url: `/api/appointments/${created.json().id}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } });
    expect(accept.statusCode).toBe(409);
    expect(accept.json()).toMatchObject({ error: 'SLOT_TAKEN' });
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${created.json().id}`, headers: auth('patientA') })).json().status).toBe('awaiting_practitioner');
  });

  it('refus : la demande est réattribuée à un praticien libre sur ce créneau (date relue en AAAA-MM-JJ), jamais à un praticien occupé', async () => {
    await signup('practitioner2', { userType: 'practitioner', practitionerType: 'medecin' });
    const phone = `+229019${suffix}9`;
    const reg = await app.inject({
      method: 'POST', url: '/api/practitioners/register', headers: auth('practitioner2'),
      payload: { profile: { fullName: 'Doc Relais', phone }, practitioner: { name: 'Doc Relais', phone, specialty: `Créneau ${tag}`, practitionerType: 'medecin', latitude: 6.371, longitude: 2.391 }, documents: { idDocument: pdf, licenseDocument: pdf } },
    });
    const secondId = reg.json().practitioner.id as string;
    expect((await app.inject({ method: 'POST', url: `/api/admin/kyc/${secondId}/decision`, headers: auth('admin'), payload: { status: 'approved' } })).statusCode).toBe(200);
    await app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner2'), payload: { available: true } });
    expect((await app.inject({ method: 'POST', url: '/api/practitioners/me/availability', headers: auth('practitioner2'), payload: { dayOfWeek: dow(openDay), startTime: '08:00', endTime: '12:00' } })).statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: '/api/addresses', headers: auth('patientB'), payload: { label: 'Domicile', address: 'Rue 12, Cotonou', city: 'Cotonou', isDefault: true, latitude: 6.37, longitude: 2.39 } })).statusCode).toBe(201);

    // La réattribution cherche un praticien de la spécialité demandée : celle partagée par les deux praticiens de test.
    const first = await book('patientB', openDay, '08:00', undefined, `Créneau ${tag}`);
    expect(first.statusCode).toBe(201);
    const rejected = await app.inject({ method: 'POST', url: `/api/appointments/${first.json().id}/respond`, headers: auth('practitioner'), payload: { action: 'reject', reason: 'Indisponible' } });
    expect(rejected.statusCode).toBe(200);
    expect(rejected.json()).toMatchObject({ status: 'awaiting_practitioner', reassignedTo: { id: secondId } });

    // Le remplaçant est désormais occupé à 09:00 : un nouveau refus à 09:00 ne lui est pas réattribué.
    expect((await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patientA'), payload: { practitionerId: secondId, specialty: 'Généraliste', date: openDay, time: '09:00', reason: 'Occupe le relais', address: 'Rue 12, Cotonou' } })).statusCode).toBe(201);
    const second = await book('patientB', openDay, '09:00', undefined, `Créneau ${tag}`);
    expect(second.statusCode).toBe(201);
    const refused = await app.inject({ method: 'POST', url: `/api/appointments/${second.json().id}/respond`, headers: auth('practitioner'), payload: { action: 'reject' } });
    expect(refused.json()).toMatchObject({ status: 'rejected', reassignedTo: null });
  });
});
