import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { API, PASSWORD, STATE_FILE, type GuideAccount, type GuidesState } from './fixtures';

/** Client minimal de `pg` (dépendance de l'API) : les captures n'ajoutent aucune dépendance au front. */
interface PgClient {
  connect(): Promise<void>;
  query<R = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: R[] }>;
  end(): Promise<void>;
}
const { Client } = createRequire(join(process.cwd(), 'api', 'package.json'))('pg') as { Client: new (options: { connectionString: string }) => PgClient };

const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n%guides\n').toString('base64');

async function call<T>(method: string, path: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}
const post = <T>(path: string, body: unknown, token?: string) => call<T>('POST', path, body, token);
const put = <T>(path: string, body: unknown, token?: string) => call<T>('PUT', path, body, token);

type Registered = { session: { accessToken: string }; user: { id: string } };

/**
 * Date locale AAAA-MM-JJ décalée de `days` jours, hors week-end (repoussée au lundi) : les rendez-vous
 * de démonstration tombent dans les plages du lundi au vendredi (l'API les vérifie, document 15 §103).
 */
function day(days: number) {
  const d = new Date(Date.now() + days * 86_400_000);
  if (d.getDay() === 6) d.setDate(d.getDate() + 2);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Jeu de démonstration des guides : personnages et données de santé FICTIFS, créés par l'API réelle
 * (inscriptions, KYC, rendez-vous, paiements FedaPay factices, comptes rendus, avis, séances, support),
 * ce qui produit aussi les notifications et les écritures financières réelles. Le SQL ne sert qu'à
 * attribuer le rôle d'administrateur, comme dans la recette (tests/recette/global-setup.ts).
 * Prévu pour une base neuve : `npm run guides:captures` la recrée (scripts/guides/prepare-db.sh).
 */
export default async function globalSetup() {
  const email = (key: string) => `guides-${key}@domicares.test`;
  const register = (key: string, fullName: string, extra: Record<string, unknown> = {}) => post<Registered>('/auth/register', { email: email(key), password: PASSWORD, fullName, ...extra });

  const names: Record<GuideAccount, string> = {
    patient: 'Aïcha Dossou',
    patient2: 'Koffi Agbo',
    practitioner: 'Dr Mireille Adjovi',
    pendingPractitioner: 'Serge Tchibozo',
    coach: 'Fabrice Akplogan',
    admin: 'Équipe DomiCares',
  };
  const patient = await register('patient', names.patient, { phone: '+2290197000011' });
  const patient2 = await register('patient2', names.patient2, { phone: '+2290197000012' });
  const practitioner = await register('praticien', names.practitioner, { userType: 'practitioner', practitionerType: 'medecin' });
  const pending = await register('infirmier', names.pendingPractitioner, { userType: 'practitioner', practitionerType: 'infirmier' });
  const coach = await register('coach', names.coach, { userType: 'practitioner', practitionerType: 'coach_sportif' });
  const admin = await register('admin', names.admin);
  const tok = { patient: patient.session.accessToken, patient2: patient2.session.accessToken, practitioner: practitioner.session.accessToken, coach: coach.session.accessToken, admin: admin.session.accessToken };

  const db = new Client({ connectionString: process.env.GUIDES_DATABASE_URL ?? '' });
  await db.connect();
  try {
    await db.query('begin');
    await db.query("select set_config('app.user_role', 'service_role', true)");
    await db.query("insert into user_roles (user_id, role) values ($1, 'super_admin')", [admin.user.id]);
    await db.query('commit');
  } finally {
    await db.end();
  }

  // --- Praticiens : inscription professionnelle, KYC -------------------------------------------
  const doc = await post<{ practitioner: { id: string } }>('/practitioners/register', {
    profile: { fullName: names.practitioner, phone: '+2290197000021', gender: 'femme' },
    practitioner: {
      name: names.practitioner, phone: '+2290197000021', specialty: 'Médecine générale', practitionerType: 'medecin',
      address: 'Haie Vive, Cotonou', latitude: 6.3554, longitude: 2.3906, yearsExperience: 12, licenseNumber: 'ONMB-0000-DEMO',
      bio: 'Médecin généraliste, consultations à domicile pour adultes et personnes âgées : suivi des maladies chroniques, bilans et soins courants.',
      languages: ['Français', 'Fon'], communesServed: ['Cotonou', 'Abomey-Calavi'], interventionRadius: 15,
    },
    documents: { idDocument: pdf, licenseDocument: pdf },
  }, tok.practitioner);
  await post('/practitioners/register', {
    profile: { fullName: names.pendingPractitioner, phone: '+2290197000022', gender: 'homme' },
    practitioner: { name: names.pendingPractitioner, phone: '+2290197000022', specialty: 'Soins infirmiers', practitionerType: 'infirmier', address: 'Akpakpa, Cotonou', latitude: 6.364, longitude: 2.45, yearsExperience: 5 },
    documents: { idDocument: pdf, licenseDocument: pdf },
  }, pending.session.accessToken);
  const coachPr = await post<{ practitioner: { id: string } }>('/practitioners/register', {
    profile: { fullName: names.coach, phone: '+2290197000023', gender: 'homme' },
    practitioner: {
      name: names.coach, phone: '+2290197000023', specialty: 'Coaching sportif', practitionerType: 'coach_sportif',
      sessionTypes: ['Remise en forme', 'Renforcement musculaire', 'Marche active'], interventionZone: 'Cotonou et Abomey-Calavi', interventionRadius: 20,
      address: 'Fidjrossè, Cotonou', latitude: 6.3637, longitude: 2.3555, yearsExperience: 7,
      bio: 'Coach diplômé, séances individuelles et en petits groupes : reprise d’activité, renforcement et remise en forme après 50 ans.',
    },
    documents: { idDocument: pdf, diploma: pdf },
  }, tok.coach);
  // Diplômes affichés sur le profil : saisis avant la validation, car le KYC validé les verrouille
  // (api/src/practitioners/kyc-lock.ts, document 15 §102).
  await call('PATCH', '/practitioners/me', { diplomas: ['Doctorat en médecine (FSS Cotonou)'] }, tok.practitioner);
  for (const id of [doc.practitioner.id, coachPr.practitioner.id]) await post(`/admin/kyc/${id}/decision`, { status: 'approved' }, tok.admin);

  // En ligne (reçoivent des demandes).
  await call('PATCH', '/practitioners/me', { available: true, isOnline: true }, tok.practitioner);
  await call('PATCH', '/practitioners/me', { available: true, isOnline: true }, tok.coach);

  // Disponibilités hebdomadaires (lundi = 1) et une absence, coordonnées de reversement, tarifs.
  for (const dayOfWeek of [1, 2, 3, 4, 5]) {
    await post('/practitioners/me/availability', { dayOfWeek, startTime: '08:00', endTime: '12:00' }, tok.practitioner);
    await post('/practitioners/me/availability', { dayOfWeek, startTime: '15:00', endTime: '19:00' }, tok.practitioner);
  }
  await post('/practitioners/me/availability', { dayOfWeek: 6, startTime: '09:00', endTime: '13:00' }, tok.practitioner);
  await post('/practitioners/me/exceptions', { date: day(20), reason: 'Formation continue', isAvailable: false }, tok.practitioner);
  await post('/practitioners/me/rates', { serviceType: 'Consultation à domicile', basePrice: 15000, durationMinutes: 45 }, tok.practitioner);
  await put('/finance/me/payment-info', { paymentMethod: 'mtn', accountHolderName: names.practitioner, phoneNumber: '+2290196000021', verify: true }, tok.practitioner);
  for (const dayOfWeek of [1, 3, 5, 6]) await post('/practitioners/me/availability', { dayOfWeek, startTime: '06:30', endTime: '10:00' }, tok.coach);
  await put('/finance/me/payment-info', { paymentMethod: 'moov', accountHolderName: names.coach, phoneNumber: '+2290195000023', verify: true }, tok.coach);

  // --- Patiente : dossier médical, contact d'urgence, adresse, triage ----------------------------
  await put('/medical/profile', { bloodType: 'O+', allergies: 'Pénicilline', chronicDiseases: 'Hypertension artérielle (suivie)', currentMedications: 'Amlodipine 5 mg, 1 comprimé le matin', shareWithPractitioner: true }, tok.patient);
  await post('/medical/emergency-contacts', { name: 'Rachidi Dossou', phone: '+2290197000031', relationship: 'Frère' }, tok.patient);
  await post('/addresses', { label: 'Domicile', address: 'Rue 12.145, Cadjèhoun, Cotonou', city: 'Cotonou', isDefault: true, latitude: 6.3561, longitude: 2.3829 }, tok.patient);
  await post('/triage', { consciousness: 'conscious', breathing: 'normal', 'chest-pain': 'none', bleeding: 'none', 'pain-level': 'moderate', symptoms: ['fever'] }, tok.patient);

  // --- Rendez-vous : un par étape du parcours -----------------------------------------------------
  // L'acceptation du praticien crée la demande de paiement ; le webhook simulé la règle (FedaPay factice).
  const settle = (transactionId: string) => post('/admin/payments/simulate-webhook', { transactionId, status: 'approved' }, tok.admin);
  const book = (token: string, date: string, time: string, reason: string, extra: Record<string, unknown> = {}) =>
    post<{ id?: string; appointment?: { id: string } }>('/appointments', { practitionerId: doc.practitioner.id, specialty: 'Médecine générale', date, time, duration: 45, reason, address: 'Rue 12.145, Cadjèhoun, Cotonou', urgencyLevel: 'normal', ...extra }, token)
      .then((r) => r.appointment?.id ?? r.id ?? '');
  const accept = (id: string) => post<{ transactionId: string }>(`/appointments/${id}/respond`, { action: 'accept', paymentMethod: 'mtn' }, tok.practitioner);

  // 1. Consultation terminée, avec compte rendu, note de soin et avis.
  const done = await book(tok.patient, day(1), '09:00', 'Contrôle de tension et renouvellement d’ordonnance');
  await settle((await accept(done)).transactionId);
  await call('PATCH', `/appointments/${done}/practitioner-status`, { status: 'en_route' }, tok.practitioner);
  await call('PATCH', `/appointments/${done}/practitioner-status`, { status: 'arrived' }, tok.practitioner);
  await post('/consultation-reports', {
    appointmentId: done, consultationType: 'domicile', severityLevel: 'leger', consultationReason: 'Contrôle de tension et renouvellement d’ordonnance',
    clinicalFindings: 'TA 13/8 aux deux bras, pouls régulier à 72/min. Examen cardio-pulmonaire normal.',
    primaryDiagnosis: 'Hypertension artérielle équilibrée sous traitement.',
    treatmentPrescription: 'Poursuite de l’amlodipine 5 mg, 1 comprimé le matin pendant 3 mois.',
    followUpRecommendation: 'Automesure tensionnelle 3 jours avant la prochaine visite.', followUpTimeframe: '3 mois',
    shareWithDoctor: true, completeAppointment: true,
  }, tok.practitioner);
  await post('/care-notes', { appointmentId: done, subjective: 'Pas de céphalées ni de vertiges depuis la dernière visite.', objective: 'TA 13/8, poids stable.', assessment: 'HTA équilibrée.', plan: 'Renouvellement du traitement, contrôle dans 3 mois.', sharedWithPatient: true }, tok.practitioner);
  await post(`/appointments/${done}/confirm`, {}, tok.patient);
  await post('/reviews', { appointmentId: done, rating: 5, comment: 'Docteure ponctuelle, à l’écoute et très claire dans ses explications. Je recommande.' }, tok.patient);

  // 2. Rendez-vous confirmé et payé, avec une conversation.
  const confirmed = await book(tok.patient, day(3), '10:30', 'Douleurs au genou droit depuis une semaine');
  await settle((await accept(confirmed)).transactionId);
  await post(`/conversations/${confirmed}/messages`, { content: 'Bonjour Docteure, je vous confirme ma présence. Le portail est bleu, au fond de la rue.' }, tok.patient);
  await post(`/conversations/${confirmed}/messages`, { content: 'Bonjour Madame Dossou, c’est noté. Pensez à préparer vos dernières radiographies si vous en avez.' }, tok.practitioner);
  await post(`/conversations/${confirmed}/messages`, { content: 'Très bien, je les aurai. Merci !' }, tok.patient);

  // 3. Rendez-vous accepté, en attente de paiement.
  const awaitingPayment = await book(tok.patient, day(6), '16:00', 'Bilan de santé annuel');
  await accept(awaitingPayment);

  // 4. Demande en attente de réponse du praticien (patient 2) ; 5. demande d'un autre patient payée.
  await book(tok.patient2, day(4), '08:30', 'Fièvre et maux de tête depuis deux jours', { urgencyLevel: 'high' });
  const other = await book(tok.patient2, day(8), '17:00', 'Suivi diabète de type 2');
  await settle((await accept(other)).transactionId);

  // --- Coach : séances de groupe et inscription payée ---------------------------------------------
  const sessionDetails = { sessionType: 'groupe', minParticipants: 2, maxParticipants: 8, startTime: '07:00', endTime: '08:00', pricePerPerson: 10000 } as const;
  const session = await post<{ id: string }>('/group-sessions', { ...sessionDetails, sessionName: 'Remise en forme sur la plage', scheduledDate: day(5), location: 'Plage de Fidjrossè, Cotonou', description: 'Échauffement, circuit cardio et étirements. Prévoir une bouteille d’eau et une serviette.' }, tok.coach);
  await post<{ id: string }>('/group-sessions', { ...sessionDetails, sessionName: 'Renforcement musculaire', scheduledDate: day(9), startTime: '18:00', endTime: '19:00', pricePerPerson: 12000, location: 'Jardin de Mathieu, Cotonou', description: 'Séance au poids du corps, tous niveaux.' }, tok.coach);
  for (const [token, name, phone] of [[tok.patient, names.patient, '+2290166000001'], [tok.patient2, names.patient2, '+2290166000002']] as const) {
    const reg = await post<{ transactionId: string }>(`/group-sessions/${session.id}/register`, { paymentMethod: 'mtn', phoneNumber: phone, payerName: name }, token);
    await settle(reg.transactionId);
  }
  await post(`/group-sessions/${session.id}/confirm`, {}, tok.coach);

  // --- Support : une demande traitée, une ouverte -------------------------------------------------
  const ticket = await post<{ id: string }>('/support/tickets', { subject: 'Reçu de paiement', description: 'Bonjour, où puis-je télécharger le reçu de mon paiement du rendez-vous de cette semaine ?', priority: 'low' }, tok.patient);
  await call('PATCH', `/admin/support/tickets/${ticket.id}`, { status: 'resolu', response: 'Bonjour, le reçu est disponible dans l’onglet Paiements, bouton « Reçu » de la ligne concernée. Bonne journée.' }, tok.admin);
  await post('/support/tickets', { subject: 'Modifier ma zone d’intervention', description: 'Je souhaite étendre ma zone à Abomey-Calavi. Faut-il refaire une vérification ?', priority: 'medium' }, tok.practitioner);

  const state: GuidesState = {
    accounts: {
      patient: { email: email('patient'), id: patient.user.id, name: names.patient },
      patient2: { email: email('patient2'), id: patient2.user.id, name: names.patient2 },
      practitioner: { email: email('praticien'), id: practitioner.user.id, name: names.practitioner },
      pendingPractitioner: { email: email('infirmier'), id: pending.user.id, name: names.pendingPractitioner },
      coach: { email: email('coach'), id: coach.user.id, name: names.coach },
      admin: { email: email('admin'), id: admin.user.id, name: names.admin },
    },
    confirmedAppointmentId: confirmed,
  };
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}
