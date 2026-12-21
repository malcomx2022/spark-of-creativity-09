import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import type { ReleaseHeldFundsResponse } from '@/types/api-responses';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Play, RefreshCw, Clock, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { Illustration } from '@/components/Illustration';
import emptySearchIllustration from '@/assets/illustrations/vide-recherche.svg';

/** Ligne de GET /admin/finance/held-funds (praticien du rendez-vous aplati). */
interface HeldPayment {
  id: string;
  amount: number;
  net_amount: number | null;
  hold_until: string | null;
  created_at: string;
  appointment_id: string | null;
  practitioner_id: string | null;
  practitioner_name: string | null;
  /** Litige actif sur le rendez-vous : fonds non libérables tant qu'il n'est pas traité (doc 15 §55, §59). */
  under_dispute?: boolean;
  /** Rendez-vous annulé après paiement, remboursement non enregistré : fonds non libérables (doc 15 §100). */
  awaiting_refund?: boolean;
}

/** Réponse de GET /admin/finance/held-funds (champs lus par cet écran). */
interface HeldFundsResponse {
  data: HeldPayment[];
  /** Durée de rétention appliquée aux nouveaux paiements, en jours (doc 15 §61). */
  hold_period_days?: number;
}

/** « 1 jour », « 2 jours (48 h) » : la durée vient de la configuration, jamais d'une valeur codée en dur. */
function formatHoldPeriod(days: number) {
  if (days === 0) return 'aucune rétention (0 jour)';
  return `${days} jour${days > 1 ? 's' : ''} (${days * 24} h)`;
}

