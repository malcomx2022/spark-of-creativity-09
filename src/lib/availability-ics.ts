/**
 * Export iCalendar (RFC 5545) du planning d'un praticien — document 15 §75.
 *
 * Sortie de `AvailabilitySection` pour être testable. Écarts corrigés par rapport à l'export d'origine :
 * - lignes terminées par CRLF et pliées à 75 octets (§3.1) ;
 * - texte échappé (`\`, `;`, `,`, retours à la ligne) : un motif saisi ne casse plus le fichier (§3.3.11) ;
 * - journée d'indisponibilité : DTEND = lendemain (DTEND exclusif, §3.6.1), et non le jour même ;
 * - dates « AAAA-MM-JJ » lues en heure locale, plus en UTC ;
 * - créneaux désactivés (`is_active = false`) non exportés, comme dans la recherche de praticien.
 */

export interface IcsAvailability {
  day_of_week: number;
  start_time: string | null;
  end_time: string | null;
  is_active?: boolean | null;
}

export interface IcsException {
  date: string;
  reason: string | null;
  is_available: boolean | null;
}

export interface AvailabilityIcsInput {
  practitionerId: string;
  practitionerName?: string | null;
  availabilities: IcsAvailability[];
  exceptions: IcsException[];
  /** Premier jour exporté (heure locale) ; aujourd'hui par défaut. */
  from?: Date;
  days?: number;
  now?: Date;
}

export interface AvailabilityIcs {
  content: string;
  eventCount: number;
  skippedSlots: number;
}

const DAYS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

/** « 2027-03-01 » → 1er mars 2027 à 00:00 locale (`new Date('2027-03-01')` serait minuit UTC). */
export function parseDateOnly(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return new Date(value);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

/** Plie une ligne à 75 octets UTF-8, sans couper un caractère (continuation : CRLF + espace). */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // la continuation commence par une espace
    if (size + bytes > limit) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

const pad = (n: number) => String(n).padStart(2, '0');
const icsDate = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const icsUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
const dayKey = (d: Date) => icsDate(d);

function parseTime(value: string | null): [number, number] | null {
  const match = value ? /^(\d{1,2}):(\d{2})/.exec(value) : null;
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours <= 23 && minutes <= 59 ? [hours, minutes] : null;
}

export function buildAvailabilityIcs(input: AvailabilityIcsInput): AvailabilityIcs {
  const days = input.days ?? 30;
  const now = input.now ?? new Date();
  const start = new Date(input.from ?? now);
  start.setHours(0, 0, 0, 0);
  const stamp = icsUtc(now);
  const summary = escapeIcsText(`Disponibilité ${input.practitionerName || 'Praticien'}`);

  const unavailableDays = new Set(input.exceptions.filter((e) => !e.is_available).map((e) => dayKey(parseDateOnly(e.date))));
  const events: string[][] = [];
  let skippedSlots = 0;
  let uid = 0;

  for (let i = 0; i < days; i += 1) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    if (unavailableDays.has(dayKey(day))) continue;
    for (const slot of input.availabilities) {
      if (slot.day_of_week !== day.getDay() || slot.is_active === false) continue;
      const begin = parseTime(slot.start_time);
      const end = parseTime(slot.end_time);
      if (!begin || !end) {
        skippedSlots += 1;
        continue;
      }
      const dtStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), begin[0], begin[1]);
      const dtEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), end[0], end[1]);
      if (dtEnd <= dtStart) {
        skippedSlots += 1;
        continue;
      }
      events.push([
        'BEGIN:VEVENT',
        `UID:${input.practitionerId}-${uid}@domicares`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${icsUtc(dtStart)}`,
        `DTEND:${icsUtc(dtEnd)}`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${escapeIcsText(`Créneau disponible pour les rendez-vous (${DAYS_FR[day.getDay()]})`)}`,
        'TRANSP:OPAQUE',
        'END:VEVENT',
      ]);
      uid += 1;
    }
  }

  for (const exception of input.exceptions) {
    if (exception.is_available) continue;
    const date = parseDateOnly(exception.date);
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    events.push([
      'BEGIN:VEVENT',
      `UID:${input.practitionerId}-exception-${uid}@domicares`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(date)}`,
      `DTEND;VALUE=DATE:${icsDate(next)}`,
      'SUMMARY:Indisponibilité',
      `DESCRIPTION:${escapeIcsText(exception.reason || 'Indisponibilité déclarée')}`,
      'TRANSP:OPAQUE',
      'END:VEVENT',
    ]);
    uid += 1;
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DomiCares//Availability//FR',
    'CALSCALE:GREGORIAN',
    ...events.flat(),
    'END:VCALENDAR',
  ];
  return { content: lines.map(foldIcsLine).join('\r\n') + '\r\n', eventCount: events.length, skippedSlots };
}
