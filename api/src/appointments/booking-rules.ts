import { sql, type Transaction } from 'kysely';
import type { AppointmentStatus, DB } from '../database/types';

/**
 * Règles de créneau des rendez-vous à domicile (document 15 §103).
 *
 * - Un rendez-vous tient entièrement dans une plage de disponibilité du praticien : début ET fin
 *   (début + durée) dans la même plage hebdomadaire active du jour.
 * - Exception du jour : « indisponible » ferme la journée ; « disponible » un jour sans plage
 *   hebdomadaire ouvre la journée type `EXCEPTION_DAY_WINDOW` (même règle que la recherche, qui la
 *   tenait pour disponible toute la journée).
 * - Deux rendez-vous d'un même praticien ne se chevauchent pas. Bloquent le créneau dès la demande :
 *   `SLOT_BLOCKING_STATUSES` (en attente de réponse, de paiement, confirmé, en cours). Une consultation
 *   terminée, annulée ou refusée le libère.
 * - « Aujourd'hui » et « déjà passé » s'apprécient à l'heure du Bénin, quel que soit le fuseau du serveur.
 * - Les créneaux proposés partent du début de chaque plage, toutes les `SLOT_STEP_MINUTES`.
 */
export const BOOKING_TIME_ZONE = 'Africa/Porto-Novo';
export const SLOT_STEP_MINUTES = 30;
export const EXCEPTION_DAY_WINDOW = { start: '08:00', end: '18:00' } as const;
export const SLOT_BLOCKING_STATUSES: AppointmentStatus[] = ['awaiting_practitioner', 'pending_payment', 'pending', 'confirmed', 'in-progress'];

export const SLOT_OUTSIDE_MESSAGE = "Ce créneau n'est pas dans les disponibilités du praticien (durée comprise). Choisissez un autre horaire.";
export const SLOT_TAKEN_MESSAGE = 'Ce créneau vient d’être réservé ou chevauche un autre rendez-vous du praticien. Choisissez un autre horaire.';
export const SLOT_PAST_MESSAGE = "L'heure du rendez-vous est déjà passée. Veuillez choisir un créneau ultérieur.";
export const DATE_PAST_MESSAGE = 'La date du rendez-vous est déjà passée';

export interface Window { start: number; end: number }
export interface WeeklySlot { start_time: string; end_time: string; is_active: boolean | null }
export interface DayException { is_available: boolean | null }
export type SlotProblem = 'past' | 'outside' | 'taken';
export type DayClosedReason = 'past_day' | 'day_off' | 'no_availability';

/** « 08:30 » ou « 08:30:00 » → minutes depuis minuit. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function fromMinutes(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Jour de la semaine (0 = dimanche) d'une date AAAA-MM-JJ, indépendant du fuseau. */
export function dayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Date AAAA-MM-JJ et minute courantes au Bénin. */
export function beninNow(now: Date = new Date()): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: BOOKING_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Plages ouvertes du jour : exception d'abord, puis plages hebdomadaires actives. */
export function dayWindows(weekly: WeeklySlot[], exception: DayException | undefined): Window[] {
  if (exception && !exception.is_available) return [];
  const windows = weekly
    .filter((w) => w.is_active !== false)
    .map((w) => ({ start: toMinutes(w.start_time), end: toMinutes(w.end_time) }))
    .sort((a, b) => a.start - b.start);
  if (windows.length === 0 && exception?.is_available) return [{ start: toMinutes(EXCEPTION_DAY_WINDOW.start), end: toMinutes(EXCEPTION_DAY_WINDOW.end) }];
  return windows;
}

const overlaps = (start: number, end: number, busy: Window[]) => busy.some((b) => start < b.end && b.start < end);

/** Premier écart d'une demande aux règles (null = réservable). `notBefore` : minute courante si la date est aujourd'hui. */
export function checkSlot(input: { windows: Window[]; busy: Window[]; start: number; duration: number; notBefore?: number; ignoreWindows?: boolean }): SlotProblem | null {
  const end = input.start + input.duration;
  if (input.notBefore !== undefined && input.start < input.notBefore) return 'past';
  if (!input.ignoreWindows && !input.windows.some((w) => input.start >= w.start && end <= w.end)) return 'outside';
  if (overlaps(input.start, end, input.busy)) return 'taken';
  return null;
}

/** Heures de début libres, au pas de `SLOT_STEP_MINUTES` depuis le début de chaque plage. */
export function freeSlots(input: { windows: Window[]; busy: Window[]; duration: number; notBefore?: number }): string[] {
  const slots: string[] = [];
  for (const w of input.windows) {
    for (let start = w.start; start + input.duration <= w.end; start += SLOT_STEP_MINUTES) {
      if (checkSlot({ ...input, start }) === null) slots.push(fromMinutes(start));
    }
  }
  return [...new Set(slots)].sort();
}

/** Sérialise les réservations d'un praticien : le contrôle de chevauchement reste vrai jusqu'au COMMIT. */
export async function lockPractitionerBookings(trx: Transaction<DB>, practitionerId: string): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtextextended(${`appointments:practitioner:${practitionerId}`}, 0))`.execute(trx);
}

/** Plages du jour et rendez-vous qui occupent déjà le praticien ce jour-là. */
export async function loadPractitionerDay(trx: Transaction<DB>, practitionerId: string, date: string, excludeAppointmentId?: string): Promise<{ windows: Window[]; busy: Window[] }> {
  let busyQuery = trx
    .selectFrom('appointments')
    .select(['time', 'duration'])
    .where('practitioner_id', '=', practitionerId)
    .where(sql<string>`date::text`, '=', date)
    .where('status', 'in', SLOT_BLOCKING_STATUSES);
  if (excludeAppointmentId) busyQuery = busyQuery.where('id', '!=', excludeAppointmentId);
  const [weekly, exception, booked] = await Promise.all([
    trx.selectFrom('practitioner_availability').select(['start_time', 'end_time', 'is_active']).where('practitioner_id', '=', practitionerId).where('day_of_week', '=', dayOfWeek(date)).execute(),
    trx.selectFrom('practitioner_exceptions').select('is_available').where('practitioner_id', '=', practitionerId).where(sql<string>`date::text`, '=', date).executeTakeFirst(),
    busyQuery.execute(),
  ]);
  return {
    windows: dayWindows(weekly, exception),
    busy: booked.map((b) => ({ start: toMinutes(b.time), end: toMinutes(b.time) + (b.duration || 60) })),
  };
}

/** Minute en deçà de laquelle un créneau est passé (date du jour au Bénin), sinon undefined ; 'past_day' pour une date passée. */
export function notBeforeFor(date: string, now: Date = new Date()): number | undefined | 'past_day' {
  const today = beninNow(now);
  if (date < today.date) return 'past_day';
  return date === today.date ? today.minutes : undefined;
}