export function FundsReleaseSection() {
  const [lastRunResult, setLastRunResult] = useState<ReleaseHeldFundsResponse | null>(null);

  const { data: heldFunds, isLoading, refetch } = useQuery({
    queryKey: ['held-payments'],
    queryFn: () => api.get<HeldFundsResponse>('/admin/finance/held-funds'),
  });
  const heldPayments = heldFunds?.data ?? [];
  const holdPeriodDays = heldFunds?.hold_period_days;

  const releaseMutation = useMutation({
    mutationFn: () => api.post<ReleaseHeldFundsResponse>('/admin/finance/held-funds/release', undefined, { timeoutMs: 120_000 }),
    onSuccess: (data) => {
      setLastRunResult(data);
      toast.success(
        `Release terminé: ${data?.results?.released || data?.released_count || 0} paiements libérés, ${data?.results?.failed || 0} échecs`
      );
      refetch();
    },
    onError: (error: unknown) => {
      // P3: Wrap console.error with DEV check
      if (import.meta.env.DEV) {
        console.error('Error releasing funds:', error);
      }
      toast.error(errorMessage(error, 'Erreur lors du release des fonds'));
    },
  });

  const now = new Date();
  // Document 15 §59 : un paiement sous litige actif n'est pas libérable, même après la période de hold.
  // §100 : idem pour un rendez-vous annulé après paiement tant que le remboursement n'est pas enregistré.
  const isReleasable = (p: HeldPayment) => !p.under_dispute && !p.awaiting_refund && !!p.hold_until && new Date(p.hold_until) <= now;
  const readyToRelease = heldPayments.filter(isReleasable);
  const stillHeld = heldPayments.filter((p) => !isReleasable(p));
  const disputedCount = heldPayments.filter((p) => p.under_dispute).length;

  const totalHeldAmount = heldPayments.reduce(
    (sum, p) => sum + (p.net_amount || p.amount),
    0
  );
  const readyAmount = readyToRelease.reduce(
    (sum, p) => sum + (p.net_amount || p.amount),
    0
  );

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="p" className="text-sm font-medium text-muted-foreground">
              Total en rétention
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalHeldAmount.toLocaleString()} XOF</div>
            <p className="text-xs text-muted-foreground mt-1">{heldPayments.length} paiements</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="p" className="text-sm font-medium text-muted-foreground">
              Prêt à libérer
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{readyAmount.toLocaleString()} XOF</div>
            <p className="text-xs text-muted-foreground mt-1">{readyToRelease.length} paiements</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="p" className="text-sm font-medium text-muted-foreground">
              Encore bloqué
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-secondary">
              {(totalHeldAmount - readyAmount).toLocaleString()} XOF
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {stillHeld.length} paiements{disputedCount > 0 ? `, dont ${disputedCount} sous litige` : ''}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="p" className="text-sm font-medium text-muted-foreground">
              Dernier release
            </CardTitle>
          </CardHeader>
          <CardContent>
            {lastRunResult ? (
              <>
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-primary" />
                  <span className="text-xl font-bold">{lastRunResult.results?.released || 0}</span>
                </div>
                {lastRunResult.results?.failed > 0 && (
                  <div className="flex items-center gap-2 mt-1">
                    <XCircle className="h-4 w-4 text-destructive" />
                    <span className="text-sm text-destructive">{lastRunResult.results.failed} échecs</span>
                  </div>
                )}
              </>
            ) : (
              <div className="text-sm text-muted-foreground">Aucun release manuel</div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          {/* Document 15 §60 : titre et actions s'empilent sous 640 px (débordement à 320/390 px). */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0">
              <CardTitle>Release automatique des fonds</CardTitle>
              <CardDescription>
                Les fonds échus sont libérés automatiquement toutes les heures, sauf en cas de litige actif ou d'annulation à rembourser
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isLoading}
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
                Actualiser
              </Button>
              <Button
                size="sm"
                onClick={() => releaseMutation.mutate()}
                disabled={releaseMutation.isPending || readyToRelease.length === 0}
              >
                {releaseMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Play className="h-4 w-4 mr-2" />
                )}
                Libérer manuellement ({readyToRelease.length})
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8">Chargement...</div>
          ) : heldPayments.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Illustration src={emptySearchIllustration} className="mb-3 w-20 sm:w-24" />
              Aucun fonds en rétention
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date création</TableHead>
                    <TableHead>Payment ID</TableHead>
                    <TableHead>Praticien</TableHead>
                    <TableHead>Montant net</TableHead>
                    <TableHead>Hold jusqu'à</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Temps restant</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {heldPayments.map((payment) => {
                    const holdUntil = payment.hold_until ? new Date(payment.hold_until) : null;
                    const isReady = isReleasable(payment);
                    const timeRemaining = holdUntil
                      ? Math.max(0, Math.floor((holdUntil.getTime() - now.getTime()) / 1000 / 60 / 60))
                      : 0;

                    return (
                      <TableRow key={payment.id}>
                        <TableCell className="whitespace-nowrap">
                          {new Date(payment.created_at).toLocaleDateString('fr-FR')}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {payment.id.slice(0, 8)}...
                        </TableCell>
                        <TableCell>{payment.practitioner_name || 'N/A'}</TableCell>
                        <TableCell className="font-medium">
                          {(payment.net_amount || payment.amount).toLocaleString()} XOF
                        </TableCell>
                        <TableCell className="text-sm">
                          {holdUntil ? holdUntil.toLocaleString('fr-FR') : '-'}
                        </TableCell>
                        <TableCell>
                          {payment.under_dispute ? (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              Litige en cours
                            </Badge>
                          ) : payment.awaiting_refund ? (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              Annulé, à rembourser
                            </Badge>
                          ) : isReady ? (
                            <Badge variant="default" className="gap-1">
                              <CheckCircle className="h-3 w-3" />
                              Prêt
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="gap-1">
                              <Clock className="h-3 w-3" />
                              En attente
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {payment.under_dispute ? (
                            <span className="text-sm text-muted-foreground">
                              Bloqué jusqu'au traitement du litige
                            </span>
                          ) : payment.awaiting_refund ? (
                            <span className="text-sm text-muted-foreground">
                              Bloqué jusqu'à l'enregistrement du remboursement
                            </span>
                          ) : isReady ? (
                            <span className="text-sm text-primary font-medium">
                              Peut être libéré
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              {timeRemaining}h restantes
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {lastRunResult && lastRunResult.results?.errors?.length > 0 && (
            <div className="mt-4 p-4 bg-destructive/10 rounded-lg">
              <h4 className="font-semibold text-destructive mb-2">Erreurs du dernier release:</h4>
              <div className="space-y-2">
                {/* P3: Use payment_id as key */}
                {lastRunResult.results.errors.map((error: { payment_id?: string; error?: string }, index: number) => (
                  <div key={error.payment_id || `error-${index}`} className="text-sm">
                    <span className="font-mono">{error.payment_id?.slice(0, 8)}...</span>:{' '}
                    <span className="text-destructive">{error.error}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-muted/50">
        <CardHeader>
          <CardTitle className="text-base">ℹ️ Informations</CardTitle>
        </CardHeader>
        {/* Document 15 §61 : décrit le fonctionnement de l'API actuelle (job funds.release du worker,
            durée lue dans system_config), et non plus l'ancienne fonction create-payment. */}
        <CardContent className="text-sm space-y-2">
          <p>
            <strong>Libération automatique :</strong> le worker de l'API la lance toutes les heures, à compter de son
            démarrage. « Libérer manuellement » l'exécute immédiatement.
          </p>
          <p>
            <strong>Période de rétention :</strong>{' '}
            {holdPeriodDays !== undefined ? formatHoldPeriod(holdPeriodDays) : 'selon la configuration'} après le
            paiement. Elle se règle par la clé <code>payment_hold_period_days</code> (onglet Conformité, configuration
            système) et s'applique aux nouveaux paiements.
          </p>
          <p>
            <strong>Litiges :</strong> un paiement dont le rendez-vous fait l'objet d'un litige ouvert ou en cours
            d'examen n'est pas libéré, même échu. Il l'est au passage suivant la résolution ou la clôture du litige.
          </p>
          <p>
            <strong>Annulations :</strong> un rendez-vous annulé après paiement garde ses fonds en retenue tant que
            son remboursement n'est pas enregistré dans « Remboursements ».
          </p>
          <p>
            <strong>Effet :</strong> le paiement passe de <code>held</code> à <code>ready</code> et le solde du
            praticien est recalculé : le montant quitte « en rétention » pour « disponible ».
          </p>
          <p>
            <strong>Erreurs :</strong> chaque paiement est libéré dans sa propre transaction. Un échec n'annule que ce
            paiement, qui reste retenu et apparaît dans les erreurs du dernier release.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
