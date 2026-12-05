import { z } from 'zod';

/** Identifiant de formation Akambi tel que reçu (UUID en pratique) : borné et sans caractère de chemin. */
export const courseIdSchema = z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, 'Identifiant de formation invalide');

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Date ISO 8601 attendue');
const nullableText = z.string().nullable();

/**
 * Valeur d'une liste fermée Akambi (type de formation, statut, devise). Akambi peut y ajouter une valeur sans changer
 * de version (réponse de décembre 2026) : la lecture accepte toute valeur bien formée, et chaque usage applique un
 * traitement par défaut aux valeurs qu'il ne connaît pas, au lieu d'écarter l'élément entier.
 */
const akambiEnumValue = z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/, 'Valeur de liste Akambi attendue (majuscules, chiffres, _)');

export const KNOWN_CURRENCIES = ['EURO', 'DOLLAR', 'FRANC_CFA'] as const;
export const KNOWN_ENROLLMENT_STATUSES = ['ENROLLED', 'IN_PROGRESS', 'COMPLETED', 'CERTIFIED', 'CANCELLED'] as const;
export type KnownCurrency = (typeof KNOWN_CURRENCIES)[number];
export type KnownEnrollmentStatus = (typeof KNOWN_ENROLLMENT_STATUSES)[number];

export const isKnownCurrency = (v: string): v is KnownCurrency => (KNOWN_CURRENCIES as readonly string[]).includes(v);
export const isKnownEnrollmentStatus = (v: string): v is KnownEnrollmentStatus => (KNOWN_ENROLLMENT_STATUSES as readonly string[]).includes(v);

/**
 * Formation telle que renvoyée par GET /courses (guide Akambi § 6.1). Toute formation qui ne la respecte
 * pas est écartée de la synchronisation (et retient le curseur) plutôt qu'enregistrée partiellement.
 * Valeurs nouvelles : type conservé tel quel, statut autre que PUBLISHED traité comme ARCHIVED (formation non
 * proposée), devise inconnue traitée comme un prix absent (le prix n'est qu'indicatif).
 */
export const akambiCourseSchema = z.object({
  id: courseIdSchema,
  title: z.string().trim().min(1),
  description: nullableText,
  type: akambiEnumValue,
  status: akambiEnumValue,
  category: z.object({ code: z.string(), title: z.string() }).nullable(),
  publicPrice: z.object({ amount: z.number().nonnegative(), currency: akambiEnumValue }).nullable(),
  moduleCount: z.number().int().nonnegative().nullable(),
  chapterCount: z.number().int().nonnegative().nullable(),
  coverImageUrl: z.string().url().nullable(),
  presentationUrl: z.string().url().nullable(),
  createdAt: isoDate.nullable(),
  updatedAt: isoDate,
});
export type AkambiCourseInput = z.infer<typeof akambiCourseSchema>;

/** Formation exposée aux praticiens DomiCares (catalogue local, formations publiées seulement). */
export interface AcademyCourseView {
  id: string;
  title: string;
  description: string | null;
  /** E_LEARNING, VISIO_CONFERENCE, PRESENTIEL, ou une valeur ajoutée depuis par Akambi (libellé générique côté front). */
  type: string;
  category: { code: string; title: string | null } | null;
  publicPrice: { amount: number; currency: 'EURO' | 'DOLLAR' | 'FRANC_CFA' } | null;
  moduleCount: number | null;
  chapterCount: number | null;
  coverImageUrl: string | null;
  presentationUrl: string | null;
  updatedAt: string;
}

const personName = z.string().trim().min(1).max(100).regex(/^[\p{L}\p{M}' .-]+$/u, 'Caractères non autorisés');

/**
 * POST /academy/enrollments. Le nom n'est transmis à Akambi qu'au premier rattachement du compte de formation
 * (il figure ensuite sur les attestations) ; absent, il est déduit du nom complet du profil DomiCares.
 */
export const enrollSchema = z.object({
  courseId: courseIdSchema,
  firstName: personName.optional(),
  lastName: personName.optional(),
}).refine((v) => (v.firstName === undefined) === (v.lastName === undefined), { message: 'Prénom et nom vont ensemble', path: ['lastName'] });
export type EnrollDto = z.infer<typeof enrollSchema>;

/**
 * Inscription renvoyée par Akambi (§ 6.3), contrôlée avant toute écriture locale. Un statut nouveau ne rend pas
 * l'inscription illisible : sa progression et ses dates sont appliquées, le statut local est conservé
 * (applyEnrollmentState). `cancelledAt` (null, ou égal à updatedAt après annulation) n'est pas lu.
 */
export const akambiEnrollmentSchema = z.object({
  id: z.string().min(1).max(128),
  externalLearnerId: z.string(),
  learnerId: z.string(),
  courseId: courseIdSchema,
  courseTitle: z.string(),
  status: akambiEnumValue,
  progress: z.number().int().min(0).max(100),
  enrolledAt: isoDate,
  startedAt: isoDate.nullable(),
  lastActivityAt: isoDate.nullable(),
  completedAt: isoDate.nullable(),
  certificateId: z.string().nullable(),
  updatedAt: isoDate,
});
export type AkambiEnrollmentInput = z.infer<typeof akambiEnrollmentSchema>;

/** Inscription exposée au praticien (identifiant local DomiCares, jamais l'identifiant Akambi). */
export interface AcademyEnrollmentView {
  id: string;
  courseId: string;
  courseTitle: string;
  status: 'PENDING' | 'ENROLLED' | 'IN_PROGRESS' | 'COMPLETED' | 'CERTIFIED' | 'CANCELLED';
  progress: number;
  enrolledAt: string | null;
  startedAt: string | null;
  lastActivityAt: string | null;
  completedAt: string | null;
  hasCertificate: boolean;
}

/** Accès au cours (§ 7) : lien à suivre immédiatement, jamais mis en cache ni stocké. */
export interface AcademyLaunchView {
  mode: 'SSO' | 'LOGIN_REQUIRED';
  url: string;
  expiresAt: string | null;
}

/** Attestation exposée au praticien : métadonnées locales et lien public de vérification (§ 6.4). */
export interface AcademyCertificateView {
  id: string;
  courseTitle: string;
  learnerName: string;
  score: { correctAnswers: number; totalQuestions: number } | null;
  completionDate: string | null;
  issuedAt: string;
  verificationUrl: string;
}

/** Lien de téléchargement du PDF (15 minutes), redemandé à Akambi à chaque clic, jamais stocké. */
export interface AcademyCertificateDownloadView {
  url: string;
  expiresAt: string | null;
}

const adminPage = { page: z.coerce.number().int().min(0).default(0), limit: z.coerce.number().int().min(1).max(100).default(50) };

export const adminEnrollmentsQuerySchema = z.object({
  status: z.enum(['PENDING', 'ENROLLED', 'IN_PROGRESS', 'COMPLETED', 'CERTIFIED', 'CANCELLED']).optional(),
  courseId: courseIdSchema.optional(),
  search: z.string().trim().max(100).optional(),
  ...adminPage,
});
export type AdminEnrollmentsQuery = z.infer<typeof adminEnrollmentsQuerySchema>;

export const adminWebhookEventsQuerySchema = z.object({
  status: z.enum(['pending', 'processed', 'ignored', 'failed']).optional(),
  type: z.string().trim().max(100).optional(),
  ...adminPage,
});
export type AdminWebhookEventsQuery = z.infer<typeof adminWebhookEventsQuerySchema>;
