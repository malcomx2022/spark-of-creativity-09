import { describe, expect, it } from 'vitest';
import { buildAvailabilityIcs, escapeIcsText, foldIcsLine, parseDateOnly } from '../availability-ics';

// Document 15 §75 : export du planning conforme RFC 5545.
const base = {
  practitionerId: 'p1',
  practitionerName: 'Dr Awa Dossou',
  // Lundi 1er mars 2027, 00:00 locale.
  from: new Date(2027, 2, 1),
  now: new Date(Date.UTC(2027, 1, 20, 10, 0, 0)),
  days: 7,
};

const unfold = (ics: string) => ics.replace(/\r\n /g, '');
const lines = (ics: string) => unfold(ics).split('\r\n');

describe('buildAvailabilityIcs', () => {
  it('termine chaque ligne par CRLF, sans LF isolé', () => {
    const { content } = buildAvailabilityIcs({ ...base, availabilities: [{ day_of_week: 1, start_time: '08:00:00', end_time: '12:00:00' }], exceptions: [] });
    expect(content.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(content.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('journée d’indisponibilité : DTEND exclusif au lendemain, y compris en fin de mois', () => {
    const { content } = buildAvailabilityIcs({ ...base, availabilities: [], exceptions: [{ date: '2027-02-28', reason: null, is_available: false }] });
    expect(lines(content)).toEqual(expect.arrayContaining(['DTSTART;VALUE=DATE:20270228', 'DTEND;VALUE=DATE:20270301', 'DESCRIPTION:Indisponibilité déclarée']));
  });

  it('échappe le motif : virgule, point-virgule, barre oblique inverse et retour à la ligne', () => {
    const { content } = buildAvailabilityIcs({
      ...base,
      availabilities: [],
      exceptions: [{ date: '2027-03-02', reason: 'Congé; formation, jour 1\nSALLE\\B\nEND:VEVENT', is_available: false }],
    });
    expect(lines(content)).toContain('DESCRIPTION:Congé\\; formation\\, jour 1\\nSALLE\\\\B\\nEND:VEVENT');
    // Le motif ne peut plus fermer l'événement : un seul END:VEVENT par événement.
    expect(lines(content).filter((l) => l === 'END:VEVENT')).toHaveLength(1);
  });

  it('plie les lignes longues à 75 octets sans couper un caractère accentué', () => {
    const { content } = buildAvailabilityIcs({
      ...base,
      practitionerName: 'Dr Éléonore Hounkpè-Adjovi, spécialiste en médecine générale et soins à domicile',
      availabilities: [{ day_of_week: 1, start_time: '08:00', end_time: '12:00' }],
      exceptions: [],
    });
    for (const line of content.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(lines(content)).toContain('SUMMARY:Disponibilité Dr Éléonore Hounkpè-Adjovi\\, spécialiste en médecine générale et soins à domicile');
  });

  it('n’exporte ni les créneaux désactivés, ni ceux d’un jour d’indisponibilité, ni un créneau dont la fin précède le début', () => {
    const { eventCount, skippedSlots, content } = buildAvailabilityIcs({
      ...base,
      availabilities: [
        { day_of_week: 1, start_time: '08:00', end_time: '12:00' }, // lundi 1er mars : jour d'indisponibilité
        { day_of_week: 2, start_time: '08:00', end_time: '12:00', is_active: false },
        { day_of_week: 3, start_time: '14:00', end_time: '13:00' },
        { day_of_week: 4, start_time: '09:00', end_time: '10:30' },
      ],
      exceptions: [{ date: '2027-03-01', reason: 'Congé', is_available: false }],
    });
    // Jeudi 4 mars (créneau) + l'indisponibilité du 1er mars.
    expect(eventCount).toBe(2);
    expect(skippedSlots).toBe(1);
    const start = new Date(2027, 2, 4, 9, 0).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    expect(lines(content)).toContain(`DTSTART:${start}`);
  });
});

describe('utilitaires', () => {
  it('parseDateOnly lit la date en heure locale', () => {
    const d = parseDateOnly('2027-03-01');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2027, 2, 1, 0]);
  });

  it('escapeIcsText et foldIcsLine', () => {
    expect(escapeIcsText('a,b;c\\d\r\ne')).toBe('a\\,b\\;c\\\\d\\ne');
    expect(foldIcsLine('x'.repeat(80))).toBe(`${'x'.repeat(75)}\r\n ${'x'.repeat(5)}`);
  });
});
