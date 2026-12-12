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

/**
 * Document 15 §102 (lot B) : situations métier qui comptent comme une activité.
 *
 * Pendant une visite (praticien ou coach en route, arrivé ou en consultation) et pendant que le
 * patient attend le praticien, l'écran reste souvent sans geste : mains occupées, téléphone en
 * poche ou carte regardée sans la toucher. Une « retenue » empêche alors la déconnexion pour
 * inactivité, quel que soit l'état de la page (un téléphone verrouillé suspend les minuteurs).
 *
 * Plafond : une retenue ne vaut que `IDLE_HOLD_MAX_MS` après son début (visite oubliée, statut
 * jamais clos). Au-delà, ou dès sa levée, la règle habituelle reprend : 15 minutes comptées à
 * partir de la fin de la retenue, avec l'avertissement d'une minute.
 *
 * Les retenues sont partagées entre les onglets (`localStorage`) et effacées à la déconnexion.
 */
export const IDLE_HOLDS_KEY = 'domicares.idle-holds';
export const IDLE_HOLD_MAX_MS = 4 * 60 * 60 * 1000;
/** Événement de l'onglet courant (l'événement `storage` ne prévient que les autres onglets). */
export const IDLE_HOLDS_EVENT = 'domicares:idle-holds';

type IdleHolds = Record<string, number>;

function readHolds(): IdleHolds {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(IDLE_HOLDS_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object') return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === 'number'));
  } catch {
    return {};
  }
}

function writeHolds(holds: IdleHolds) {
  try {
    if (Object.keys(holds).length === 0) localStorage.removeItem(IDLE_HOLDS_KEY);
    else localStorage.setItem(IDLE_HOLDS_KEY, JSON.stringify(holds));
  } catch {
    // Stockage indisponible : pas de retenue, la règle habituelle s'applique.
  }
  window.dispatchEvent(new Event(IDLE_HOLDS_EVENT));
}

/**
 * Remplace les retenues d'un espace (`scope`, ex. `visit`) par `keys` : une clé déjà présente garde
 * son heure de début (le plafond ne repart pas à chaque relecture ou rechargement), une clé
 * disparue est levée et compte comme une activité à sa levée (bornée par son plafond).
 */
export function syncIdleHolds(scope: string, keys: readonly string[], now = Date.now()) {
  const holds = readHolds();
  const wanted = new Set(keys.map((key) => `${scope}:${key}`));
  let changed = false;
  for (const [key, start] of Object.entries(holds)) {
    const stale = start + IDLE_HOLD_MAX_MS < now - 24 * 60 * 60 * 1000;
    if ((key.startsWith(`${scope}:`) && !wanted.has(key)) || stale) {
      if (!stale) recordActivity(Math.min(now, start + IDLE_HOLD_MAX_MS));
      delete holds[key];
      changed = true;
    }
  }
  for (const key of wanted) {
    if (holds[key] === undefined) {
      holds[key] = now;
      changed = true;
    }
  }
  if (changed) writeHolds(holds);
}

/** Heure à retenir comme dernière activité au titre des retenues (0 sans retenue). */
export function idleHoldReference(now = Date.now()): number {
  return Object.values(readHolds()).reduce((latest, start) => Math.max(latest, Math.min(now, start + IDLE_HOLD_MAX_MS)), 0);
}

/** Déconnexion : les retenues de l'ancien compte ne protègent pas le suivant. */
export function clearIdleHolds() {
  writeHolds({});
}

/** Réservé aux tests : oublie l'activité locale. */
export function resetIdleActivityForTests() {
  localActivity = 0;
  lastWrite = 0;
}
