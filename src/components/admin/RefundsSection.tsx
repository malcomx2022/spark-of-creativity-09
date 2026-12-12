import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/lib/api";
import { withStepUp } from "@/lib/step-up";
import { StepUpDialog } from "./StepUpDialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { RefreshCcw, CheckCircle2, Search } from "lucide-react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/**
 * Canal du remboursement. Le canal API passe par POST /v1/refunds (MTN Mobile Money uniquement chez
 * FedaPay) et laisse le remboursement « en attente » tant que FedaPay ne l'a pas confirmé ; le canal
 * « manuel » enregistre ici, avec sa référence, un remboursement déjà effectué ailleurs (tableau de
 * bord FedaPay, virement).
 */
type RefundChannel = 'fedapay' | 'manual';

const REFUND_STATUS_LABELS: Record<string, string> = { pending: 'En attente de confirmation', completed: 'Effectué', failed: 'Échoué' };

/** Paiements remboursables par page (document 15 §94). */
const REFUNDABLE_PAGE_SIZE = 20;

/** Ligne de GET /admin/finance/payments (jointures patient et rendez-vous aplaties). */
interface RefundablePayment {
  id: string;
  amount: number;
  status: string;
  created_at: string;
  patient_id: string | null;
  patient_name: string | null;
  patient_phone: string | null;
  appointment_practitioner_name: string | null;
  appointment_specialty: string | null;
  /** Remboursements confirmés de ce paiement (XOF). */
  refunded_amount?: number;
}

/** Restant remboursable : l'API refuse tout montant supérieur (`FinanceService.refund`). */
const refundableAmount = (payment: RefundablePayment) => payment.amount - (payment.refunded_amount ?? 0);

/** Ligne de GET /admin/finance/refunds. */
interface PaymentRefund {
  id: string;
  payment_id: string;
  refund_amount: number;
  refund_reason: string | null;
  provider_refund_id: string | null;
  status: string;
  created_at: string;
  processed_at: string | null;
  patient_name: string | null;
}

