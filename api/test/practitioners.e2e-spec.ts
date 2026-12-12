/**
 * Étape 2 — praticiens, fichiers, KYC (base PostgreSQL réelle, stockage factice).
 */
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'kysely';
import { createApp } from '../src/app.factory';
import { DatabaseService } from '../src/database/database.service';
import { FakeStorageProvider } from '../src/storage/storage.provider';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'test-secret-test-secret-test-secret-123456';
process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
process.env.OTP_PROVIDER = 'fake';
process.env.EMAIL_PROVIDER = 'console';
process.env.SMS_PROVIDER = 'console';
process.env.STORAGE_PROVIDER = 'fake';
process.env.DATABASE_URL = process.env.DATABASE_URL ?? 'postgresql://domicares_app:devpass@localhost:5433/domicares_dev';

const tag = Date.now().toString(36);
const suffix = String(Date.now()).slice(-6);
const practitionerEmail = `prat-${tag}@domicares.test`;
const coachEmail = `coach-${tag}@domicares.test`;
const adminEmail = `admin-${tag}@domicares.test`;
const patientEmail = `pat-${tag}@domicares.test`;
const password = 'Motdepasse#2026';
const practitionerPhone = `+229017${suffix}1`;
const coachPhone = `+229017${suffix}2`;

// Vrais octets (magic bytes) : validation de decodeDataUrl.
const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n%fake\n').toString('base64');
const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(32)]).toString('base64');
const badJpg = 'data:image/jpeg;base64,' + Buffer.from('not a jpeg at all').toString('base64');

