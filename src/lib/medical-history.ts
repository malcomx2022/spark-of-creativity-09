/** Antécédent libre de l'inscription patient : la case « Autre » exige une précision. */
export const OTHER_MEDICAL_CONDITION = 'Autre';
export const OTHER_MEDICAL_HISTORY_MAX = 200;

/**
 * Liste enregistrée (`chronicDiseases`, jointe par des virgules) : « Autre » est remplacé par
 * « Autre : <précision> » pour que le praticien sache de quel antécédent il s'agit.
 */
export function buildMedicalHistory(selected: string[], otherDetail: string): string[] {
  const detail = otherDetail.trim();
  return selected.flatMap((condition) => {
    if (condition !== OTHER_MEDICAL_CONDITION) return [condition];
    return detail ? [`${OTHER_MEDICAL_CONDITION} : ${detail}`] : [];
  });
}