export function RefundsSection() {
  const [selectedPayment, setSelectedPayment] = useState<RefundablePayment | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [channel, setChannel] = useState<RefundChannel>('fedapay');
  const [providerReference, setProviderReference] = useState("");
  const [confirmRef, setConfirmRef] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const queryClient = useQueryClient();

  // Chaque paiement ouvre sa propre fenêtre avec un formulaire vierge : le motif, le canal ou la référence
  // saisis pour un autre paiement ne doivent jamais être repris (document 15 §45).
  const openRefund = (payment: RefundablePayment) => {
    setSelectedPayment(payment);
    setRefundAmount(refundableAmount(payment).toString());
    setRefundReason("");
    setChannel('fedapay');
    setProviderReference("");
  };

  // Document 15 §94 : une seule liste paginée des paiements remboursables, avec recherche. Avant, seuls les
  // 50 plus récents étaient proposés : un paiement plus ancien (litige tranché tard) ne pouvait pas être remboursé.
  const searchTerm = debouncedSearch.length >= 2 ? debouncedSearch : undefined;
  const { data: refundable, isLoading } = useQuery({
    queryKey: ['refundable-payments', page, searchTerm ?? ''],
    queryFn: () => api.get<{ data: RefundablePayment[]; count: number }>('/admin/finance/payments', {
      query: { status: 'paid,partially_refunded', page, limit: REFUNDABLE_PAGE_SIZE, ...(searchTerm ? { search: searchTerm } : {}) },
    }),
    placeholderData: (previous) => previous,
  });
  const payments = refundable?.data;
  const total = refundable?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / REFUNDABLE_PAGE_SIZE));

  // Fetch refund history
  const { data: refunds } = useQuery({
    queryKey: ['payment-refunds'],
    queryFn: async () => {
      const res = await api.get<{ data: PaymentRefund[] }>('/admin/finance/refunds', { query: { limit: 20 } });
      return res.data;
    }
  });

  // Process refund mutation
  const refundMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPayment) throw new Error('No payment selected');

      // P1 #1: Frontend validation of refund amount
      const parsedAmount = refundAmount ? parseInt(refundAmount, 10) : null;

      if (parsedAmount !== null) {
        if (isNaN(parsedAmount) || parsedAmount <= 0) {
          throw new Error('Le montant du remboursement doit être un nombre positif');
        }
        const remaining = refundableAmount(selectedPayment);
        if (parsedAmount > remaining) {
          throw new Error(`Le montant ne peut pas dépasser ${remaining.toLocaleString()} XOF`);
        }
      }

      if (channel === 'manual' && providerReference.trim().length < 3) {
        throw new Error('Indiquez la référence du remboursement effectué chez FedaPay');
      }

      // Remboursement FedaPay (ou enregistrement d'un remboursement manuel), écritures comptables
      // et journal d'audit sont gérés par l'API.
      // Mot de passe reconfirmé avant tout remboursement (document 15 §102).
      return withStepUp((headers) => api.post<{ status: string }>('/admin/finance/refunds', {
        paymentId: selectedPayment.id,
        ...(parsedAmount !== null ? { refundAmount: parsedAmount } : {}),
        reason: refundReason,
        channel,
        ...(channel === 'manual' ? { providerReference: providerReference.trim() } : {}),
      }, { timeoutMs: 60_000, headers }));
    },
    onSuccess: (data) => {
      if (data?.status === 'pending') {
        toast.info('Remboursement demandé à FedaPay, en attente de sa confirmation. Il sera comptabilisé automatiquement à sa confirmation, ou confirmez-le ci-dessous une fois vérifié sur le tableau de bord FedaPay.');
      } else {
        toast.success('Remboursement traité avec succès');
      }
      setSelectedPayment(null);
      setRefundAmount("");
      setRefundReason("");
      setProviderReference("");
      setChannel('fedapay');
      queryClient.invalidateQueries({ queryKey: ['refundable-payments'] });
      queryClient.invalidateQueries({ queryKey: ['payment-refunds'] });
    },
    onError: (error: unknown) => {
      toast.error('Erreur: ' + errorMessage(error, 'remboursement impossible'));
    }
  });

  // Confirmation d'un remboursement « en attente » après vérification chez FedaPay.
  const confirmMutation = useMutation({
    mutationFn: async (refund: PaymentRefund) => {
      const reference = (confirmRef[refund.id] ?? '').trim();
      return withStepUp((headers) => api.post(`/admin/finance/refunds/${refund.id}/confirm`, reference ? { providerReference: reference } : {}, { timeoutMs: 60_000, headers }));
    },
    onSuccess: () => {
      toast.success('Remboursement confirmé et comptabilisé');
      queryClient.invalidateQueries({ queryKey: ['refundable-payments'] });
      queryClient.invalidateQueries({ queryKey: ['payment-refunds'] });
    },
    onError: (error: unknown) => {
      toast.error('Erreur: ' + errorMessage(error, 'confirmation impossible'));
    }
  });

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
      'pending': 'secondary',
      'completed': 'outline',
      'failed': 'destructive'
    };
    return <Badge variant={variants[status] || 'default'}>{REFUND_STATUS_LABELS[status] ?? status}</Badge>;
  };

  return (
    <div className="space-y-6">
      <StepUpDialog />
      {/* Refundable Payments */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Paiements Remboursables</h3>
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            aria-label="Rechercher un paiement remboursable"
            placeholder="Nom du patient, référence du paiement, transaction FedaPay ou facture"
            className="pl-9"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          />
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead>Praticien</TableHead>
                <TableHead>Montant</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center">Chargement...</TableCell>
                </TableRow>
              ) : payments && payments.length > 0 ? (
                payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>
                      {new Date(payment.created_at).toLocaleDateString('fr-FR')}
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{payment.patient_name || 'Patient inconnu'}</p>
                        {payment.patient_phone && (
                          <p className="text-xs text-muted-foreground">{payment.patient_phone}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p>{payment.appointment_practitioner_name || 'N/A'}</p>
                        {payment.appointment_specialty && (
                          <p className="text-xs text-muted-foreground">{payment.appointment_specialty}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-semibold">
                      {payment.amount.toLocaleString()} XOF
                      {(payment.refunded_amount ?? 0) > 0 && (
                        <p className="text-xs font-normal text-muted-foreground">
                          Déjà remboursé : {payment.refunded_amount!.toLocaleString()} XOF
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={payment.status === 'paid' ? 'outline' : 'secondary'}>
                        {payment.status === 'paid' ? 'Payé' : payment.status === 'partially_refunded' ? 'Remb. partiel' : payment.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Dialog
                        open={selectedPayment?.id === payment.id}
                        onOpenChange={(open) => {
                          if (open) openRefund(payment);
                          else if (!refundMutation.isPending) setSelectedPayment(null);
                        }}
                      >
                        <DialogTrigger asChild>
                          <Button aria-label={`Rembourser ${payment.patient_name || 'Patient inconnu'}, ${payment.amount.toLocaleString()} XOF`}
                            size="sm"
                            variant="outline"
                          >
                            <RefreshCcw className="h-4 w-4 mr-1" />
                            Rembourser
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Traiter un Remboursement</DialogTitle>
                            <DialogDescription>
                              {payment.patient_name || 'Patient inconnu'}, {payment.amount.toLocaleString()} XOF
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4 py-4">
                            <div className="space-y-2">
                              <label htmlFor="refund-amount" className="text-sm font-medium">
                                Montant Maximum: {refundableAmount(payment).toLocaleString()} XOF
                                {(payment.refunded_amount ?? 0) > 0 && ` (déjà remboursé : ${payment.refunded_amount!.toLocaleString()} XOF)`}
                              </label>
                              <Input
                                id="refund-amount"
                                type="number"
                                placeholder="Montant du remboursement"
                                value={refundAmount}
                                onChange={(e) => setRefundAmount(e.target.value)}
                                min={1}
                                max={refundableAmount(payment)}
                              />
                            </div>
                            <div className="space-y-2">
                              <label htmlFor="refund-reason" className="text-sm font-medium">Raison</label>
                              <Textarea
                                id="refund-reason"
                                placeholder="Raison du remboursement..."
                                value={refundReason}
                                onChange={(e) => setRefundReason(e.target.value)}
                                rows={4}
                              />
                            </div>
                            <div className="space-y-2">
                              <label htmlFor="refund-channel" className="text-sm font-medium">Canal</label>
                              <Select value={channel} onValueChange={(v) => setChannel(v as RefundChannel)}>
                                <SelectTrigger id="refund-channel">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="fedapay">Par l'API FedaPay (MTN Mobile Money)</SelectItem>
                                  <SelectItem value="manual">Déjà effectué (tableau de bord FedaPay, virement)</SelectItem>
                                </SelectContent>
                              </Select>
                              <p className="text-xs text-muted-foreground">
                                {channel === 'manual'
                                  ? "Le remboursement a été fait chez FedaPay (MTN uniquement) ou par virement : indiquez sa référence, Domicares enregistre les écritures et prévient le patient."
                                  : "FedaPay rembourse le numéro payeur, pour MTN Mobile Money uniquement. Un refus est affiché sans rien enregistrer : utilisez alors un autre canal. Un remboursement « en attente » est comptabilisé dès que FedaPay le confirme."}
                              </p>
                            </div>
                            {channel === 'manual' && (
                              <div className="space-y-2">
                                <label htmlFor="refund-provider-reference" className="text-sm font-medium">Référence FedaPay du remboursement</label>
                                <Input
                                  id="refund-provider-reference"
                                  placeholder="Ex. : 123456 ou référence du virement"
                                  value={providerReference}
                                  onChange={(e) => setProviderReference(e.target.value)}
                                />
                              </div>
                            )}
                          </div>
                          <DialogFooter>
                            <Button
                              onClick={() => refundMutation.mutate()}
                              disabled={!refundAmount || !refundReason || (channel === 'manual' && providerReference.trim().length < 3) || refundMutation.isPending}
                            >
                              {refundMutation.isPending ? 'Traitement...' : channel === 'manual' ? 'Enregistrer le Remboursement' : 'Confirmer le Remboursement'}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {searchTerm ? 'Aucun paiement remboursable ne correspond à cette recherche' : 'Aucun paiement remboursable'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        {total > REFUNDABLE_PAGE_SIZE && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Page {page + 1} sur {pageCount} ({total} paiements)
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                Précédent
              </Button>
              <Button variant="outline" size="sm" disabled={page + 1 >= pageCount} onClick={() => setPage((p) => p + 1)}>
                Suivant
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Refund History */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Historique des Remboursements</h3>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead className="text-right">Montant</TableHead>
                <TableHead>Raison</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Traité Le</TableHead>
                <TableHead>Référence / Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {refunds && refunds.length > 0 ? (
                refunds.map((refund) => (
                  <TableRow key={refund.id}>
                    <TableCell>
                      {new Date(refund.created_at).toLocaleDateString('fr-FR')}
                    </TableCell>
                    <TableCell>
                      {refund.patient_name || `Patient #${refund.payment_id.substring(0, 8)}`}
                    </TableCell>
                    <TableCell className="font-semibold">
                      {refund.refund_amount.toLocaleString()} XOF
                    </TableCell>
                    <TableCell className="max-w-xs truncate">{refund.refund_reason || '-'}</TableCell>
                    <TableCell>{getStatusBadge(refund.status)}</TableCell>
                    <TableCell>
                      {refund.processed_at
                        ? new Date(refund.processed_at).toLocaleDateString('fr-FR')
                        : '-'}
                    </TableCell>
                    <TableCell>
                      {refund.status === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <Input
                            className="h-8 w-40"
                            placeholder="Référence FedaPay"
                            value={confirmRef[refund.id] ?? ''}
                            onChange={(e) => setConfirmRef((prev) => ({ ...prev, [refund.id]: e.target.value }))}
                          />
                          <Button aria-label={`Confirmer le remboursement du paiement ${refund.payment_id.substring(0, 8)}`} size="sm" variant="outline" onClick={() => confirmMutation.mutate(refund)} disabled={confirmMutation.isPending}>
                            <CheckCircle2 className="h-4 w-4 mr-1" />
                            Confirmer
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground font-mono">{refund.provider_refund_id || '-'}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    Aucun remboursement trouvé
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
