/**
 * Barème et seuils du questionnaire de src/types/triage.ts.
 * Document 15 §64 : recommandations adaptées au Bénin (SAMU-Bénin au 112, liste ARCEP des numéros courts).
 */
import type { TriageAnswers } from './medical.dto';

const SCORES: Record<string, Record<string, number>> = {
  consciousness: { conscious: 0, confused: 3, unconscious: 5 },
  breathing: { normal: 0, mild: 2, severe: 5 },
  'chest-pain': { none: 0, moderate: 2, severe: 5 },
  bleeding: { none: 0, minor: 1, major: 5 },
  'pain-level': { mild: 1, moderate: 2, severe: 4 },
  symptoms: { fever: 2, vomiting: 1, dizzy: 2, confusion: 3, paralysis: 5 },
};

/** Plafond du barème : la pire réponse de chaque question à choix unique, plus tous les symptômes (37). Document 15 §65. */
const MULTIPLE_CHOICE = new Set(['symptoms']);
export const TRIAGE_MAX_SCORE = Object.entries(SCORES).reduce((total, [question, table]) => {
  const points = Object.values(table);
  return total + (MULTIPLE_CHOICE.has(question) ? points.reduce((a, b) => a + b, 0) : Math.max(...points));
}, 0);

/** Numéro court du SAMU-Bénin, celui que l'en-tête et le pied de page du site affichent déjà. */
export const EMERGENCY_NUMBER = '112';

export interface TriageResult {
  score: number;
  urgencyLevel: 'immediate' | 'urgent' | 'semi-urgent' | 'non-urgent';
  message: string;
  recommendations: string[];
}

export function calculateTriageScore(answers: TriageAnswers): TriageResult {
  let score = 0;
  for (const [question, value] of Object.entries(answers)) {
    const table = SCORES[question];
    if (!table) continue;
    for (const v of Array.isArray(value) ? value : [value]) score += table[v] ?? 0;
  }
  if (score >= 15) return { score, urgencyLevel: 'immediate', message: 'URGENCE VITALE - Intervention immédiate requise', recommendations: [`Appeler le ${EMERGENCY_NUMBER} (SAMU) immédiatement`, 'Ne pas déplacer le patient', "Rester avec le patient jusqu'à l'arrivée des secours"] };
  if (score >= 10) return { score, urgencyLevel: 'urgent', message: 'URGENCE - Consultation rapide nécessaire', recommendations: ['Consulter un médecin dans les 2 heures', 'Se rendre au service des urgences le plus proche', "Surveiller l'évolution des symptômes"] };
  if (score >= 5) return { score, urgencyLevel: 'semi-urgent', message: 'Semi-urgent - Consultation dans les 24h recommandée', recommendations: ['Prendre rendez-vous avec votre médecin traitant', 'Consultation dans les 24 heures', 'Surveiller les symptômes'] };
  return { score, urgencyLevel: 'non-urgent', message: 'Non urgent - Consultation de routine', recommendations: ['Prendre rendez-vous avec votre médecin', "Pas d'urgence immédiate", 'Repos et surveillance'] };
}
