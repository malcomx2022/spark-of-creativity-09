import { useEffect, useMemo } from 'react';
import { syncIdleHolds } from '@/lib/idle-activity';
import type { Appointment, PractitionerTrackingStatus } from '@/types/appointment';

/** Visite engagée : praticien en route, arrivé ou en consultation. */
const VISIT_TRACKING: readonly PractitionerTrackingStatus[] = ['en_route', 'arrived', 'in_progress'];

/** Rendez-vous dont la visite est en cours (confirmé ou commencé, suivi engagé). */
export function visitsInProgress(appointments: readonly Pick<Appointment, 'id' | 'status' | 'practitionerStatus'>[] | undefined): string[] {
  return (appointments ?? [])
    .filter((apt) => (apt.status === 'confirmed' || apt.status === 'in-progress') && apt.practitionerStatus !== undefined && VISIT_TRACKING.includes(apt.practitionerStatus))
    .map((apt) => apt.id)
    .sort();
}

/**
 * Document 15 §102 (lot B) : tant qu'une visite est en cours, la déconnexion pour inactivité est
 * retenue (plafond de `IDLE_HOLD_MAX_MS`) — pour le praticien ou le coach qui soigne sans toucher
 * l'écran, et pour le patient qui attend le praticien en regardant le suivi.
 * Monté au niveau du tableau de bord : changer d'onglet (rédiger le rapport) ne lève pas la retenue.
 */
export function useVisitIdleHold(appointments: readonly Pick<Appointment, 'id' | 'status' | 'practitionerStatus'>[] | undefined) {
  const ids = visitsInProgress(appointments);
  const key = ids.join(',');
  const visitIds = useMemo(() => (key ? key.split(',') : []), [key]);
  useEffect(() => {
    syncIdleHolds('visit', visitIds);
  }, [visitIds]);
  // Quitter le tableau de bord lève les retenues (la règle habituelle reprend à partir de maintenant).
  useEffect(() => () => syncIdleHolds('visit', []), []);
}