describe('Practitioners, files, KYC (e2e)', () => {
  let app: NestFastifyApplication;
  let db: DatabaseService;
  const tokens: Record<string, string> = {};
  const userIds: Record<string, string> = {};
  let practitionerId = '';
  let idDocumentPath = '';

  async function signup(key: string, email: string, extra: Record<string, unknown> = {}) {
    const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email, password, fullName: `User ${key}`, ...extra } });
    expect(res.statusCode).toBe(201);
    tokens[key] = res.json().session.accessToken;
    userIds[key] = res.json().user.id;
  }
  const auth = (key: string) => ({ authorization: `Bearer ${tokens[key]}` });

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    db = app.get(DatabaseService);
    await signup('practitioner', practitionerEmail, { userType: 'practitioner', practitionerType: 'medecin' });
    await signup('coach', coachEmail, { userType: 'practitioner', practitionerType: 'coach_sportif' });
    await signup('admin', adminEmail);
    await signup('patient', patientEmail);
    await db.db.insertInto('user_roles').values({ user_id: userIds['admin'], role: 'compliance' }).execute();
  });

  afterAll(async () => {
    if (!db) return;
    await db.runAs({ role: 'service_role' }, async (trx) => {
      // practitioners.kyc_reviewed_by référence l'admin sans cascade : supprimer les praticiens d'abord.
      const ids = Object.values(userIds);
      // files.user_id et file_access_logs.file_id n'ont pas de cascade non plus.
      await sql`delete from public.file_access_logs where user_id = any(${ids}::uuid[]) or file_id in (select id from public.files where user_id = any(${ids}::uuid[]))`.execute(trx);
      await sql`delete from public.files where user_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.practitioners where user_id = any(${ids}::uuid[])`.execute(trx);
      // La décision KYC journalise l'action de l'admin (FK admin_audit_logs.admin_id → users).
      await sql`delete from public.admin_audit_logs where admin_id = any(${ids}::uuid[])`.execute(trx);
      await sql`delete from public.users where email in (${practitionerEmail}, ${coachEmail}, ${adminEmail}, ${patientEmail})`.execute(trx);
    });
    await app.close();
  });

  it('un compte inscrit comme praticien sans enregistrement est "incomplete_practitioner"', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth('practitioner') });
    expect(res.json()).toMatchObject({ role: 'incomplete_practitioner', practitionerType: 'medecin' });
  });

  it('refuse un praticien de santé sans autorisation d’exercice et un coach sans diplôme (400)', async () => {
    const base = { profile: { fullName: 'Doc Test', phone: practitionerPhone }, practitioner: { name: 'Doc Test', phone: practitionerPhone, specialty: 'Généraliste', practitionerType: 'medecin' } };
    const noLicense = await app.inject({ method: 'POST', url: '/api/practitioners/register', headers: auth('practitioner'), payload: { ...base, documents: { idDocument: pdf } } });
    expect(noLicense.statusCode).toBe(400);
    expect(JSON.stringify(noLicense.json().details)).toContain('licenseDocument');
    const coachNoDiploma = await app.inject({
      method: 'POST', url: '/api/practitioners/register', headers: auth('coach'),
      payload: { profile: { fullName: 'Coach Test', phone: coachPhone }, practitioner: { name: 'Coach Test', phone: coachPhone, specialty: 'Fitness', practitionerType: 'coach_sportif' }, documents: { idDocument: pdf } },
    });
    expect(coachNoDiploma.statusCode).toBe(400);
    expect(JSON.stringify(coachNoDiploma.json().details)).toMatch(/sessionTypes|diploma|interventionZone/);
  });

  it('rejette un document dont le contenu ne correspond pas au type (magic bytes)', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/practitioners/register', headers: auth('practitioner'),
      payload: { profile: { fullName: 'Doc Test', phone: practitionerPhone }, practitioner: { name: 'Doc Test', phone: practitionerPhone, specialty: 'Généraliste', practitionerType: 'medecin' }, documents: { idDocument: badJpg, licenseDocument: pdf } },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toMatch(/ne correspond pas/);
  });

  it('inscrit le praticien atomiquement : profil, praticien pending, fichiers, notification admin', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/practitioners/register', headers: auth('practitioner'),
      payload: {
        profile: { fullName: 'Doc Test', phone: practitionerPhone, gender: 'femme', dateOfBirth: '1985-04-12' },
        practitioner: { name: 'Doc Test', phone: practitionerPhone, specialty: 'Généraliste', practitionerType: 'medecin', address: 'Cotonou', latitude: 6.3703, longitude: 2.3912, yearsExperience: 8, licenseNumber: 'ORD-123' },
        documents: { idDocument: pdf, licenseDocument: pdf, profilePhoto: png },
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ success: true, alreadyExists: false, practitioner: { kyc_status: 'pending' } });
    practitionerId = res.json().practitioner.id;

    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth('practitioner') });
    expect(me.json()).toMatchObject({ role: 'practitioner', practitioner: { kycStatus: 'pending', canAcceptMissions: false } });
    expect(me.json().profile).toMatchObject({ full_name: 'Doc Test', phone: practitionerPhone, gender: 'femme' });

    const own = await app.inject({ method: 'GET', url: '/api/practitioners/me', headers: auth('practitioner') });
    expect(own.statusCode).toBe(200);
    idDocumentPath = own.json().id_document_url;
    expect(idDocumentPath).toMatch(new RegExp(`^documents/${userIds['practitioner']}/`));
    expect(own.json().image).toMatch(new RegExp(`^avatars/${userIds['practitioner']}/`));
    expect(app.get(FakeStorageProvider).objects.size).toBeGreaterThanOrEqual(3);

    const files = await app.inject({ method: 'GET', url: '/api/files', headers: auth('practitioner') });
    expect(files.json().length).toBe(3);

    const adminNotif = await db.db.selectFrom('notifications').selectAll().where('user_id', '=', userIds['admin']).where('type', '=', 'kyc').executeTakeFirst();
    expect(adminNotif?.title).toBe('Nouvelle demande KYC');
    // Document 15 §89 : l'espace administrateur lit ses alertes KYC non lues par type, sans les autres notifications.
    const other = await db.db.insertInto('notifications').values({ user_id: userIds['admin'], title: 'Autre alerte', message: 'x', type: 'support_ticket_created' }).returning('id').executeTakeFirstOrThrow();
    const kycUnread = await app.inject({ method: 'GET', url: '/api/notifications?unreadOnly=true&types=kyc,kyc_pending&limit=200', headers: auth('admin') });
    expect(kycUnread.statusCode).toBe(200);
    const kycIds = kycUnread.json().map((n: { id: string }) => n.id);
    expect(kycIds).toContain(adminNotif!.id);
    expect(kycIds).not.toContain(other.id);
    expect(kycUnread.json().every((n: { type: string }) => n.type === 'kyc')).toBe(true);
    expect((await app.inject({ method: 'GET', url: '/api/notifications?types=KYC;x', headers: auth('admin') })).statusCode).toBe(400);
    await db.db.deleteFrom('notifications').where('id', '=', other.id).execute();

    const again = await app.inject({ method: 'POST', url: '/api/practitioners/register', headers: auth('practitioner'), payload: { profile: { fullName: 'Doc Test', phone: practitionerPhone }, practitioner: { name: 'Doc Test', phone: practitionerPhone, specialty: 'Généraliste', practitionerType: 'medecin' }, documents: { idDocument: pdf, licenseDocument: pdf } } });
    expect(again.json().alreadyExists).toBe(true);
  });

  it('refuse un second praticien avec le même téléphone (409)', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/practitioners/register', headers: auth('coach'),
      payload: { profile: { fullName: 'Coach Test', phone: practitionerPhone }, practitioner: { name: 'Coach Test', phone: practitionerPhone, specialty: 'Fitness', practitionerType: 'coach_sportif', sessionTypes: ['individuelle'], interventionZone: 'Cotonou', interventionRadius: 15 }, documents: { idDocument: pdf, diploma: pdf } },
    });
    expect(res.statusCode).toBe(409);
  });

  it('URL signée : propriétaire et admin OK, autre utilisateur 403, journal file_access_logs', async () => {
    const owner = await app.inject({ method: 'GET', url: `/api/files/url?filePath=${encodeURIComponent(idDocumentPath)}`, headers: auth('practitioner') });
    expect(owner.statusCode).toBe(200);
    expect(owner.json().url).toContain('storage.fake/documents/');
    const admin = await app.inject({ method: 'GET', url: `/api/files/url?filePath=${encodeURIComponent(idDocumentPath)}`, headers: auth('admin') });
    expect(admin.statusCode).toBe(200);
    const other = await app.inject({ method: 'GET', url: `/api/files/url?filePath=${encodeURIComponent(idDocumentPath)}`, headers: auth('patient') });
    expect(other.statusCode).toBe(403);
    const logs = await db.runAs({ role: 'service_role' }, (trx) => trx.selectFrom('file_access_logs').select('id').where('user_id', 'in', [userIds['practitioner'], userIds['admin']]).execute());
    expect(logs.length).toBe(2);
  });

  it('flux navigateur → S3 : upload-url puis enregistrement ; chemin d’un autre utilisateur refusé', async () => {
    const body = Buffer.from('%PDF-1.4\n%fixture');
    const url = await app.inject({ method: 'POST', url: '/api/files/upload-url', headers: auth('patient'), payload: { fileName: 'ordonnance.pdf', contentType: 'application/pdf', fileSize: body.length, folder: 'documents' } });
    expect(url.statusCode).toBe(200);
    expect(url.json()).toMatchObject({ method: 'PUT', bucket: 'documents' });
    expect(url.json().filePath).toMatch(new RegExp(`^documents/${userIds['patient']}/[0-9a-f-]+-ordonnance.pdf$`));
    await app.get(FakeStorageProvider).putObject('documents', `_pending/${url.json().filePath.slice('documents/'.length)}`, body, 'application/pdf');
    const reg = await app.inject({ method: 'POST', url: '/api/files', headers: auth('patient'), payload: { filePath: url.json().filePath, fileName: 'ordonnance.pdf', fileSize: body.length, fileType: 'application/pdf' } });
    expect(reg.statusCode).toBe(201);
    const forged = await app.inject({ method: 'POST', url: '/api/files', headers: auth('patient'), payload: { filePath: idDocumentPath, fileName: 'x.pdf', fileSize: 1 } });
    expect(forged.statusCode).toBe(403);
    const badType = await app.inject({ method: 'POST', url: '/api/files/upload-url', headers: auth('patient'), payload: { fileName: 'virus.exe', contentType: 'application/x-msdownload', fileSize: 10 } });
    expect(badType.statusCode).toBe(400);
    const legacy = await app.inject({ method: 'POST', url: '/api/files/upload', headers: auth('patient'), payload: { fileName: 'photo.png', fileContent: png, contentType: 'image/png', folder: 'avatars' } });
    expect(legacy.statusCode).toBe(200);
    expect(legacy.json().filePath).toMatch(/^avatars\//);
  });

  it('le praticien en attente n’apparaît pas dans la liste publique', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/practitioners?type=medecin' });
    expect(res.statusCode).toBe(200);
    expect(res.json().find((p: { id: string }) => p.id === practitionerId)).toBeUndefined();
    const one = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}` });
    expect(one.statusCode).toBe(404);
  });

  it('KYC : réservé aux admins ; verrou optimiste ; approbation via approve_practitioner_kyc()', async () => {
    const forbidden = await app.inject({ method: 'GET', url: '/api/admin/kyc/queue', headers: auth('patient') });
    expect(forbidden.statusCode).toBe(403);
    const queue = await app.inject({ method: 'GET', url: '/api/admin/kyc/queue', headers: auth('admin') });
    expect(queue.statusCode).toBe(200);
    expect(queue.json().some((p: { id: string }) => p.id === practitionerId)).toBe(true);

    const stale = await app.inject({ method: 'POST', url: `/api/admin/kyc/${practitionerId}/decision`, headers: auth('admin'), payload: { status: 'approved', expectedCurrentStatus: 'incomplete' } });
    expect(stale.statusCode).toBe(409);
    const noComment = await app.inject({ method: 'POST', url: `/api/admin/kyc/${practitionerId}/decision`, headers: auth('admin'), payload: { status: 'rejected' } });
    expect(noComment.statusCode).toBe(400);

    const approved = await app.inject({ method: 'POST', url: `/api/admin/kyc/${practitionerId}/decision`, headers: auth('admin'), payload: { status: 'approved', expectedCurrentStatus: 'pending' } });
    expect(approved.statusCode).toBe(200);
    expect(approved.json()).toMatchObject({ status: 'approved', emailSent: true, smsSent: true });

    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth('practitioner') });
    expect(me.json().practitioner).toMatchObject({ kycStatus: 'approved', canAcceptMissions: true });
    const row = await db.db.selectFrom('practitioners').select(['kyc_reviewed_by', 'kyc_validated_at']).where('id', '=', practitionerId).executeTakeFirstOrThrow();
    expect(row.kyc_reviewed_by).toBe(userIds['admin']);
    expect(row.kyc_validated_at).not.toBeNull();
    const notif = await db.db.selectFrom('notifications').select('title').where('user_id', '=', userIds['practitioner']).where('type', '=', 'kyc').executeTakeFirst();
    expect(notif?.title).toBe('Compte activé');
  });

  it('photo verrouillée après validation KYC : refus de l’API sur /profile et /practitioners/me (document 15 §101)', async () => {
    const current = await db.db.selectFrom('practitioners').select('image').where('id', '=', practitionerId).executeTakeFirstOrThrow();
    const nouvelle = `avatars/${userIds['practitioner']}/autre-photo.jpg`;
    const viaProfil = await app.inject({ method: 'PATCH', url: '/api/profile', headers: auth('practitioner'), payload: { avatarUrl: nouvelle } });
    expect(viaProfil.statusCode).toBe(403);
    const viaFiche = await app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner'), payload: { image: nouvelle } });
    expect(viaFiche.statusCode).toBe(403);
    if (current.image) {
      const effacement = await app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner'), payload: { image: null } });
      expect(effacement.statusCode).toBe(403);
    }
    const after = await db.db.selectFrom('practitioners').select('image').where('id', '=', practitionerId).executeTakeFirstOrThrow();
    expect(after.image).toBe(current.image);
    const profil = await db.db.selectFrom('profiles').select('avatar_url').where('id', '=', userIds['practitioner']).executeTakeFirstOrThrow();
    expect(profil.avatar_url).not.toBe(nouvelle);
    // Le reste du profil reste modifiable, et renvoyer la photo actuelle est accepté.
    expect((await app.inject({ method: 'PATCH', url: '/api/profile', headers: auth('practitioner'), payload: { fullName: 'Praticien Validé' } })).statusCode).toBe(200);
    if (current.image) expect((await app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner'), payload: { image: current.image } })).statusCode).toBe(200);
    // Dossier non validé (coach en attente) : la photo se change normalement.
    const coachPhoto = `avatars/${userIds['coach']}/photo.jpg`;
    const coach = await app.inject({ method: 'PATCH', url: '/api/profile', headers: auth('coach'), payload: { avatarUrl: coachPhoto } });
    expect(coach.statusCode).toBe(200);
    const coachRow = await db.db.selectFrom('practitioners').select('image').where('user_id', '=', userIds['coach']).executeTakeFirst();
    if (coachRow) expect(coachRow.image).toBe(coachPhoto);
  });

  it('qualifications verrouillées après validation KYC, informations d’exercice libres ; nouveau justificatif (via le support) = réouverture (document 15 §102)', async () => {
    const patch = (payload: object) => app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner'), payload });
    const before = await db.db.selectFrom('practitioners').select(['specialty', 'license_number', 'diplomas', 'certifications']).where('id', '=', practitionerId).executeTakeFirstOrThrow();
    expect((await patch({ licenseNumber: 'AUTRE-NUMERO-1' })).statusCode).toBe(403);
    expect((await patch({ diplomas: ['Diplôme ajouté sans justificatif'] })).statusCode).toBe(403);
    expect((await patch({ certifications: ['Certification ajoutée'] })).statusCode).toBe(403);
    expect((await patch({ specialty: 'Autre spécialité' })).statusCode).toBe(403);
    const after = await db.db.selectFrom('practitioners').select(['specialty', 'license_number', 'diplomas', 'certifications']).where('id', '=', practitionerId).executeTakeFirstOrThrow();
    expect(after).toEqual(before);

    // Le formulaire renvoie les qualifications inchangées avec les informations d'exercice modifiées.
    const exercice = await patch({
      bio: 'Visites à domicile le week-end',
      languages: ['Français', 'Fon'],
      yearsExperience: 12,
      interventionRadius: 25,
      communesServed: ['Cotonou', 'Abomey-Calavi'],
      licenseNumber: before.license_number,
      diplomas: before.diplomas ?? [],
    });
    expect(exercice.statusCode).toBe(200);
    expect(exercice.json()).toMatchObject({ bio: 'Visites à domicile le week-end', intervention_radius: 25, communes_served: ['Cotonou', 'Abomey-Calavi'] });

    // Nouveau justificatif : dossier en vérification, qualifications modifiables, puis nouvelle validation.
    const docs = await app.inject({ method: 'PUT', url: '/api/practitioners/me/documents', headers: auth('practitioner'), payload: { licenseDocumentUrl: `documents/${userIds['practitioner']}/3-licence.pdf` } });
    expect(docs.json()).toMatchObject({ kyc_status: 'pending' });
    expect((await patch({ licenseNumber: 'NOUVEAU-NUMERO-2' })).statusCode).toBe(200);
    const again = await app.inject({ method: 'POST', url: `/api/admin/kyc/${practitionerId}/decision`, headers: auth('admin'), payload: { status: 'approved', expectedCurrentStatus: 'pending' } });
    expect(again.statusCode).toBe(200);
    expect((await patch({ licenseNumber: 'ENCORE-UN-AUTRE' })).statusCode).toBe(403);
  });

  it('la note revient en nombre, pas en chaîne (numeric rendu par node-postgres)', async () => {
    // practitioners.rating est un numeric : node-postgres le rend en chaîne, et types.ts le
    // déclare ainsi en lecture. Le front affiche practitioner.rating.toFixed(1) ; laissée en
    // chaîne, la note levait « rating.toFixed is not a function » et vidait la page de recherche.
    const liste = await app.inject({ method: 'GET', url: '/api/practitioners?type=medecin' });
    const dansLaListe = liste.json().find((p: { id: string }) => p.id === practitionerId);
    expect(typeof dansLaListe.rating).toBe('number');

    const fiche = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}` });
    expect(fiche.statusCode).toBe(200);
    expect(typeof fiche.json().rating).toBe('number');
  });

  it('disponibilités, exceptions et tarifs : CRUD, chevauchement 409, réservé aux praticiens', async () => {
    const notPractitioner = await app.inject({ method: 'POST', url: '/api/practitioners/me/availability', headers: auth('patient'), payload: { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' } });
    expect(notPractitioner.statusCode).toBe(403);
    const slot = await app.inject({ method: 'POST', url: '/api/practitioners/me/availability', headers: auth('practitioner'), payload: { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' } });
    expect(slot.statusCode).toBe(201);
    const overlap = await app.inject({ method: 'POST', url: '/api/practitioners/me/availability', headers: auth('practitioner'), payload: { dayOfWeek: 1, startTime: '11:00', endTime: '13:00' } });
    expect(overlap.statusCode).toBe(409);
    const upd = await app.inject({ method: 'PATCH', url: `/api/practitioners/me/availability/${slot.json().id}`, headers: auth('practitioner'), payload: { endTime: '13:00' } });
    expect(upd.json().end_time).toBe('13:00:00');
    const pub = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/availability` });
    expect(pub.json().length).toBe(1);

    const exc = await app.inject({ method: 'POST', url: '/api/practitioners/me/exceptions', headers: auth('practitioner'), payload: { date: '2030-01-07', reason: 'Congé', isAvailable: false } });
    expect(exc.statusCode).toBe(201);
    const rate = await app.inject({ method: 'POST', url: '/api/practitioners/me/rates', headers: auth('practitioner'), payload: { serviceType: 'consultation', basePrice: 15000 } });
    expect(rate.statusCode).toBe(201);
    const rates = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/rates` });
    expect(rates.json()[0]).toMatchObject({ service_type: 'consultation', base_price: 15000, duration_minutes: 60 });
  });

  it('modification d’un créneau : fin après début et aucun chevauchement, comme à l’ajout (document 15 §73)', async () => {
    const post = (payload: object) => app.inject({ method: 'POST', url: '/api/practitioners/me/availability', headers: auth('practitioner'), payload });
    const patch = (id: string, payload: object) => app.inject({ method: 'PATCH', url: `/api/practitioners/me/availability/${id}`, headers: auth('practitioner'), payload });
    const morning = await post({ dayOfWeek: 5, startTime: '08:00', endTime: '10:00' });
    const afternoon = await post({ dayOfWeek: 5, startTime: '14:00', endTime: '16:00' });
    expect([morning.statusCode, afternoon.statusCode]).toEqual([201, 201]);
    const ids = [morning.json().id as string, afternoon.json().id as string];
    try {
      // Fin avant le début : une seule heure envoyée (comparée à l'heure enregistrée) ou les deux.
      const endBeforeStart = await patch(ids[1], { endTime: '13:00' });
      expect(endBeforeStart.statusCode).toBe(400);
      expect(endBeforeStart.json().message).toBe("L'heure de fin doit être après l'heure de début");
      expect((await patch(ids[1], { startTime: '16:00' })).statusCode).toBe(400);
      expect((await patch(ids[1], { startTime: '15:00', endTime: '15:00' })).statusCode).toBe(400);
      // Chevauchement avec l'autre créneau du jour : 409, rien d'écrit.
      const overlap = await patch(ids[0], { endTime: '15:00' });
      expect(overlap.statusCode).toBe(409);
      expect(overlap.json().message).toBe('Ce créneau chevauche une disponibilité existante');
      const after = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/availability` });
      const friday = after.json().filter((a: { day_of_week: number }) => a.day_of_week === 5);
      expect(friday.map((a: { start_time: string; end_time: string }) => `${a.start_time}-${a.end_time}`)).toEqual(['08:00:00-10:00:00', '14:00:00-16:00:00']);
      // Le créneau ne se compare pas à lui-même ; les créneaux qui se touchent restent permis.
      const extended = await patch(ids[0], { startTime: '07:00', endTime: '14:00' });
      expect(extended.statusCode).toBe(200);
      expect(extended.json()).toMatchObject({ start_time: '07:00:00', end_time: '14:00:00' });
    } finally {
      for (const id of ids) await app.inject({ method: 'DELETE', url: `/api/practitioners/me/availability/${id}`, headers: auth('practitioner') });
    }
  });

  it('ajouts simultanés de créneaux qui se chevauchent : un seul est enregistré (document 15 §73)', async () => {
    const payloads = ['09:00-11:00', '10:00-12:00', '09:30-10:30', '08:00-10:15'].map((range) => {
      const [startTime, endTime] = range.split('-');
      return { dayOfWeek: 6, startTime, endTime };
    });
    const responses = await Promise.all(
      payloads.map((payload) => app.inject({ method: 'POST', url: '/api/practitioners/me/availability', headers: auth('practitioner'), payload })),
    );
    try {
      expect(responses.map((r) => r.statusCode).sort()).toEqual([201, 409, 409, 409]);
      const rows = await db.db.selectFrom('practitioner_availability').select('id').where('practitioner_id', '=', practitionerId).where('day_of_week', '=', 6).execute();
      expect(rows).toHaveLength(1);
    } finally {
      await db.db.deleteFrom('practitioner_availability').where('practitioner_id', '=', practitionerId).where('day_of_week', '=', 6).execute();
    }
  });

  it('une seule exception par date, y compris en simultané ; la date se libère à la suppression (document 15 §74)', async () => {
    const post = (payload: object) => app.inject({ method: 'POST', url: '/api/practitioners/me/exceptions', headers: auth('practitioner'), payload });
    const del = (id: string) => app.inject({ method: 'DELETE', url: `/api/practitioners/me/exceptions/${id}`, headers: auth('practitioner') });
    const rows = (date: string) => db.db.selectFrom('practitioner_exceptions').select('id').where('practitioner_id', '=', practitionerId).where('date', '=', date).execute();
    try {
      const first = await post({ date: '2033-02-14', reason: 'Congé', isAvailable: false });
      expect(first.statusCode).toBe(201);
      // Une exception contraire le même jour : refusée, la première reste seule.
      const contrary = await post({ date: '2033-02-14', isAvailable: true });
      expect(contrary.statusCode).toBe(409);
      expect(contrary.json().message).toBe('Une exception existe déjà pour cette date : supprimez-la avant d’en ajouter une autre');
      expect(await rows('2033-02-14')).toHaveLength(1);
      // Après suppression, la date accepte une nouvelle exception.
      expect((await del(first.json().id)).statusCode).toBe(200);
      expect((await post({ date: '2033-02-14', isAvailable: true })).statusCode).toBe(201);

      const simultaneous = await Promise.all([false, true, false, true].map((isAvailable) => post({ date: '2033-02-15', isAvailable })));
      expect(simultaneous.map((r) => r.statusCode).sort()).toEqual([201, 409, 409, 409]);
      expect(await rows('2033-02-15')).toHaveLength(1);
    } finally {
      await db.db.deleteFrom('practitioner_exceptions').where('practitioner_id', '=', practitionerId).where('date', 'in', ['2033-02-14', '2033-02-15']).execute();
    }
  });

  it('un seul tarif par type de service, à l’ajout, à la modification et en simultané (document 15 §76)', async () => {
    const post = (payload: object) => app.inject({ method: 'POST', url: '/api/practitioners/me/rates', headers: auth('practitioner'), payload });
    const patch = (id: string, payload: object) => app.inject({ method: 'PATCH', url: `/api/practitioners/me/rates/${id}`, headers: auth('practitioner'), payload });
    const count = async (serviceType: string) => (await db.db.selectFrom('practitioner_rates').select('id').where('practitioner_id', '=', practitionerId).where('service_type', '=', serviceType).execute()).length;
    try {
      const home = await post({ serviceType: 'consultation_domicile', basePrice: 15000, durationMinutes: 60 });
      const office = await post({ serviceType: 'consultation_cabinet', basePrice: 10000, durationMinutes: 45 });
      expect([home.statusCode, office.statusCode]).toEqual([201, 201]);
      // Second tarif pour le même service : refusé, le premier reste seul.
      const duplicate = await post({ serviceType: 'consultation_domicile', basePrice: 9000, durationMinutes: 30 });
      expect(duplicate.statusCode).toBe(409);
      expect(duplicate.json().message).toBe('Un tarif existe déjà pour ce service : modifiez-le plutôt que d’en ajouter un autre');
      expect(await count('consultation_domicile')).toBe(1);
      // Changer le service d'un tarif pour un service déjà tarifé : refusé, rien n'est modifié.
      const renamed = await patch(office.json().id, { serviceType: 'consultation_domicile' });
      expect(renamed.statusCode).toBe(409);
      expect(await count('consultation_cabinet')).toBe(1);
      // Modifier son propre tarif (même service) reste permis.
      const repriced = await patch(home.json().id, { serviceType: 'consultation_domicile', basePrice: 16000 });
      expect(repriced.statusCode).toBe(200);
      expect(repriced.json().base_price).toBe(16000);

      const simultaneous = await Promise.all([5000, 6000, 7000, 8000].map((basePrice) => post({ serviceType: 'seance_evaluation', basePrice, durationMinutes: 30 })));
      expect(simultaneous.map((r) => r.statusCode).sort()).toEqual([201, 409, 409, 409]);
      expect(await count('seance_evaluation')).toBe(1);
    } finally {
      await db.db.deleteFrom('practitioner_rates').where('practitioner_id', '=', practitionerId).where('service_type', 'in', ['consultation_domicile', 'consultation_cabinet', 'seance_evaluation']).execute();
    }
  });

  it('recherche de praticien disponible (distance + créneau + exception)', async () => {
    // Il faut être en ligne (PATCH /me) : 2030-01-07 est un lundi (dayOfWeek 1).
    await app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner'), payload: { isOnline: true, available: true } });
    const listed = await app.inject({ method: 'GET', url: '/api/practitioners?type=medecin&onlineOnly=true' });
    expect(listed.json().some((p: { id: string }) => p.id === practitionerId)).toBe(true);
    // Coordonnées : absentes en anonyme, arrondies à 3 décimales pour un utilisateur connecté.
    expect(listed.json().find((p: { id: string }) => p.id === practitionerId)).not.toHaveProperty('latitude');
    const authed = await app.inject({ method: 'GET', url: '/api/practitioners?type=medecin&onlineOnly=true', headers: auth('patient') });
    const listedForUser = authed.json().find((p: { id: string }) => p.id === practitionerId);
    expect(listedForUser).toMatchObject({ latitude: 6.37, longitude: 2.391 });
    // Document 15 §90 : `onlineOnly=false` ne filtre pas (lu « vrai » par l'ancien schéma).
    await app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner'), payload: { isOnline: false } });
    const ids = async (url: string) => (await app.inject({ method: 'GET', url })).json().map((p: { id: string }) => p.id);
    expect(await ids('/api/practitioners?type=medecin&onlineOnly=true')).not.toContain(practitionerId);
    expect(await ids('/api/practitioners?type=medecin&onlineOnly=false')).toContain(practitionerId);
    expect((await app.inject({ method: 'GET', url: '/api/practitioners?onlineOnly=1' })).statusCode).toBe(400);
    await app.inject({ method: 'PATCH', url: '/api/practitioners/me', headers: auth('practitioner'), payload: { isOnline: true } });

    // Recherche par distance : réservée aux comptes connectés, rayon entier, distance au demi-kilomètre.
    const anonymous = await app.inject({ method: 'GET', url: '/api/practitioners/available?type=medecin&latitude=6.37&longitude=2.39&date=2030-01-14&time=09:30&radiusKm=10' });
    expect(anonymous.statusCode).toBe(401);
    const decimalRadius = await app.inject({ method: 'GET', url: '/api/practitioners/available?type=medecin&latitude=6.37&longitude=2.39&date=2030-01-14&time=09:30&radiusKm=1.37', headers: auth('patient') });
    expect(decimalRadius.statusCode).toBe(400);
    const ok = await app.inject({ method: 'GET', url: '/api/practitioners/available?type=medecin&latitude=6.37&longitude=2.39&date=2030-01-14&time=09:30&radiusKm=10', headers: auth('patient') });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().found).toBe(true);
    // D'autres praticiens de test peuvent partager les mêmes coordonnées : on vérifie le nôtre.
    const mine = ok.json().practitioners.find((p: { id: string }) => p.id === practitionerId);
    expect(mine).toMatchObject({ isAvailableAt: true, hasException: false });
    expect(typeof mine.rating).toBe('number');
    expect(mine.distanceKm).toBe(0.5);
    expect(mine.latitude).toBeUndefined();

    const outsideSlot = await app.inject({ method: 'GET', url: '/api/practitioners/available?type=medecin&latitude=6.37&longitude=2.39&date=2030-01-14&time=15:00', headers: auth('patient') });
    expect(outsideSlot.json().practitioners.find((p: { id: string }) => p.id === practitionerId)).toMatchObject({ isAvailableAt: false });
    const exceptionDay = await app.inject({ method: 'GET', url: '/api/practitioners/available?type=medecin&latitude=6.37&longitude=2.39&date=2030-01-07&time=09:30', headers: auth('patient') });
    expect(exceptionDay.json().practitioners.find((p: { id: string }) => p.id === practitionerId)).toMatchObject({ isAvailableAt: false, hasException: true });
    const farAway = await app.inject({ method: 'GET', url: '/api/practitioners/available?type=medecin&latitude=9.30&longitude=2.31&date=2030-01-14&time=09:30&radiusKm=10', headers: auth('patient') });
    expect(farAway.json().practitioners.length).toBe(0);
  });

  it('nouveau document KYC : dossier repassé en attente, administrateurs notifiés ; configuration publique ; tentatives de paiement', async () => {
    const forbidden = await app.inject({ method: 'PUT', url: '/api/practitioners/me/documents', headers: auth('patient'), payload: { idDocumentUrl: `documents/${userIds['patient']}/1-id.pdf` } });
    expect(forbidden.statusCode).toBe(404);
    const empty = await app.inject({ method: 'PUT', url: '/api/practitioners/me/documents', headers: auth('practitioner'), payload: {} });
    expect(empty.statusCode).toBe(400);
    const updated = await app.inject({ method: 'PUT', url: '/api/practitioners/me/documents', headers: auth('practitioner'), payload: { licenseDocumentUrl: `documents/${userIds['practitioner']}/2-licence.pdf` } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({ kyc_status: 'pending', license_document_url: `documents/${userIds['practitioner']}/2-licence.pdf` });
    const adminNotif = await db.db.selectFrom('notifications').select('title').where('user_id', '=', userIds['admin']).where('title', '=', 'Documents KYC mis à jour').executeTakeFirst();
    expect(adminNotif).toBeTruthy();
    const config = await app.inject({ method: 'GET', url: '/api/config/public' });
    expect(config.statusCode).toBe(200);
    expect(config.json()).toMatchObject({ features: expect.any(Object) });
    // Jeton Mapbox : public (pk.) ou null, jamais un jeton secret.
    const { mapboxToken } = config.json() as { mapboxToken: unknown };
    expect(mapboxToken === null || (typeof mapboxToken === 'string' && mapboxToken.startsWith('pk.'))).toBe(true);
    const attempts = await app.inject({ method: 'GET', url: '/api/payments/attempts', headers: auth('patient') });
    expect(attempts.statusCode).toBe(200);
    expect(attempts.json()).toEqual([]);
  });

  it('planning : exceptions publiques filtrées par date, modification et suppressions limitées au praticien propriétaire', async () => {
    // Un second praticien (créé directement) ne doit atteindre aucune ligne du premier.
    await db.runAs({ role: 'service_role' }, (trx) => trx.insertInto('practitioners').values({ user_id: userIds['coach'], name: 'Coach Planning', specialty: 'Fitness' }).execute());
    const slot = await app.inject({ method: 'POST', url: '/api/practitioners/me/availability', headers: auth('practitioner'), payload: { dayOfWeek: 3, startTime: '14:00', endTime: '16:00' } });
    const exc = await app.inject({ method: 'POST', url: '/api/practitioners/me/exceptions', headers: auth('practitioner'), payload: { date: '2031-03-10', reason: 'Formation', isAvailable: false } });
    const rate = await app.inject({ method: 'POST', url: '/api/practitioners/me/rates', headers: auth('practitioner'), payload: { serviceType: 'visite', basePrice: 20000 } });
    expect([slot.statusCode, exc.statusCode, rate.statusCode]).toEqual([201, 201, 201]);

    const all = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/exceptions` });
    expect(all.statusCode).toBe(200);
    expect(all.json().map((e: { date: string }) => e.date)).toEqual(expect.arrayContaining(['2030-01-07', '2031-03-10']));
    const later = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/exceptions?from=2031-01-01` });
    expect(later.json()).toEqual([expect.objectContaining({ id: exc.json().id, date: '2031-03-10', is_available: false })]);
    const ignoredFilter = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/exceptions?from=demain` });
    expect(ignoredFilter.json()).toHaveLength(all.json().length);
    expect((await app.inject({ method: 'GET', url: '/api/practitioners/pas-un-uuid/exceptions' })).statusCode).toBe(400);

    expect((await app.inject({ method: 'PATCH', url: `/api/practitioners/me/rates/${rate.json().id}`, headers: auth('patient'), payload: { basePrice: 2000 } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'PATCH', url: `/api/practitioners/me/rates/${rate.json().id}`, headers: auth('coach'), payload: { basePrice: 2000 } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PATCH', url: `/api/practitioners/me/rates/${rate.json().id}`, headers: auth('practitioner'), payload: { basePrice: -5 } })).statusCode).toBe(400);
    const updated = await app.inject({ method: 'PATCH', url: `/api/practitioners/me/rates/${rate.json().id}`, headers: auth('practitioner'), payload: { basePrice: 25000, durationMinutes: 45 } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({ id: rate.json().id, service_type: 'visite', base_price: 25000, duration_minutes: 45 });

    for (const [kind, id] of [['availability', slot.json().id], ['exceptions', exc.json().id], ['rates', rate.json().id]] as const) {
      expect((await app.inject({ method: 'DELETE', url: `/api/practitioners/me/${kind}/${id}` })).statusCode).toBe(401);
      expect((await app.inject({ method: 'DELETE', url: `/api/practitioners/me/${kind}/${id}`, headers: auth('patient') })).statusCode).toBe(403);
      expect((await app.inject({ method: 'DELETE', url: `/api/practitioners/me/${kind}/${id}`, headers: auth('coach') })).statusCode).toBe(404);
      const removed = await app.inject({ method: 'DELETE', url: `/api/practitioners/me/${kind}/${id}`, headers: auth('practitioner') });
      expect(removed.statusCode).toBe(200);
      expect(removed.json()).toEqual({ deleted: true });
      expect((await app.inject({ method: 'DELETE', url: `/api/practitioners/me/${kind}/${id}`, headers: auth('practitioner') })).statusCode).toBe(404);
    }
    const availability = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/availability` });
    expect(availability.json().some((a: { id: string }) => a.id === slot.json().id)).toBe(false);
    const rates = await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/rates` });
    expect(rates.json().some((r: { id: string }) => r.id === rate.json().id)).toBe(false);
    expect((await app.inject({ method: 'GET', url: `/api/practitioners/${practitionerId}/exceptions?from=2031-01-01` })).json()).toEqual([]);
  });

  it('exceptions publiques : le motif n’est visible que du praticien propriétaire', async () => {
    const exc = await app.inject({ method: 'POST', url: '/api/practitioners/me/exceptions', headers: auth('practitioner'), payload: { date: '2032-05-04', reason: 'Hospitalisation', isAvailable: false } });
    expect(exc.statusCode).toBe(201);
    expect(exc.json().reason).toBe('Hospitalisation');
    const url = `/api/practitioners/${practitionerId}/exceptions?from=2032-01-01`;
    const find = (res: { json: () => { id: string; reason: string | null; date: string; is_available: boolean }[] }) => res.json().find((e) => e.id === exc.json().id);
    for (const headers of [undefined, auth('patient'), auth('coach'), auth('admin'), { authorization: 'Bearer jeton-invalide' }]) {
      const res = await app.inject({ method: 'GET', url, headers });
      expect(res.statusCode).toBe(200);
      expect(find(res)).toMatchObject({ date: '2032-05-04', is_available: false, reason: null });
    }
    const own = await app.inject({ method: 'GET', url, headers: auth('practitioner') });
    expect(find(own)).toMatchObject({ date: '2032-05-04', reason: 'Hospitalisation' });
    expect((await app.inject({ method: 'DELETE', url: `/api/practitioners/me/exceptions/${exc.json().id}`, headers: auth('practitioner') })).statusCode).toBe(200);
  });
});

