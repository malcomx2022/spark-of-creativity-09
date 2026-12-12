import mtnLogo from '@/assets/operators/mtn.png';
import moovLogo from '@/assets/operators/moov.png';

/**
 * Logos des réseaux mobile money (document 15 §105), à la place des émojis 📱 / 💰.
 * Fichiers repris de Wikimedia Commons (provenance et licences : src/assets/operators/SOURCES.md).
 */
export const OPERATOR_LOGOS = {
  mtn: { src: mtnLogo, alt: 'MTN' },
  moov: { src: moovLogo, alt: 'Moov Money' },
} as const;

export type OperatorLogoName = keyof typeof OPERATOR_LOGOS;

export function isOperatorLogoName(value: string): value is OperatorLogoName {
  return value in OPERATOR_LOGOS;
}
