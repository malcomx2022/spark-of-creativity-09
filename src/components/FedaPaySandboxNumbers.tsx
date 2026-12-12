import { FEDAPAY_SANDBOX_TEST_NUMBERS } from '@/lib/fedapay-phone';

/**
 * Numéros de test affichés dans les widgets de paiement quand FedaPay est en sandbox. Le sandbox ne
 * distingue plus les opérateurs (mode `momo_test`) : le choix MTN ou Moov n'y change rien.
 */
export function FedaPaySandboxNumbers({ showDeclined = true }: { showDeclined?: boolean }) {
  const [first, second] = FEDAPAY_SANDBOX_TEST_NUMBERS.approved;
  return (
    <ul className="space-y-1 text-xs">
      <li>✅ <strong>Paiement réussi :</strong> {first} ou {second} (MTN comme Moov)</li>
      {showDeclined && <li>❌ <strong>Échec simulé :</strong> tout autre numéro, par exemple {FEDAPAY_SANDBOX_TEST_NUMBERS.declined}</li>}
    </ul>
  );
}
