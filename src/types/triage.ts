export type UrgencyLevel = 'immediate' | 'urgent' | 'semi-urgent' | 'non-urgent';

export interface TriageQuestion {
  id: string;
  question: string;
  type: 'radio' | 'checkbox';
  options: {
    label: string;
    value: string;
    score: number;
  }[];
}

export interface TriageResult {
  score: number;
  urgencyLevel: UrgencyLevel;
  message: string;
  recommendations: string[];
}

export const triageQuestions: TriageQuestion[] = [
  {
    id: 'consciousness',
    question: 'État de conscience du patient',
    type: 'radio',
    options: [
      { label: 'Conscient et orienté', value: 'conscious', score: 0 },
      { label: 'Confus ou désorienté', value: 'confused', score: 3 },
      { label: 'Inconscient ou non réactif', value: 'unconscious', score: 5 }
    ]
  },
  {
    id: 'breathing',
    question: 'Difficulté respiratoire',
    type: 'radio',
    options: [
      { label: 'Respiration normale', value: 'normal', score: 0 },
      { label: 'Légère difficulté', value: 'mild', score: 2 },
      { label: 'Difficulté importante ou essoufflement sévère', value: 'severe', score: 5 }
    ]
  },
  {
    id: 'chest-pain',
    question: 'Douleur thoracique',
    type: 'radio',
    options: [
      { label: 'Aucune', value: 'none', score: 0 },
      { label: 'Légère ou modérée', value: 'moderate', score: 2 },
      { label: 'Intense avec oppression', value: 'severe', score: 5 }
    ]
  },
  {
    id: 'bleeding',
    question: 'Saignement',
    type: 'radio',
    options: [
      { label: 'Aucun saignement', value: 'none', score: 0 },
      { label: 'Saignement mineur contrôlé', value: 'minor', score: 1 },
      { label: 'Saignement abondant non contrôlé', value: 'major', score: 5 }
    ]
  },
  {
    id: 'pain-level',
    question: 'Niveau de douleur (0-10)',
    type: 'radio',
    options: [
      { label: '0-3 (Légère)', value: 'mild', score: 1 },
      { label: '4-6 (Modérée)', value: 'moderate', score: 2 },
      { label: '7-10 (Sévère)', value: 'severe', score: 4 }
    ]
  },
  {
    id: 'symptoms',
    question: 'Symptômes additionnels (plusieurs choix possibles)',
    type: 'checkbox',
    options: [
      { label: 'Fièvre élevée (>39°C)', value: 'fever', score: 2 },
      { label: 'Vomissements persistants', value: 'vomiting', score: 1 },
      { label: 'Vertiges ou étourdissements', value: 'dizzy', score: 2 },
      { label: 'Confusion mentale', value: 'confusion', score: 3 },
      { label: 'Paralysie ou faiblesse soudaine', value: 'paralysis', score: 5 }
    ]
  }
];
