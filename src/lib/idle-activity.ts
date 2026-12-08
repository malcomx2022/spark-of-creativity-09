/**
 * Document 15 §39 : dernière activité partagée entre les onglets.
 *
 * La session est commune à tous les onglets (`localStorage`, `session.ts`) : la déconnexion pour
 * inactivité d'un onglet laissé ouvert déconnectait aussi celui où l'utilisateur travaillait. Chaque
 * onglet publie donc l'heure de sa dernière activité ; la déconnexion n'a lieu que si aucun onglet
 * n'a été actif pendant le délai. Les autres onglets sont prévenus par l'événement `storage`.
 */
export const IDLE_ACTIVITY_KEY = 'domicares.last-activity';

let localActivity = 0;
let lastWrite = 0;

/** Heure de la dernière activité connue, tous onglets confondus (millisecondes). */
export function lastActivity(): number {
  let shared = 0;
  try {
    shared = Number(localStorage.getItem(IDLE_ACTIVITY_KEY)) || 0;
  } catch {
    // Stockage indisponible (navigation privée stricte) : l'onglet ne compte que sa propre activité.
  }
  return Math.max(shared, localActivity);
}

/** Enregistre une activité ; l'écriture partagée est limitée à une toutes les `throttleMs`. */
export function recordActivity(now = Date.now(), throttleMs = 0) {
  localActivity = Math.max(localActivity, now);
  if (throttleMs > 0 && now - lastWrite < throttleMs) return;
  lastWrite = now;
  try {
    localStorage.setItem(IDLE_ACTIVITY_KEY, String(localActivity));
  } catch {
    // Voir lastActivity.
  }
}

/** Réservé aux tests : oublie l'activité locale. */
export function resetIdleActivityForTests() {
  localActivity = 0;
  lastWrite = 0;
}
