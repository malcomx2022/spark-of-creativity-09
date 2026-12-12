import { OPERATOR_LOGOS, type OperatorLogoName } from '@/lib/operator-logos';
import { cn } from '@/lib/utils';

/** Logo du réseau mobile money (MTN, Moov), avec son nom en texte alternatif. */
export function OperatorLogo({ operator, className }: { operator: OperatorLogoName; className?: string }) {
  const logo = OPERATOR_LOGOS[operator];
  return (
    <img
      src={logo.src}
      alt={logo.alt}
      width={40}
      height={40}
      loading="lazy"
      decoding="async"
      className={cn('h-10 w-10 shrink-0 rounded-md object-contain', className)}
    />
  );
}
