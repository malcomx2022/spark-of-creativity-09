import { beninNow, checkSlot, dayOfWeek, dayWindows, freeSlots, fromMinutes, notBeforeFor, SLOT_BLOCKING_STATUSES, toMinutes } from './booking-rules';

const w = (start: string, end: string) => ({ start: toMinutes(start), end: toMinutes(end) });
const weekly = (start: string, end: string, isActive = true) => ({ start_time: `${start}:00`, end_time: `${end}:00`, is_active: isActive });

describe('booking-rules (document 15 §103)', () => {
  it('conversions horaires et jour de semaine indépendant du fuseau', () => {
    expect(toMinutes('08:30')).toBe(510);
    expect(toMinutes('08:30:00')).toBe(510);
    expect(fromMinutes(510)).toBe('08:30');
    expect(dayOfWeek('2026-12-13')).toBe(0); // dimanche
    expect(dayOfWeek('2026-12-14')).toBe(1);
  });

  it("heure du Bénin (UTC+1) : la date change à 23:00 UTC, l'heure passée est jugée en heure locale", () => {
    expect(beninNow(new Date('2026-12-12T09:15:00Z'))).toEqual({ date: '2026-12-12', minutes: 10 * 60 + 15 });
    expect(beninNow(new Date('2026-12-12T23:30:00Z'))).toEqual({ date: '2026-12-13', minutes: 30 });
    const now = new Date('2026-12-12T09:15:00Z');
    expect(notBeforeFor('2026-12-11', now)).toBe('past_day');
    expect(notBeforeFor('2026-12-12', now)).toBe(615);
    expect(notBeforeFor('2026-12-13', now)).toBeUndefined();
  });

  it('plages du jour : congé ferme, exception disponible ouvre une journée type sans plage, plages désactivées ignorées', () => {
    const slots = [weekly('15:00', '19:00'), weekly('08:00', '12:00'), weekly('20:00', '21:00', false)];
    expect(dayWindows(slots, undefined)).toEqual([w('08:00', '12:00'), w('15:00', '19:00')]);
    expect(dayWindows(slots, { is_available: false })).toEqual([]);
    expect(dayWindows([], { is_available: true })).toEqual([w('08:00', '18:00')]);
    expect(dayWindows(slots, { is_available: true })).toEqual([w('08:00', '12:00'), w('15:00', '19:00')]);
    expect(dayWindows([], undefined)).toEqual([]);
  });

  it('un rendez-vous doit tenir entier dans une plage et ne chevaucher aucun rendez-vous', () => {
    const windows = [w('08:00', '12:00'), w('15:00', '19:00')];
    const busy = [w('09:00', '10:00')];
    expect(checkSlot({ windows, busy, start: toMinutes('08:00'), duration: 60 })).toBeNull();
    expect(checkSlot({ windows, busy, start: toMinutes('08:30'), duration: 60 })).toBe('taken');
    expect(checkSlot({ windows, busy, start: toMinutes('10:00'), duration: 60 })).toBeNull(); // bord à bord
    expect(checkSlot({ windows, busy, start: toMinutes('11:30'), duration: 60 })).toBe('outside'); // finirait à 12:30
    expect(checkSlot({ windows, busy, start: toMinutes('13:00'), duration: 30 })).toBe('outside');
    expect(checkSlot({ windows, busy, start: toMinutes('08:00'), duration: 30, notBefore: toMinutes('08:10') })).toBe('past');
    // Affectation hors créneau : plages ignorées, chevauchement toujours refusé.
    expect(checkSlot({ windows, busy, start: toMinutes('13:00'), duration: 60, ignoreWindows: true })).toBeNull();
    expect(checkSlot({ windows, busy, start: toMinutes('09:30'), duration: 30, ignoreWindows: true })).toBe('taken');
  });

  it('créneaux libres : pas de 30 min depuis le début de plage, durée comprise, pris et passés retirés', () => {
    const windows = [w('08:00', '10:00'), w('18:00', '20:30')];
    expect(freeSlots({ windows, busy: [], duration: 60 })).toEqual(['08:00', '08:30', '09:00', '18:00', '18:30', '19:00', '19:30']);
    expect(freeSlots({ windows, busy: [w('08:30', '09:15')], duration: 30 })).toEqual(['08:00', '09:30', '18:00', '18:30', '19:00', '19:30', '20:00']);
    expect(freeSlots({ windows, busy: [], duration: 45, notBefore: toMinutes('18:10') })).toEqual(['18:30', '19:00', '19:30']);
    expect(freeSlots({ windows: [w('12:30', '13:30')], busy: [], duration: 60 })).toEqual(['12:30']); // hors de l'ancienne grille fixe
  });

  it("bloquent le créneau dès la demande, jusqu'à la consultation ; terminés, annulés et refusés le libèrent", () => {
    expect(SLOT_BLOCKING_STATUSES).toEqual(expect.arrayContaining(['awaiting_practitioner', 'pending_payment', 'confirmed', 'in-progress']));
    for (const free of ['completed', 'cancelled', 'cancelled_unpaid', 'rejected', 'awaiting_confirmation']) {
      expect(SLOT_BLOCKING_STATUSES).not.toContain(free);
    }
  });
});
