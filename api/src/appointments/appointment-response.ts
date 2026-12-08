/** Ordre de progression du praticien : un statut ne peut pas revenir en arrière. */
export const PRACTITIONER_STATUS_ORDER = ['assigned', 'preparing', 'en_route', 'arrived', 'in_progress'] as const;
export type PractitionerProgress = (typeof PRACTITIONER_STATUS_ORDER)[number];

/** Statuts pendant lesquels la position du praticien est partagée avec le patient. */
const SHARED_LOCATION_STATUSES = new Set(['en_route', 'arrived']);

export function practitionerStatusRank(status: string | null | undefined): number {
  return Math.max(0, PRACTITIONER_STATUS_ORDER.indexOf((status ?? 'assigned') as PractitionerProgress));
}

/** Position visible seulement pendant le trajet d'un rendez-vous actif. */
export function isPractitionerLocationShared(appointment: { status?: string | null; practitioner_status?: string | null }): boolean {
  return ['confirmed', 'in-progress'].includes(appointment.status ?? '') && SHARED_LOCATION_STATUSES.has(appointment.practitioner_status ?? '');
}

/** Colonnes de position à effacer quand le trajet est terminé (début, fin ou annulation de la visite). */
export const CLEARED_PRACTITIONER_LOCATION = { practitioner_latitude: null, practitioner_longitude: null, practitioner_last_location_update: null } as const;

type AppointmentLike = {
  patient_id: string;
  internal_notes: string | null;
  status?: string | null;
  practitioner_status?: string | null;
  practitioner_latitude?: unknown;
  practitioner_longitude?: unknown;
  practitioner_last_location_update?: unknown;
};

/**
 * La priorité patient s'applique aussi aux comptes ayant plusieurs rôles. La position du praticien
 * n'est renvoyée que pendant le trajet ; les lignes historiques qui l'ont conservée sont masquées.
 */
export function appointmentResponse<T extends AppointmentLike>(appointment: T, userId: string): T {
  const masked = isPractitionerLocationShared(appointment) || !('practitioner_latitude' in appointment)
    ? appointment
    : { ...appointment, ...CLEARED_PRACTITIONER_LOCATION };
  return masked.patient_id === userId ? { ...masked, internal_notes: null } : masked;
}
