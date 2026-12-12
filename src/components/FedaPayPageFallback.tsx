/**
 * Document 15 §106 : le formulaire intégré dépend de checkout.fedapay.com (sandbox-checkout en sandbox).
 * S'il reste vide (service indisponible), la page FedaPay de la même transaction prend le relais ; FedaPay
 * renvoie ensuite vers /payment/callback/:paymentId, qui relit le statut auprès de l'API.
 */
export function FedaPayPageFallback({ url }: { url: string | null }) {
  if (!url) return null;
  return (
    <p className="text-center text-sm text-muted-foreground">
      Le formulaire ne s'affiche pas ?{' '}
      <a href={url} className="font-medium text-primary underline underline-offset-4">
        Ouvrir la page de paiement FedaPay
      </a>
    </p>
  );
}
