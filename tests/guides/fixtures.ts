import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Captures des guides utilisateurs (docs/guides-utilisateurs/) : pile locale réelle, comme la recette
 * (API compilée avec fournisseurs factices, front en preview, PostgreSQL de développement dédié).
 */
export const API = 'http://127.0.0.1:3100/api';
export const STATE_FILE = join(process.cwd(), 'test-results', 'guides-state.json');
export const CAPTURES_DIR = join(process.cwd(), 'docs', 'guides-utilisateurs', 'captures');
/** Mot de passe des comptes fictifs de démonstration (base locale jetable uniquement). */
export const PASSWORD = 'Guides#2026';

export type GuideAccount = 'patient' | 'patient2' | 'practitioner' | 'pendingPractitioner' | 'coach' | 'admin';

export interface GuidesState {
  accounts: Record<GuideAccount, { email: string; id: string; name: string }>;
  /** Rendez-vous confirmé et payé, avec une conversation : sert aux captures de messagerie. */
  confirmedAppointmentId: string;
}

export function readState(): GuidesState {
  return JSON.parse(readFileSync(STATE_FILE, 'utf8')) as GuidesState;
}
