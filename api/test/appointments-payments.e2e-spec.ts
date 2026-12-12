/**
 * Étape 3 — rendez-vous, paiements FedaPay (client factice), webhook signé, jobs.
 */
import { createHmac } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'kysely';
import { createApp } from '../src/app.factory';
import { APP_CONFIG, AppConfig } from '../src/config/config.module';
import { DatabaseService } from '../src/database/database.service';
import { FakeFedaPayClient } from '../src/payments/fedapay.client';
import { PhoneCipher } from '../src/common/utils/phone-cipher';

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
const emails = { patient: `pay-pat-${tag}@domicares.test`, other: `pay-oth-${tag}@domicares.test`, practitioner: `pay-prat-${tag}@domicares.test`, coach: `pay-coach-${tag}@domicares.test`, admin: `pay-adm-${tag}@domicares.test` };
const password = 'Motdepasse#2026';
const patientPhone = `+229019${suffix}3`;
const practitionerPhone = `+229019${suffix}4`;
const coachPhone = `+229019${suffix}5`;
const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n%fake\n').toString('base64');
const futureDate = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const sign = (body: string) => createHmac('sha256', 'test-webhook-secret').update(body).digest('hex');

describe('Appointments & payments (e2e)', () => {
  let app: NestFastifyApplication;
  let db: DatabaseService;
  let fedapay: FakeFedaPayClient;
  const tokens: Record<string, string> = {};
  const userIds: Record<string, string> = {};
  let practitionerId = '';
  let appointmentId = '';
  let paymentId = '';
  let transactionId = '';

  const auth = (k: string) => ({ authorization: `Bearer ${tokens[k]}` });
  /** Confirmation du mot de passe exigée avant remboursement et versement (document 15 §102), mise en cache 4 min. */
  let stepUp = { token: '', at: 0 };
  async function money(k = 'admin') {
    if (!stepUp.token || Date.now() - stepUp.at > 4 * 60_000) {
      const res = await app.inject({ method: 'POST', url: '/api/auth/reauth', headers: auth(k), payload: { password } });
      expect(res.statusCode).toBe(200);
      stepUp = { token: res.json().stepUpToken, at: Date.now() };
    }
    return { ...auth(k), 'x-step-up-token': stepUp.token };
  }
  async function signup(key: string, email: string, extra: Record<string, unknown> = {}) {
    const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email, password, fullName: `User ${key}`, ...extra } });
    expect(res.statusCode).toBe(201);
    tokens[key] = res.json().session.accessToken;
    userIds[key] = res.json().user.id;
  }
  /** Plages 06:00–22:00 tous les jours : les réservations de ces tests tombent dans les disponibilités (document 15 §103). */
  async function openWeek(key: string) {
    for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek++) {
      const res = await app.inject({ method: 'POST', url: '/api/practitioners/me/availability', headers: auth(key), payload: { dayOfWeek, startTime: '06:00', endTime: '22:00' } });
      expect(res.statusCode).toBe(201);
    }
  }
  async function webhook(body: Record<string, unknown>, signature?: string) {
    const raw = JSON.stringify(body);
    return app.inject({ method: 'POST', url: '/api/webhooks/fedapay', headers: { 'content-type': 'application/json', 'x-fedapay-signature': signature ?? sign(raw) }, payload: raw });
  }

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    db = app.get(DatabaseService);
    fedapay = app.get(FakeFedaPayClient);
    await signup('patient', emails.patient, { phone: patientPhone });
    await signup('other', emails.other);
    await signup('practitioner', emails.practitioner, { userType: 'practitioner', practitionerType: 'medecin' });
    await signup('admin', emails.admin);
    await db.db.insertInto('user_roles').values({ user_id: userIds['admin'], role: 'finance' }).execute();
    const reg = await app.inject({
      method: 'POST', url: '/api/practitioners/register', headers: auth('practitioner'),
      payload: { profile: { fullName: 'Doc Pay', phone: practitionerPhone }, practitioner: { name: 'Doc Pay', phone: practitionerPhone, specialty: `Généraliste ${tag}`, practitionerType: 'medecin', latitude: 6.37, longitude: 2.39 }, documents: { idDocument: pdf, licenseDocument: pdf } },
    });
    practitionerId = reg.json().practitioner.id;
    await db.db.insertInto('user_roles').values({ user_id: userIds['admin'], role: 'compliance' }).execute();
    const kyc = await app.inject({ method: 'POST', url: `/api/admin/kyc/${practitionerId}/decision`, headers: auth('admin'), payload: { status: 'approved' } });
    expect(kyc.statusCode).toBe(200);
    await openWeek('practitioner');
  });

  afterAll(async () => {
    if (!db) return;
    await db.runAs({ role: 'service_role' }, async (trx) => {
      const ids = Object.values(userIds);
      await sql`delete from public.ledger_entries where reference_id in (select id::text from public.payments where patient_id = any(${ids}::uuid[]))`.execute(trx);
      // Remboursements (§100) : écritures référencées par le remboursement, pas par le paiement.
      await sql`delete from public.ledger_entries where reference_id in (select r.id::text from public.payment_refunds r join public.payments p on p.id = r.payment_id where p.patient_id = any(${ids}::uuid[]))`.execute(trx);
      await sql`delete from public.payment_refunds where payment_id in (select id from public.payments where patient_id = any(${ids}::uuid[]))`.execute(trx);
      await sql`delete from public.ledger_accounts where owner_id = any(${ids}::uuid[]) or owner_id in (select id from public.practitioners where user_id = any(${ids}::uuid[]))`.execute(trx);
      await sql`delete from public.payment_events where payment_id in (select id from public.payments where patient_id = any(${ids}::uuid[]))`.execute(trx);
      await sql`delete from public.payment_attempts where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.payments where patient_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.appointments where patient_id = any(${ids.map(String)}::text[])`.execute(trx);
      await sql`delete from public.practitioner_balances where practitioner_id in (select id from public.practitioners where user_id = any(${ids}::uuid[]))`.execute(trx);
      await sql`delete from public.file_access_logs where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.files where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.practitioners where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.admin_audit_logs where admin_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.reconciliation_reports where created_by = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.users where id = any(${ids}::uuid[])`.execute(trx);
    });
    await app.close();
  });

  it('le patient demande un rendez-vous → awaiting_practitioner, praticien notifié', async () => {
    const past = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: '2020-01-01', time: '10:00', reason: 'Fièvre' } });
    expect(past.statusCode).toBe(400);
    const res = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(7), time: '10:00', reason: 'Fièvre persistante', address: 'Rue 12, Cotonou' } });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ status: 'awaiting_practitioner', practitioner_name: 'Doc Pay', payment_amount: null });
    appointmentId = res.json().id;
    const notif = await db.db.selectFrom('notifications').select('title').where('user_id', '=', userIds['practitioner']).where('type', '=', 'appointment').executeTakeFirst();
    expect(notif?.title).toBe('Nouvelle demande de rendez-vous');
    const forbidden = await app.inject({ method: 'GET', url: `/api/appointments/${appointmentId}`, headers: auth('other') });
    expect(forbidden.statusCode).toBe(403);
    const mine = await app.inject({ method: 'GET', url: '/api/appointments?status=active', headers: auth('practitioner') });
    expect(mine.json().some((a: { id: string }) => a.id === appointmentId)).toBe(true);
  });

  it('le praticien accepte → pending_payment, paiement FedaPay initié avec les frais de production (5 % + 2 % passerelle)', async () => {
    const notMine = await app.inject({ method: 'POST', url: `/api/appointments/${appointmentId}/respond`, headers: auth('patient'), payload: { action: 'accept' } });
    expect(notMine.statusCode).toBe(403);
    const res = await app.inject({ method: 'POST', url: `/api/appointments/${appointmentId}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'pending_payment', amount: 15000 });
    expect(res.json().paymentUrl).toContain('fedapay.fake');
    paymentId = res.json().paymentId;
    transactionId = res.json().transactionId;
    const again = await app.inject({ method: 'POST', url: `/api/appointments/${appointmentId}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } });
    expect(again.statusCode).toBe(409);

    const payment = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').selectAll().where('id', '=', paymentId).executeTakeFirstOrThrow());
    expect(payment).toMatchObject({ status: 'initiated', payout_status: 'pending', amount: 15000, commission_amount: 750, net_amount: 14250, gateway_fees_amount: 300, payment_method: 'mtn', currency: 'XOF' });
    expect(payment.fedapay_transaction_id).toBe(transactionId);
    // m4 : clé d'idempotence dérivée du rendez-vous et du rang de tentative, plus aléatoire.
    expect(payment.idempotency_key).toBe(`${appointmentId}:1`);
    // m5 : numéro masqué dans payments, chiffré (clé PHONE_ENCRYPTION_KEY) dans payment_attempts.
    expect(payment.payer_phone).toBe(`****${patientPhone.slice(-4)}`);
    const attempt = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payment_attempts').select('phone_number_encrypted').where('payment_id', '=', paymentId).executeTakeFirstOrThrow());
    expect(attempt.phone_number_encrypted).not.toContain(patientPhone.slice(-6));
    expect(new PhoneCipher({ JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET! }).decrypt(attempt.phone_number_encrypted!)).toBe(patientPhone);
    // Transmis à FedaPay comme dans sa documentation : numéro international et mode du moyen choisi.
    expect(fedapay.transactions.get(transactionId)?.input).toMatchObject({ mode: 'mtn_open', customer: { phoneNumber: patientPhone, country: 'bj' } });
    // URL de retour sans chaîne de requête, identifiant du paiement en chemin : FedaPay y ajoute lui-même ?id=&status= (M8).
    const callbackUrl = fedapay.transactions.get(transactionId)?.input.callbackUrl ?? '';
    expect(callbackUrl.endsWith(`/payment/callback/${paymentId}`)).toBe(true);
    expect(callbackUrl).not.toContain('?');
    const appt = await app.inject({ method: 'GET', url: `/api/appointments/${appointmentId}`, headers: auth('patient') });
    expect(appt.json()).toMatchObject({ status: 'pending_payment', payment_amount: 15000 });
    expect(appt.json().payment_expires_at).not.toBeNull();
    // Un second paiement immédiat est refusé tant que le premier est en cours (2 min).
    const dup = await app.inject({ method: 'POST', url: '/api/payments', headers: auth('patient'), payload: { appointmentId, paymentMethod: 'moov', phoneNumber: patientPhone, payerName: 'User patient' } });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error).toBe('PAYMENT_IN_PROGRESS');
  });

  it('le montant d’un rendez-vous est celui fixé par le praticien : un autre montant est refusé', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/payments', headers: auth('patient'), payload: { appointmentId, amount: 100, paymentMethod: 'mtn', phoneNumber: patientPhone, payerName: 'User patient' } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'AMOUNT_MISMATCH', expectedAmount: 15000 });
  });

  it('webhook FedaPay : signature vérifiée, idempotence, paiement → paid, rendez-vous confirmé, ledger et solde', async () => {
    const body = { id: `evt-${tag}-1`, name: 'transaction.approved', entity: { id: transactionId, status: 'approved' } };
    const unsigned = await app.inject({ method: 'POST', url: '/api/webhooks/fedapay', payload: body });
    expect(unsigned.statusCode).toBe(401);
    const bad = await webhook(body, 'deadbeef');
    expect(bad.statusCode).toBe(401);
    const ok = await webhook(body);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ received: true, status: 'paid', changed: true });
    const dup = await webhook(body);
    expect(dup.json()).toMatchObject({ received: true, duplicate: true });
    // Format FedaPay « t=…,s=… » accepté aussi.
    const raw = JSON.stringify({ id: `evt-${tag}-1b`, name: 'transaction.approved', entity: { id: transactionId, status: 'approved' } });
    const ts = String(Math.floor(Date.now() / 1000));
    const stripe = await app.inject({ method: 'POST', url: '/api/webhooks/fedapay', headers: { 'content-type': 'application/json', 'x-fedapay-signature': `t=${ts},s=${createHmac('sha256', 'test-webhook-secret').update(`${ts}.${raw}`).digest('hex')}` }, payload: raw });
    expect(stripe.statusCode).toBe(200);
    expect(stripe.json().changed).toBe(false);
    // Un événement correctement signé mais vieux d'une heure est rejeté (fenêtre de 30 min en sandbox).
    const old = String(Math.floor(Date.now() / 1000) - 3600);
    const rawOld = JSON.stringify({ id: `evt-${tag}-old`, name: 'transaction.approved', entity: { id: transactionId, status: 'approved' } });
    const stale = await app.inject({ method: 'POST', url: '/api/webhooks/fedapay', headers: { 'content-type': 'application/json', 'x-fedapay-signature': `t=${old},s=${createHmac('sha256', 'test-webhook-secret').update(`${old}.${rawOld}`).digest('hex')}` }, payload: rawOld });
    expect(stale.statusCode).toBe(401);

    const payment = await app.inject({ method: 'GET', url: `/api/payments/${paymentId}`, headers: auth('patient') });
    expect(payment.json()).toMatchObject({ status: 'paid', payout_status: 'held' });
    expect(payment.json().hold_until).not.toBeNull();
    expect(payment.json().invoice_number).toMatch(/^INV-\d{6}-\d{6}$/);
    const appt = await app.inject({ method: 'GET', url: `/api/appointments/${appointmentId}`, headers: auth('practitioner') });
    expect(appt.json().status).toBe('confirmed');
    // Partie double équilibrée (M11) : 15 000 encaissés = 14 250 dus au praticien + 750 de commission ; les
    // 300 XOF de frais de passerelle, payés par la plateforme, sont une charge contre la trésorerie, pas un produit.
    const entries = await db.runAs({ role: 'service_role' }, (trx) =>
      trx
        .selectFrom('ledger_entries')
        .innerJoin('ledger_accounts', 'ledger_accounts.id', 'ledger_entries.account_id')
        .select(['ledger_entries.debit', 'ledger_entries.credit', 'ledger_accounts.account_type'])
        .where('ledger_entries.reference_id', '=', paymentId)
        .execute(),
    );
    expect(entries.length).toBe(5);
    const debits = entries.reduce((s, e) => s + e.debit, 0);
    expect(debits).toBe(15000 + 300);
    expect(entries.reduce((s, e) => s + e.credit, 0)).toBe(debits);
    const net = (type: string) => entries.filter((e) => e.account_type === type).reduce((s, e) => s + e.debit - e.credit, 0);
    expect(net('cash')).toBe(15000 - 300);
    expect(net('payable')).toBe(-14250);
    expect(net('revenue_commission')).toBe(-750);
    expect(net('expense_gateway')).toBe(300);
    expect(entries.some((e) => e.account_type === 'obligation' || e.account_type === 'revenue_fees')).toBe(false);
    const balance = await db.db.selectFrom('practitioner_balances').selectAll().where('practitioner_id', '=', practitionerId).executeTakeFirstOrThrow();
    expect(balance.balance_on_hold).toBe(14250);
    const events = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('webhook_events').select(['processing_status']).where('event_id', '=', `evt-${tag}-1`).executeTakeFirstOrThrow());
    expect(events.processing_status).toBe('success');
    const pNotif = await db.db.selectFrom('notifications').select('title').where('user_id', '=', userIds['practitioner']).where('title', 'like', '%paiement reçu%').executeTakeFirst();
    expect(pNotif).toBeDefined();
    const other = await app.inject({ method: 'GET', url: `/api/payments/${paymentId}`, headers: auth('other') });
    expect(other.statusCode).toBe(403);
    const list = await app.inject({ method: 'GET', url: '/api/payments', headers: auth('practitioner') });
    expect(list.json().some((p: { id: string }) => p.id === paymentId)).toBe(true);
  });

  it('cycle de consultation : en_route (GPS) → in_progress → complete → confirmation patient', async () => {
    const enRoute = await app.inject({ method: 'PATCH', url: `/api/appointments/${appointmentId}/practitioner-status`, headers: auth('practitioner'), payload: { status: 'en_route', latitude: 6.36, longitude: 2.38 } });
    expect(enRoute.statusCode).toBe(200);
    expect(enRoute.json()).toMatchObject({ practitioner_status: 'en_route', visit_status: 'en_route' });
    expect(Number(enRoute.json().practitioner_latitude)).toBeCloseTo(6.36);
    // Mises à jour de position pendant le trajet : une seule notification « en route ».
    const moved = await app.inject({ method: 'PATCH', url: `/api/appointments/${appointmentId}/practitioner-status`, headers: auth('practitioner'), payload: { status: 'en_route', latitude: 6.365, longitude: 2.385 } });
    expect(Number(moved.json().practitioner_latitude)).toBeCloseTo(6.365);
    const patientTrip = await app.inject({ method: 'GET', url: `/api/appointments/${appointmentId}`, headers: auth('patient') });
    expect(Number(patientTrip.json().practitioner_longitude)).toBeCloseTo(2.385);
    const enRouteNotifications = await db.db.selectFrom('notifications').select('id').where('user_id', '=', userIds['patient']).where('title', '=', 'Praticien en route').execute();
    expect(enRouteNotifications).toHaveLength(1);
    const started = await app.inject({ method: 'PATCH', url: `/api/appointments/${appointmentId}/practitioner-status`, headers: auth('practitioner'), payload: { status: 'in_progress' } });
    expect(started.json()).toMatchObject({ status: 'in-progress', practitioner_status: 'in_progress', practitioner_latitude: null, practitioner_longitude: null });
    // Position effacée en base au début de la consultation, et pas de retour à « en route ».
    const stored = await db.db.selectFrom('appointments').select(['practitioner_latitude', 'practitioner_last_location_update']).where('id', '=', appointmentId).executeTakeFirstOrThrow();
    expect(stored).toEqual({ practitioner_latitude: null, practitioner_last_location_update: null });
    const backwards = await app.inject({ method: 'PATCH', url: `/api/appointments/${appointmentId}/practitioner-status`, headers: auth('practitioner'), payload: { status: 'en_route', latitude: 6.36, longitude: 2.38 } });
    expect(backwards.statusCode).toBe(409);
    expect(started.json().consultation_started_at).not.toBeNull();
    const tooEarly = await app.inject({ method: 'POST', url: `/api/appointments/${appointmentId}/confirm`, headers: auth('patient') });
    expect(tooEarly.statusCode).toBe(409);
    const done = await app.inject({ method: 'POST', url: `/api/appointments/${appointmentId}/complete`, headers: auth('practitioner'), payload: { notes: 'RAS' } });
    expect(done.json()).toMatchObject({ status: 'awaiting_confirmation' });
    const patientView = await app.inject({ method: 'GET', url: `/api/appointments/${appointmentId}`, headers: auth('patient') });
    expect(patientView.json().internal_notes).toBeNull();
    // Document 15 §54 : une consultation terminée n'est plus annulable par le patient ni par le praticien.
    for (const role of ['patient', 'practitioner']) {
      const cancel = await app.inject({ method: 'POST', url: `/api/appointments/${appointmentId}/cancel`, headers: auth(role), payload: { reason: 'Après coup' } });
      expect(cancel.statusCode).toBe(409);
    }
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${appointmentId}`, headers: auth('patient') })).json().status).toBe('awaiting_confirmation');
    const confirmed = await app.inject({ method: 'POST', url: `/api/appointments/${appointmentId}/confirm`, headers: auth('patient') });
    expect(confirmed.json().status).toBe('completed');
    expect(confirmed.json().patient_confirmed_at).not.toBeNull();
  });

  it('demande sans praticien : affectation du praticien validé le plus proche (type ou spécialité), 400 sans position, 404 sans candidat', async () => {
    await app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner'), payload: { available: true } });
    const none = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { specialty: 'kinesitherapeute', date: futureDate(12), time: '10:00', reason: 'Sans praticien', latitude: 6.37, longitude: 2.39 } });
    expect(none.statusCode).toBe(404);
    const noPoint = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('other'), payload: { specialty: 'medecin', date: futureDate(12), time: '10:00', reason: 'Sans position' } });
    expect(noPoint.statusCode).toBe(400);
    // Spécialité propre à cette exécution : le praticien affecté est bien celui de la suite (la base locale peut contenir d'autres médecins).
    const bySpecialty = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { specialty: `Généraliste ${tag}`, date: futureDate(12), time: '05:00', reason: 'Sans praticien', latitude: 6.37, longitude: 2.39 } });
    expect(bySpecialty.statusCode).toBe(201);
    expect(bySpecialty.json()).toMatchObject({ status: 'awaiting_practitioner', practitioner_name: 'Doc Pay', practitioner_id: practitionerId });
    // 05:00 est hors des plages déclarées (06:00–22:00) : l'affectation est « hors créneau », les administrateurs sont prévenus.
    const adminNotif = await db.db.selectFrom('notifications').select('title').where('user_id', '=', userIds['admin']).where('title', '=', 'Demande affectée hors créneau').executeTakeFirst();
    expect(adminNotif).toBeDefined();
  });

  it('annulation d’un paiement en attente, nouvelle tentative, puis job de nettoyage', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(8), time: '11:00', reason: 'Contrôle' } });
    const id2 = created.json().id;
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${id2}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'moov' } });
    const p2 = accepted.json().paymentId as string;
    const cancel = await app.inject({ method: 'POST', url: `/api/payments/${p2}/cancel`, headers: auth('patient') });
    expect(cancel.statusCode).toBe(200);
    const after = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').select(['status', 'payout_status']).where('id', '=', p2).executeTakeFirstOrThrow());
    expect(after).toMatchObject({ status: 'canceled', payout_status: 'failed' });
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id2}`, headers: auth('patient') })).json().status).toBe('confirmed');

    const retry = await app.inject({ method: 'POST', url: '/api/payments', headers: auth('patient'), payload: { appointmentId: id2, paymentMethod: 'mtn', phoneNumber: patientPhone, payerName: 'User patient' } });
    expect(retry.statusCode).toBe(201);
    const p3 = retry.json().paymentId as string;
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id2}`, headers: auth('patient') })).json().status).toBe('pending_payment');

    const forbidden = await app.inject({ method: 'POST', url: '/api/admin/jobs/payments.cleanup/run', headers: auth('patient'), payload: {} });
    expect(forbidden.statusCode).toBe(403);
    const dry = await app.inject({ method: 'POST', url: '/api/admin/jobs/payments.cleanup/run', headers: auth('admin'), payload: { expirationMinutes: 0, dryRun: true } });
    expect(dry.json().result.count).toBeGreaterThanOrEqual(1);
    const job = await app.inject({ method: 'POST', url: '/api/admin/jobs/payments.cleanup/run', headers: auth('admin'), payload: { expirationMinutes: 0 } });
    expect(job.statusCode).toBe(200);
    expect(job.json().result.cleaned.some((c: { paymentId: string }) => c.paymentId === p3)).toBe(true);
    const cleaned = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').select('status').where('id', '=', p3).executeTakeFirstOrThrow());
    expect(cleaned.status).toBe('canceled');
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id2}`, headers: auth('patient') })).json().status).toBe('confirmed');
  });

  it('job payments.sync : statut approuvé côté FedaPay récupéré sans webhook ; sync manuel', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(9), time: '09:00', reason: 'Suivi' } });
    const id3 = created.json().id;
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${id3}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } });
    fedapay.setStatus(accepted.json().transactionId, 'approved');
    const job = await app.inject({ method: 'POST', url: '/api/admin/jobs/payments.sync/run', headers: auth('admin'), payload: { staleMinutes: 0 } });
    expect(job.json().result.updated).toBeGreaterThanOrEqual(1);
    const paid = await app.inject({ method: 'GET', url: `/api/payments/${accepted.json().paymentId}`, headers: auth('patient') });
    expect(paid.json().status).toBe('paid');
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id3}`, headers: auth('patient') })).json().status).toBe('confirmed');
    const manual = await app.inject({ method: 'POST', url: `/api/payments/${accepted.json().paymentId}/sync`, headers: auth('patient') });
    expect(manual.json()).toMatchObject({ synced: false, status: 'paid' });
    const balance = await db.db.selectFrom('practitioner_balances').select('balance_on_hold').where('practitioner_id', '=', practitionerId).executeTakeFirstOrThrow();
    expect(balance.balance_on_hold).toBe(14250 * 2);
  });

  it('m7 : la resynchronisation par le patient est limitée — une interrogation FedaPay par paiement toutes les 10 s, aucune sur un paiement terminé', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(13), time: '11:00', reason: 'Limitation sync' } });
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${created.json().id}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } });
    const pid = accepted.json().paymentId as string;
    const first = await app.inject({ method: 'POST', url: `/api/payments/${pid}/sync`, headers: auth('patient') });
    expect(first.json()).toMatchObject({ status: 'pending', fedapayStatus: 'pending' });
    fedapay.setStatus(accepted.json().transactionId, 'approved');
    // Moins de 10 s plus tard : l'état local est rendu sans interroger FedaPay.
    const second = await app.inject({ method: 'POST', url: `/api/payments/${pid}/sync`, headers: auth('patient') });
    expect(second.json()).toMatchObject({ synced: false, status: 'pending', throttled: true });
    // L'administration n'est pas limitée : l'approbation est récupérée.
    const admin = await app.inject({ method: 'POST', url: `/api/admin/payments/${pid}/sync`, headers: auth('admin') });
    expect(admin.json()).toMatchObject({ synced: true, status: 'paid' });
    const final = await app.inject({ method: 'POST', url: `/api/payments/${pid}/sync`, headers: auth('patient') });
    expect(final.json()).toMatchObject({ synced: false, status: 'paid', skipped: 'final' });
  });

  it('statut FedaPay « expired » : le paiement est terminé (failed), pas laissé en attente', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(11), time: '10:00', reason: 'Expiration FedaPay' } });
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${created.json().id}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } });
    fedapay.setStatus(accepted.json().transactionId, 'expired');
    const sync = await app.inject({ method: 'POST', url: `/api/payments/${accepted.json().paymentId}/sync`, headers: auth('patient') });
    expect(sync.json()).toMatchObject({ status: 'failed' });
  });

  it('nouvelle tentative juste après la première : FedaPay est interrogé avant le refus « paiement en cours » (document 15 §104)', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(24), time: '11:00', reason: 'Relance paiement' } });
    const id = created.json().id;
    const first = await app.inject({ method: 'POST', url: `/api/appointments/${id}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'mtn' } });
    const txA = first.json().transactionId as string;
    // Refusé chez FedaPay (webhook pas encore reçu) : la nouvelle tentative part tout de suite, sans attendre 2 min.
    fedapay.setStatus(txA, 'declined');
    const second = await app.inject({ method: 'POST', url: '/api/payments', headers: auth('patient'), payload: { appointmentId: id, paymentMethod: 'moov', phoneNumber: patientPhone, payerName: 'User patient' } });
    expect(second.statusCode).toBe(201);
    expect((await db.db.selectFrom('payments').select('status').where('id', '=', first.json().paymentId).executeTakeFirstOrThrow()).status).toBe('canceled');
    // Approuvé chez FedaPay (validé sur le téléphone, webhook pas encore reçu) : « déjà payé », pas « paiement en cours ».
    fedapay.setStatus(second.json().transactionId, 'approved');
    const third = await app.inject({ method: 'POST', url: '/api/payments', headers: auth('patient'), payload: { appointmentId: id, paymentMethod: 'mtn', phoneNumber: patientPhone, payerName: 'User patient' } });
    expect(third.statusCode).toBe(409);
    expect(third.json()).toMatchObject({ error: 'ALREADY_PAID', paymentId: second.json().paymentId });
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id}`, headers: auth('patient') })).json().status).toBe('confirmed');
    // Toujours en attente chez FedaPay : le refus de 2 min est conservé.
    const created2 = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(24), time: '14:00', reason: 'Relance en attente' } });
    await app.inject({ method: 'POST', url: `/api/appointments/${created2.json().id}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'mtn' } });
    const again = await app.inject({ method: 'POST', url: '/api/payments', headers: auth('patient'), payload: { appointmentId: created2.json().id, paymentMethod: 'mtn', phoneNumber: patientPhone, payerName: 'User patient' } });
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toBe('PAYMENT_IN_PROGRESS');
  });

  it('double encaissement : un paiement remplacé puis approuvé tardivement est signalé, pas crédité deux fois', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(12), time: '16:00', reason: 'Doublon' } });
    const id = created.json().id;
    const first = await app.inject({ method: 'POST', url: `/api/appointments/${id}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'mtn' } });
    const txA = first.json().transactionId as string;
    const payA = first.json().paymentId as string;
    // Le nettoyage interroge FedaPay (toujours pending), puis annule ici ET chez FedaPay.
    await app.inject({ method: 'POST', url: '/api/admin/jobs/payments.cleanup/run', headers: auth('admin'), payload: { expirationMinutes: 0 } });
    expect((await fedapay.getTransaction(txA)).status).toBe('canceled');
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id}`, headers: auth('patient') })).json().status).toBe('confirmed');
    // Second paiement, payé.
    const second = await app.inject({ method: 'POST', url: '/api/payments', headers: auth('patient'), payload: { appointmentId: id, paymentMethod: 'moov', phoneNumber: patientPhone, payerName: 'User patient' } });
    expect(second.statusCode).toBe(201);
    await webhook({ id: `evt-${tag}-dupB`, name: 'transaction.approved', entity: { id: second.json().transactionId, status: 'approved' } });
    const before = await db.db.selectFrom('practitioner_balances').select('balance_on_hold').where('practitioner_id', '=', practitionerId).executeTakeFirstOrThrow();
    // Un troisième paiement est refusé : le rendez-vous est déjà payé.
    const third = await app.inject({ method: 'POST', url: '/api/payments', headers: auth('patient'), payload: { appointmentId: id, paymentMethod: 'mtn', phoneNumber: patientPhone, payerName: 'User patient' } });
    expect(third.statusCode).toBe(409);
    expect(third.json().error).toBe('ALREADY_PAID');
    // FedaPay approuve malgré tout l'ancienne transaction : encaissée, exclue des soldes, finance alertée.
    fedapay.setStatus(txA, 'approved');
    const late = await webhook({ id: `evt-${tag}-dupA`, name: 'transaction.approved', entity: { id: txA, status: 'approved' } });
    expect(late.json()).toMatchObject({ status: 'paid', duplicateOf: second.json().paymentId });
    const dup = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').select(['status', 'payout_status']).where('id', '=', payA).executeTakeFirstOrThrow());
    expect(dup).toMatchObject({ status: 'paid', payout_status: 'failed' });
    const after = await db.db.selectFrom('practitioner_balances').select('balance_on_hold').where('practitioner_id', '=', practitionerId).executeTakeFirstOrThrow();
    expect(after.balance_on_hold).toBe(before.balance_on_hold);
    const alert = await db.db.selectFrom('notifications').select('title').where('user_id', '=', userIds['admin']).where('title', 'like', '%Double paiement%').executeTakeFirst();
    expect(alert).toBeDefined();
  });

  // Document 15 §99 : un paiement approuvé chez FedaPay après la fin du rendez-vous (annulation pendant que le
  // patient valide sur son téléphone, annulation distante refusée) remettait le rendez-vous « confirmed ».
  it('rendez-vous annulé pendant le paiement : l’approbation tardive ne le rétablit pas, le montant est exclu des soldes et signalé', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(20), time: '10:00', reason: 'Annulé puis payé' } });
    const id = created.json().id;
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${id}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'mtn' } });
    const tx = accepted.json().transactionId as string;
    const pay = accepted.json().paymentId as string;
    const cancel = await app.inject({ method: 'POST', url: `/api/appointments/${id}/cancel`, headers: auth('patient'), payload: { reason: 'Empêchement' } });
    expect(cancel.statusCode).toBe(200);
    expect(cancel.json()).toMatchObject({ status: 'cancelled', refundRequired: false });
    const before = await db.db.selectFrom('practitioner_balances').select(['balance_on_hold', 'balance_available']).where('practitioner_id', '=', practitionerId).executeTakeFirstOrThrow();

    // Le patient avait déjà validé sur son téléphone : FedaPay approuve malgré l'annulation.
    fedapay.setStatus(tx, 'approved');
    const late = await webhook({ id: `evt-${tag}-cancelled-paid`, name: 'transaction.approved', entity: { id: tx, status: 'approved' } });
    expect(late.statusCode).toBe(200);
    expect(late.json()).toMatchObject({ status: 'paid', appointmentClosed: 'cancelled' });

    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id}`, headers: auth('patient') })).json().status).toBe('cancelled');
    const row = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').select(['status', 'payout_status']).where('id', '=', pay).executeTakeFirstOrThrow());
    expect(row).toMatchObject({ status: 'paid', payout_status: 'failed' });
    const after = await db.db.selectFrom('practitioner_balances').select(['balance_on_hold', 'balance_available']).where('practitioner_id', '=', practitionerId).executeTakeFirstOrThrow();
    expect(after).toEqual(before);
    const ledger = await db.db.selectFrom('ledger_entries').select('id').where('reference_id', '=', pay).execute();
    expect(ledger).toHaveLength(0);
    const alert = await db.db.selectFrom('notifications').select('message').where('user_id', '=', userIds['admin']).where('title', 'like', '%rendez-vous clos%').where('message', 'like', `%${pay}%`).executeTakeFirst();
    expect(alert).toBeDefined();
    const practitionerNotice = await db.db.selectFrom('notifications').select('id').where('user_id', '=', userIds['practitioner']).where('title', 'like', '%Nouveau paiement%').where('message', 'like', `%${futureDate(20)}%`).executeTakeFirst();
    expect(practitionerNotice).toBeUndefined();
    const patientNotice = await db.db.selectFrom('notifications').select('message').where('user_id', '=', userIds['patient']).where('title', 'like', '%remboursement%').executeTakeFirst();
    expect(patientNotice).toBeDefined();
  });

  // Document 15 §100 : un rendez-vous payé puis annulé laissait ses fonds partir au praticien (funds.release) pendant
  // que le patient attendait le remboursement annoncé, et la finance n'en était pas prévenue.
  it('rendez-vous payé puis annulé : fonds retenus jusqu’au remboursement, finance prévenue', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(21), time: '11:00', reason: 'Payé puis annulé' } });
    const id = created.json().id;
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${id}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'mtn' } });
    const tx = accepted.json().transactionId as string;
    const pay = accepted.json().paymentId as string;
    fedapay.setStatus(tx, 'approved');
    await webhook({ id: `evt-${tag}-paid-then-cancelled`, name: 'transaction.approved', entity: { id: tx, status: 'approved' } });
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id}`, headers: auth('patient') })).json().status).toBe('confirmed');

    // Retenue échue : les fonds deviennent disponibles avant la visite (rendez-vous pris longtemps à l'avance).
    const payment = () => db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').select(['status', 'payout_status']).where('id', '=', pay).executeTakeFirstOrThrow());
    const balance = () => db.db.selectFrom('practitioner_balances').select(['balance_on_hold', 'balance_available']).where('practitioner_id', '=', practitionerId).executeTakeFirstOrThrow();
    await db.runAs({ role: 'service_role' }, (trx) => trx.updateTable('payments').set({ hold_until: new Date(Date.now() - 60_000) }).where('id', '=', pay).execute());
    await app.inject({ method: 'POST', url: '/api/admin/jobs/funds.release/run', headers: auth('admin'), payload: {} });
    expect(await payment()).toMatchObject({ status: 'paid', payout_status: 'ready' });
    const released = await balance();

    const cancel = await app.inject({ method: 'POST', url: `/api/appointments/${id}/cancel`, headers: auth('patient'), payload: { reason: 'Empêchement' } });
    expect(cancel.statusCode).toBe(200);
    expect(cancel.json()).toMatchObject({ status: 'cancelled', refundRequired: true });
    // Fonds remis en retenue, solde disponible du praticien diminué d'autant, événement tracé.
    expect(await payment()).toMatchObject({ status: 'paid', payout_status: 'held' });
    const afterCancel = await balance();
    expect(Number(afterCancel.balance_available)).toBeLessThan(Number(released.balance_available));
    expect(Number(afterCancel.balance_on_hold)).toBeGreaterThan(Number(released.balance_on_hold));
    const events = await db.db.selectFrom('payment_events').select('event_type').where('payment_id', '=', pay).where('event_type', 'in', ['funds_held_cancellation', 'payment.appointment_cancelled']).execute();
    expect(events.map((e) => e.event_type).sort()).toEqual(['funds_held_cancellation', 'payment.appointment_cancelled']);
    const alert = await db.db.selectFrom('notifications').select('id').where('user_id', '=', userIds['admin']).where('title', 'like', 'Remboursement à traiter%').where('message', 'like', `%${pay}%`).executeTakeFirst();
    expect(alert).toBeDefined();

    // Ni le job ni le bouton d'administration ne libèrent ces fonds ; l'écran les signale.
    await app.inject({ method: 'POST', url: '/api/admin/jobs/funds.release/run', headers: auth('admin'), payload: {} });
    await app.inject({ method: 'POST', url: '/api/admin/finance/held-funds/release', headers: auth('admin') });
    expect(await payment()).toMatchObject({ payout_status: 'held' });
    const held = (await app.inject({ method: 'GET', url: '/api/admin/finance/held-funds', headers: auth('admin') })).json();
    expect(held.data.find((r: { id: string }) => r.id === pay)).toMatchObject({ awaiting_refund: true });
    expect(held.awaiting_refund_count).toBeGreaterThanOrEqual(1);

    // Remboursement enregistré par la finance : paiement remboursé, part du praticien reprise, plus rien à libérer.
    const refund = await app.inject({ method: 'POST', url: '/api/admin/finance/refunds', headers: await money(), payload: { paymentId: pay, reason: 'Rendez-vous annulé', channel: 'manual', providerReference: `MANUAL-${tag}` } });
    expect(refund.statusCode).toBe(201);
    expect(await payment()).toMatchObject({ status: 'refunded' });
    await app.inject({ method: 'POST', url: '/api/admin/jobs/funds.release/run', headers: auth('admin'), payload: {} });
    expect(await payment()).toMatchObject({ status: 'refunded', payout_status: 'held' });
    const final = await balance();
    expect(Number(final.balance_on_hold)).toBeLessThan(Number(afterCancel.balance_on_hold));
  });

  it('concurrence : approbation reçue pendant une annulation non encore validée — le rendez-vous reste annulé', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(23), time: '10:00', reason: 'Course annulation / paiement' } });
    const id = created.json().id;
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${id}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'mtn' } });
    const tx = accepted.json().transactionId as string;
    fedapay.setStatus(tx, 'approved');

    let late: Promise<Awaited<ReturnType<typeof webhook>>> | undefined;
    await db.db.transaction().execute(async (trx) => {
      // Annulation en cours : la ligne du rendez-vous est verrouillée jusqu'à la validation.
      await trx.updateTable('appointments').set({ status: 'cancelled', updated_at: new Date() }).where('id', '=', id).execute();
      late = webhook({ id: `evt-${tag}-race`, name: 'transaction.approved', entity: { id: tx, status: 'approved' } });
      // Recouvrement réel : le webhook attend le verrou de la ligne avant la validation de l'annulation.
      let waiting = false;
      for (let i = 0; i < 100 && !waiting; i++) {
        const rows = await sql<{ n: number }>`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and query ilike 'update "appointments"%'`.execute(db.db);
        waiting = rows.rows[0].n > 0;
        if (!waiting) await new Promise((r) => setTimeout(r, 20));
      }
      expect(waiting).toBe(true);
    });
    const res = await late!;
    expect(res.json()).toMatchObject({ status: 'paid', appointmentClosed: 'cancelled' });
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id}`, headers: auth('patient') })).json().status).toBe('cancelled');
    const row = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').select('payout_status').where('id', '=', accepted.json().paymentId).executeTakeFirstOrThrow());
    expect(row.payout_status).toBe('failed');
  });

  it('annulation par l’administration : le paiement en attente est aussi annulé, ici et chez FedaPay', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(21), time: '10:00', reason: 'Annulation admin' } });
    const id = created.json().id;
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${id}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'mtn' } });
    const cancel = await app.inject({ method: 'POST', url: `/api/appointments/${id}/cancel`, headers: auth('admin'), payload: { reason: 'Support' } });
    expect(cancel.statusCode).toBe(200);
    expect(cancel.json().status).toBe('cancelled');
    const row = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').select('status').where('id', '=', accepted.json().paymentId).executeTakeFirstOrThrow());
    expect(row.status).toBe('canceled');
    expect((await fedapay.getTransaction(accepted.json().transactionId)).status).toBe('canceled');
  });

  it('paiement approuvé tardivement pendant la consultation : le rendez-vous reste en cours, le paiement est crédité', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(22), time: '10:00', reason: 'Payé pendant la visite' } });
    const id = created.json().id;
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${id}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'mtn' } });
    const tx = accepted.json().transactionId as string;
    // Le paiement expire (rendez-vous de nouveau « confirmed ») et la consultation commence.
    await app.inject({ method: 'POST', url: '/api/admin/jobs/payments.cleanup/run', headers: auth('admin'), payload: { expirationMinutes: 0 } });
    const started = await app.inject({ method: 'PATCH', url: `/api/appointments/${id}/practitioner-status`, headers: auth('practitioner'), payload: { status: 'in_progress' } });
    expect(started.json().status).toBe('in-progress');

    fedapay.setStatus(tx, 'approved');
    const late = await webhook({ id: `evt-${tag}-inprogress-paid`, name: 'transaction.approved', entity: { id: tx, status: 'approved' } });
    expect(late.json()).toMatchObject({ status: 'paid', changed: true });
    expect(late.json().appointmentClosed).toBeUndefined();
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id}`, headers: auth('practitioner') })).json().status).toBe('in-progress');
    const row = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').select(['status', 'payout_status']).where('id', '=', accepted.json().paymentId).executeTakeFirstOrThrow());
    expect(row).toMatchObject({ status: 'paid', payout_status: 'held' });
  });

  it('webhook bloqué en « processing » : rendu au rejeu après dix minutes', async () => {
    const eventId = `evt-${tag}-stuck`;
    await db.runAs({ role: 'service_role' }, (trx) => trx.insertInto('webhook_events').values({ event_id: eventId, event_type: 'transaction.approved', payload: JSON.stringify({ id: eventId, name: 'transaction.approved', entity: { id: 'tx-inconnue', status: 'approved' } }), processing_status: 'processing', created_at: new Date(Date.now() - 20 * 60_000) }).execute());
    const job = await app.inject({ method: 'POST', url: '/api/admin/jobs/webhooks.retry/run', headers: auth('admin'), payload: { force: true } });
    expect(job.statusCode).toBe(200);
    const row = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('webhook_events').select(['processing_status', 'retry_count']).where('event_id', '=', eventId).executeTakeFirstOrThrow());
    expect(row.processing_status).toBe('failed');
    expect(row.retry_count).toBe(1);
    await db.runAs({ role: 'service_role' }, (trx) => trx.deleteFrom('webhook_events').where('event_id', '=', eventId).execute());
  });

  it('job consultations.tick : créneau non payé expiré → cancelled_unpaid', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(10), time: '14:00', reason: 'Expiration' } });
    const id4 = created.json().id;
    await app.inject({ method: 'POST', url: `/api/appointments/${id4}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } });
    await db.runAs({ role: 'service_role' }, (trx) => trx.updateTable('appointments').set({ payment_expires_at: new Date(Date.now() - 60_000) }).where('id', '=', id4).execute());
    const job = await app.inject({ method: 'POST', url: '/api/admin/jobs/consultations.tick/run', headers: auth('admin'), payload: {} });
    expect(job.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${id4}`, headers: auth('patient') })).json().status).toBe('cancelled_unpaid');
  });

  it('refus du praticien sans remplaçant → rejected, patient notifié ; annulation par le patient', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(11), time: '16:00', reason: 'Refus' } });
    const id5 = created.json().id;
    const rejected = await app.inject({ method: 'POST', url: `/api/appointments/${id5}/respond`, headers: auth('practitioner'), payload: { action: 'reject', reason: 'Indisponible' } });
    expect(rejected.json()).toMatchObject({ status: 'rejected', reassignedTo: null });
    const notif = await db.db.selectFrom('notifications').select('title').where('user_id', '=', userIds['patient']).where('title', 'like', '%refusé%').executeTakeFirst();
    expect(notif).toBeDefined();

    const created2 = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(12), time: '17:00', reason: 'Annulation' } });
    const cancel = await app.inject({ method: 'POST', url: `/api/appointments/${created2.json().id}/cancel`, headers: auth('patient'), payload: { reason: 'Empêchement' } });
    expect(cancel.statusCode).toBe(200);
    expect(cancel.json()).toMatchObject({ status: 'cancelled', refundRequired: false });
  });

  it('configuration publique FedaPay et simulation de webhook réservée à la finance avec le fournisseur factice', async () => {
    const config = await app.inject({ method: 'GET', url: '/api/payments/config' });
    expect(config.statusCode).toBe(200);
    expect(config.json()).toEqual({ publicKey: expect.any(String), environment: expect.any(String), provider: 'fake' });
    expect(JSON.stringify(config.json())).not.toMatch(/secret|sk_/i);

    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(15), time: '15:00', reason: 'Simulation webhook' } });
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${created.json().id}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } });
    const txId = accepted.json().transactionId as string;
    const payload = { transactionId: txId, status: 'approved' };
    expect((await app.inject({ method: 'POST', url: '/api/admin/payments/simulate-webhook', payload })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/admin/payments/simulate-webhook', headers: auth('patient'), payload })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/admin/payments/simulate-webhook', headers: auth('admin'), payload: { transactionId: txId, status: 'paid' } })).statusCode).toBe(400);

    const appConfig = app.get<AppConfig>(APP_CONFIG);
    appConfig.FEDAPAY_PROVIDER = 'fedapay';
    try {
      expect((await app.inject({ method: 'POST', url: '/api/admin/payments/simulate-webhook', headers: auth('admin'), payload })).statusCode).toBe(403);
    } finally {
      appConfig.FEDAPAY_PROVIDER = 'fake';
    }
    const pending = await app.inject({ method: 'GET', url: `/api/payments/${accepted.json().paymentId}`, headers: auth('patient') });
    expect(pending.json().status).not.toBe('paid');

    const simulated = await app.inject({ method: 'POST', url: '/api/admin/payments/simulate-webhook', headers: auth('admin'), payload });
    expect(simulated.statusCode).toBe(200);
    const paid = await app.inject({ method: 'GET', url: `/api/payments/${accepted.json().paymentId}`, headers: auth('patient') });
    expect(paid.json().status).toBe('paid');
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${created.json().id}`, headers: auth('patient') })).json().status).toBe('confirmed');
    await db.runAs({ role: 'service_role' }, (trx) => trx.deleteFrom('webhook_events').where('event_id', 'like', `sim-${txId}-%`).execute());
  });
  it('remboursement partiel fait au tableau de bord FedaPay : paiement encaissé (pas annulé par le nettoyage), oubli signalé par la réconciliation', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(15), time: '17:00', reason: 'Remboursement partiel' } });
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${created.json().id}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } });
    const { transactionId, paymentId } = accepted.json() as { transactionId: string; paymentId: string };
    // FedaPay : payé puis remboursé en partie depuis le tableau de bord avant que Domicares ne l'ait vu.
    fedapay.setStatus(transactionId, 'approved_partially_refunded');
    const job = await app.inject({ method: 'POST', url: '/api/admin/jobs/payments.cleanup/run', headers: auth('admin'), payload: { expirationMinutes: 0 } });
    expect(job.json().result.cleaned).toContainEqual(expect.objectContaining({ paymentId, newStatus: 'paid' }));
    expect((await app.inject({ method: 'GET', url: `/api/payments/${paymentId}`, headers: auth('patient') })).json().status).toBe('paid');
    expect((await fedapay.getTransaction(transactionId)).status).toBe('approved_partially_refunded');
    expect((await app.inject({ method: 'GET', url: `/api/appointments/${created.json().id}`, headers: auth('patient') })).json().status).toBe('confirmed');

    const rec = await app.inject({ method: 'POST', url: '/api/admin/finance/reconciliation', headers: auth('admin'), payload: {} });
    expect(rec.statusCode).toBe(201);
    const anomaly = rec.json().anomalies.find((a: { db_payment_id?: string }) => a.db_payment_id === paymentId);
    expect(anomaly).toMatchObject({ type: 'status_mismatch', fedapay_status: 'approved_partially_refunded', db_status: 'paid', description: expect.stringContaining('Remboursement partiel') });
    expect(anomaly.recommendation).toContain('Déjà effectué sur le tableau de bord FedaPay');
  });
  it('paiement abandonné : la transaction supprimée chez FedaPay n’est pas une anomalie, un paiement actif sans transaction l’est', async () => {
    const pay = async (time: string) => {
      const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(16), time, reason: 'Réconciliation abandon' } });
      return (await app.inject({ method: 'POST', url: `/api/appointments/${created.json().id}/respond`, headers: auth('practitioner'), payload: { action: 'accept' } })).json() as { transactionId: string; paymentId: string };
    };
    const abandoned = await pay('08:00');
    const job = await app.inject({ method: 'POST', url: '/api/admin/jobs/payments.cleanup/run', headers: auth('admin'), payload: { expirationMinutes: 0 } });
    expect(job.json().result.cleaned).toContainEqual(expect.objectContaining({ paymentId: abandoned.paymentId, newStatus: 'canceled' }));
    const active = await pay('09:00');
    // Le vrai FedaPay supprime la transaction annulée (DELETE, relue en 404) ; le client factice la garde.
    fedapay.transactions.delete(abandoned.transactionId);
    fedapay.transactions.delete(active.transactionId);

    const rec = await app.inject({ method: 'POST', url: '/api/admin/finance/reconciliation', headers: auth('admin'), payload: {} });
    expect(rec.statusCode).toBe(201);
    const of = (id: string) => rec.json().anomalies.filter((a: { db_payment_id?: string }) => a.db_payment_id === id);
    expect(of(abandoned.paymentId)).toEqual([]);
    expect(of(active.paymentId)).toEqual([expect.objectContaining({ type: 'missing_in_fedapay', db_status: 'initiated' })]);
  });

  it('webhook tardif : le transaction.deleted d’un paiement remplacé ne le rouvre pas et ne bloque pas la nouvelle tentative', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId, specialty: 'Généraliste', date: futureDate(17), time: '10:00', reason: 'Webhook tardif' } });
    const id = created.json().id;
    const first = await app.inject({ method: 'POST', url: `/api/appointments/${id}/respond`, headers: auth('practitioner'), payload: { action: 'accept', paymentMethod: 'mtn' } });
    const payA = first.json().paymentId as string;
    const txA = first.json().transactionId as string;
    const attemptOf = (paymentId: string) => db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payment_attempts').select('status').where('payment_id', '=', paymentId).executeTakeFirstOrThrow());
    const statusOf = (paymentId: string) => db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('payments').select('status').where('id', '=', paymentId).executeTakeFirstOrThrow());

    // transaction.created (pending) : le paiement passe « pending », la tentative reste en cours.
    const pending = await webhook({ id: `evt-${tag}-late-created`, name: 'transaction.created', entity: { id: txA, status: 'pending' } });
    expect(pending.json()).toMatchObject({ status: 'pending', changed: true });
    expect((await attemptOf(payA)).status).toBe('pending');

    // Au-delà du délai de blocage, une nouvelle demande remplace le paiement A.
    await db.runAs({ role: 'service_role' }, (trx) => trx.updateTable('payments').set({ created_at: new Date(Date.now() - 60 * 60_000) }).where('id', '=', payA).execute());
    const second = await app.inject({ method: 'POST', url: '/api/payments', headers: auth('patient'), payload: { appointmentId: id, paymentMethod: 'mtn', phoneNumber: patientPhone, payerName: 'User patient' } });
    expect(second.statusCode).toBe(201);
    const payB = second.json().paymentId as string;
    expect((await statusOf(payA)).status).toBe('canceled');
    expect((await attemptOf(payA)).status).toBe('failed');

    // FedaPay notifie ensuite la suppression de A avec son dernier statut connu (« pending ») : A reste annulé.
    const deleted = await webhook({ id: `evt-${tag}-late-deleted`, name: 'transaction.deleted', entity: { id: txA, status: 'pending' } });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toMatchObject({ status: 'canceled', changed: false });
    expect((await statusOf(payA)).status).toBe('canceled');
    expect((await statusOf(payB)).status).toBe('initiated');

    // Un événement non monétaire pour une transaction inconnue est ignoré (pas de rejeu ni d'alerte) ;
    // un encaissement inconnu reste une erreur.
    const unknown = await webhook({ id: `evt-${tag}-late-unknown`, name: 'transaction.deleted', entity: { id: '999999999', status: 'pending' } });
    expect(unknown.statusCode).toBe(200);
    expect(unknown.json()).toMatchObject({ handled: false, reason: 'unknown_transaction' });
    const unknownPaid = await webhook({ id: `evt-${tag}-late-unknown-paid`, name: 'transaction.approved', entity: { id: '999999998', status: 'approved' } });
    expect(unknownPaid.statusCode).toBe(404);

    // Et un « pending » tardif sur un paiement annulé est ignoré, journalisé.
    const reopen = await webhook({ id: `evt-${tag}-late-reopen`, name: 'transaction.updated', entity: { id: txA, status: 'pending' } });
    expect(reopen.json()).toMatchObject({ status: 'canceled', changed: false, ignored: true });
  });

  it('un coach réservé par un patient : son tarif « Coaching individuel » fixe le montant à payer', async () => {
    await signup('coach', emails.coach, { userType: 'practitioner', practitionerType: 'coach_sportif' });
    const reg = await app.inject({
      method: 'POST', url: '/api/practitioners/register', headers: auth('coach'),
      payload: { profile: { fullName: 'Coach Pay', phone: coachPhone }, practitioner: { name: 'Coach Pay', phone: coachPhone, specialty: 'Coaching sportif', practitionerType: 'coach_sportif', sessionTypes: ['individuelle'], interventionZone: 'Cotonou', interventionRadius: 15, latitude: 6.37, longitude: 2.39 }, documents: { idDocument: pdf, diploma: pdf } },
    });
    expect(reg.statusCode).toBe(201);
    const coachId = reg.json().practitioner.id as string;
    expect((await app.inject({ method: 'POST', url: `/api/admin/kyc/${coachId}/decision`, headers: auth('admin'), payload: { status: 'approved' } })).statusCode).toBe(200);
    await openWeek('coach');

    // Un tarif impayable par Mobile Money est refusé avec un message lisible.
    for (const basePrice of [0, 999, 1_000_001, 1500.5]) {
      const bad = await app.inject({ method: 'POST', url: '/api/practitioners/me/rates', headers: auth('coach'), payload: { serviceType: 'coaching_individuel', basePrice, durationMinutes: 60 } });
      expect(bad.statusCode).toBe(400);
      expect(bad.json().details).toEqual([{ path: 'basePrice', message: 'Prix invalide (doit être un nombre entier entre 1 000 et 1 000 000 XOF)' }]);
    }
    const rate = await app.inject({ method: 'POST', url: '/api/practitioners/me/rates', headers: auth('coach'), payload: { serviceType: 'coaching_individuel', basePrice: 25000, durationMinutes: 60 } });
    expect(rate.statusCode).toBe(201);

    // CoachSearch réserve avec la spécialité « coach_sportif ».
    const booked = await app.inject({ method: 'POST', url: '/api/appointments', headers: auth('patient'), payload: { practitionerId: coachId, specialty: 'coach_sportif', date: futureDate(9), time: '08:00', reason: 'Remise en forme', address: 'Rue 12, Cotonou' } });
    expect(booked.statusCode).toBe(201);
    const accepted = await app.inject({ method: 'POST', url: `/api/appointments/${booked.json().id}/respond`, headers: auth('coach'), payload: { action: 'accept' } });
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json()).toMatchObject({ status: 'pending_payment', amount: 25000 });
    const payment = await db.db.selectFrom('payments').select(['amount']).where('id', '=', accepted.json().paymentId).executeTakeFirstOrThrow();
    expect(payment.amount).toBe(25000);
  });
});
