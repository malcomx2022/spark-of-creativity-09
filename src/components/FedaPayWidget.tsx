import { useEffect, useState, useRef } from 'react';
import { useLatest } from '@/hooks/useLatest';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { FedaPaySandboxNumbers } from '@/components/FedaPaySandboxNumbers';
import { BENIN_LOCAL_NUMBER_LENGTHS, BENIN_MOBILE_MONEY_PATTERN, fedapayPageUrl } from '@/lib/fedapay-phone';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, CheckCircle2, XCircle, AlertTriangle, Clock } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { loadFedaPayCheckout } from '@/lib/fedapay-widget';
import { api, auth, errorMessage as apiErrorMessage, isApiError } from '@/lib/api';
import { useSavedPaymentMethods } from '@/hooks/useSavedPaymentMethods';
import { MOBILE_MONEY_PROVIDERS, MOBILE_MONEY_PROVIDER_LIST, formatAmount } from '@/lib/payment-config';
import { OperatorLogo } from '@/components/OperatorLogo';
import { FedaPayPageFallback } from '@/components/FedaPayPageFallback';
import { normalizePhoneNumber } from '@/lib/phone-utils';
import { clearPersistedPaymentState, setPersistedPaymentState } from '@/lib/payment-storage';
import { useQueryClient } from '@tanstack/react-query';
import { devLog } from '@/lib/dev-log';

type PaymentMethod = 'mtn' | 'moov';

interface FedaPayWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointmentId: string;
  amount: number;
  onSuccess?: () => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
}

export function FedaPayWidget({ open, onOpenChange, appointmentId, amount, onSuccess, onComplete, onError }: FedaPayWidgetProps) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mtn');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  // 'in_progress' : le serveur refuse un second paiement (409 PAYMENT_IN_PROGRESS) — rien n'a échoué.
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'pending' | 'success' | 'error' | 'in_progress'>('idle');
  const [openPayment, setOpenPayment] = useState<{ id: string | null; message: string } | null>(null);
  const [isCheckingOpen, setIsCheckingOpen] = useState(false);
  const [transactionId, setTransactionId] = useState<number | null>(null);
  // Page de paiement FedaPay de la transaction : repli si le formulaire intégré ne se charge pas.
  const [paymentPageUrl, setPaymentPageUrl] = useState<string | null>(null);
  const [saveMethod, setSaveMethod] = useState(false);
  const [fedapayConfig, setFedapayConfig] = useState<{ publicKey: string; environment: string } | null>(null);
  const [widgetInitialized, setWidgetInitialized] = useState(false);
  const [fedapayScriptLoaded, setFedapayScriptLoaded] = useState(false);
  const [fedapayLoadError, setFedapayLoadError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const fedapayLoadTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const queryClient = useQueryClient();
  const { paymentMethods, addPaymentMethod } = useSavedPaymentMethods();
  // Lues par le rappel FedaPay au moment où il se déclenche : le widget n'est initialisé qu'une fois.
  const completion = useLatest({ onSuccess, onComplete, onOpenChange, addPaymentMethod, queryClient, saveMethod, paymentMethod });

  // Vérifier si le script FedaPay est chargé avec timeout
  useEffect(() => {
    // checkout.js n'est plus dans index.html : chargé à l'ouverture du paiement, il ne bloque plus le
    // chargement des autres pages quand le CDN FedaPay répond lentement.
    if (!open) return;
    void loadFedaPayCheckout();
    const FEDAPAY_LOAD_TIMEOUT = 15000; // 15 secondes

    const checkFedaPayLoaded = () => {
      return typeof window !== 'undefined' && window.FedaPay;
    };

    // Vérification immédiate
    if (checkFedaPayLoaded()) {
      setFedapayScriptLoaded(true);
      return;
    }

    // Polling pour vérifier le chargement
    const pollInterval = setInterval(() => {
      if (checkFedaPayLoaded()) {
        setFedapayScriptLoaded(true);
        clearInterval(pollInterval);
        if (fedapayLoadTimeoutRef.current) {
          clearTimeout(fedapayLoadTimeoutRef.current);
        }
      }
    }, 500);

    // Timeout si le script ne charge pas
    fedapayLoadTimeoutRef.current = setTimeout(() => {
      clearInterval(pollInterval);
      if (!checkFedaPayLoaded()) {
        console.error('FedaPay script failed to load within timeout');
        setFedapayLoadError(true);
        toast({
          title: 'Service de paiement indisponible',
          description: 'Le service de paiement n\'a pas pu être chargé. Veuillez rafraîchir la page.',
          variant: 'destructive',
          duration: 10000,
        });
      }
    }, FEDAPAY_LOAD_TIMEOUT);

    return () => {
      clearInterval(pollInterval);
      if (fedapayLoadTimeoutRef.current) {
        clearTimeout(fedapayLoadTimeoutRef.current);
      }
    };
  }, [open]);

  // Load FedaPay configuration
  useEffect(() => {
    const loadFedaPayConfig = async () => {
      try {
        const data = await api.get<{ publicKey: string | null; environment: string; provider?: string }>('/payments/config', { auth: false });
        setFedapayConfig(data);
        
        // ✅ CORRECTION P2 #7: NE PAS pré-remplir le numéro de test
        // Les utilisateurs doivent explicitement entrer un numéro
        // Les numéros de test sont affichés dans l'encadré « Mode Test » (FedaPaySandboxNumbers)
      } catch (error) {
        console.error('Failed to load FedaPay config:', error);
        toast({
          title: 'Erreur de configuration',
          description: 'Impossible de charger la configuration de paiement',
          variant: 'destructive',
        });
      }
    };
    loadFedaPayConfig();
  }, []);

  // Load user profile data to pre-fill form
  useEffect(() => {
    const loadUserProfile = async () => {
      const currentUser = auth.getUser();
      if (currentUser) {
        const profile = await api.get<{ full_name?: string | null; phone?: string | null }>('/profile').catch(() => null);

        if (profile) {
          if (profile.full_name) setPayerName(profile.full_name);
          if (profile.phone) setPhoneNumber(profile.phone);
        }

        // L'email vient du compte
        if (currentUser.email) {
          setPayerEmail(currentUser.email);
        }
      }
    };
    
    if (open) {
      loadUserProfile();
    }
  }, [open]);

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fedapayConfig) {
      toast({
        title: 'Erreur',
        description: 'Configuration de paiement non disponible. Veuillez rafraîchir la page.',
        variant: 'destructive',
      });
      return;
    }

    // Validation du nom du payeur
    if (!payerName.trim() || payerName.trim().length < 2) {
      toast({
        title: 'Erreur',
        description: 'Veuillez entrer votre nom complet (minimum 2 caractères)',
        variant: 'destructive',
      });
      return;
    }

    // Validation et normalisation du numéro de téléphone
    const sanitizedPhoneNumber = normalizePhoneNumber(phoneNumber);

    // Helper: Format phone number for FedaPay (remove +229 prefix for Benin)
    const formatPhoneForFedaPay = (phone: string | null): string => {
      if (!phone) return '';
      // Format FedaPay API: numéro sans préfixe pays (fonctionne sandbox ET live)
      return phone.replace(/^\+229/, '');
    };

    if (!sanitizedPhoneNumber) {
      toast({
        title: 'Erreur',
        description: 'Numéro de téléphone invalide. Format attendu: +229 XXXXXXXX ou +229 01 XX XX XX XX',
        variant: 'destructive',
      });
      return;
    }

    // Validation regex côté frontend
    if (!BENIN_MOBILE_MONEY_PATTERN.test(sanitizedPhoneNumber)) {
      toast({
        title: 'Erreur',
        description: 'Format de numéro invalide. Utilisez +229XXXXXXXX ou +22901XXXXXXXX',
        variant: 'destructive',
      });
      return;
    }

    // Validation email si fourni
    if (payerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
      toast({
        title: 'Erreur',
        description: 'Format d\'email invalide',
        variant: 'destructive',
      });
      return;
    }

    setIsProcessing(true);
    setPaymentStatus('pending');

    try {
      if (!auth.getSession()) {
        throw new Error('Vous devez être connecté pour effectuer un paiement');
      }

      devLog('Creating payment transaction...');

      // POST /payments (ex Edge Function create-payment) : transaction FedaPay + enregistrement du paiement
      let result: { transactionId?: string | number; paymentId?: string; paymentUrl?: string; token?: string } | null = null;
      try {
        result = await api.post('/payments', {
          appointmentId,
          amount,
          paymentMethod,
          phoneNumber: sanitizedPhoneNumber,
          payerName: payerName.trim(),
          ...(payerEmail && payerEmail.trim() ? { payerEmail: payerEmail.trim() } : {}),
        }, { timeoutMs: 60_000 });
      } catch (error) {
        // 409 : un paiement est déjà en attente pour ce rendez-vous → proposer son annulation
        if (isApiError(error, 409)) {
          const body = (error.body ?? {}) as { paymentId?: string; message?: string; error?: string };
          // Document 15 §97 : rendez-vous déjà encaissé. Il n'y a pas de paiement en attente à annuler :
          // on le signale, on rafraîchit les listes (le bandeau « Paiement requis » disparaît) et on ferme.
          if (body.error === 'ALREADY_PAID') {
            setIsProcessing(false);
            toast({
              title: 'Rendez-vous déjà payé',
              description: 'Ce rendez-vous est déjà réglé : aucun nouveau paiement n’est nécessaire.',
            });
            void queryClient.invalidateQueries({ queryKey: ['payments'] });
            void queryClient.invalidateQueries({ queryKey: ['appointments'] });
            void queryClient.invalidateQueries({ queryKey: ['patient-appointments'] });
            resetState();
            onOpenChange(false);
            return;
          }
          // Document 15 §104 : un paiement est encore ouvert. Ce n'est pas un échec : la fenêtre propose de
          // le vérifier (validé sur le téléphone → confirmé) ou de l'annuler pour recommencer.
          setIsProcessing(false);
          setOpenPayment({ id: body.paymentId ?? null, message: (error instanceof Error ? error.message : '') || 'Un paiement est déjà en attente pour ce rendez-vous.' });
          setPaymentStatus('in_progress');
          return;
        }

        // Autre erreur
        throw new Error(apiErrorMessage(error, 'Erreur lors de la création du paiement'), { cause: error });
      }

      // Vérifier que nous avons reçu le transactionId
      if (!result || typeof result !== 'object' || !('transactionId' in result)) {
        throw new Error('ID de transaction non reçu du serveur. Veuillez réessayer.');
      }

      const txId = parseInt(String(result.transactionId));
      setTransactionId(txId);
      setPaymentPageUrl(fedapayPageUrl(result.paymentUrl));

      // Document 15 §56 : paiement créé côté serveur, mémorisé pour le propriétaire de la session.
      // Après un rechargement, l'onglet Rendez-vous propose d'en vérifier le statut ou de l'annuler.
      // Aucun numéro ni nom n'est conservé dans le navigateur.
      setPersistedPaymentState({
        appointmentId,
        amount,
        paymentMethod,
        phoneNumber: '',
        paymentStatus: 'pending',
        paymentUrl: result.paymentUrl ?? null,
        paymentId: result.paymentId ?? null,
        transactionId: String(result.transactionId),
        expiresAt: null,
        useSavedMethod: false,
        selectedSavedMethod: '',
        lastUpdated: Date.now(),
      });

      // Verify FedaPay configuration is loaded
      if (!fedapayConfig) {
        throw new Error('Configuration de paiement non disponible');
      }

      devLog('Payment transaction created successfully:', {
        transactionId: txId,
        environment: fedapayConfig.environment,
        amount
      });

      // Initialize FedaPay widget with embedded mode
      setPaymentStatus('pending');
      setIsProcessing(false);
      
    } catch (error) {
      console.error('Payment error:', error);
      setPaymentStatus('error');
      setIsProcessing(false);

      // ✅ Nettoyer l'état de paiement persisté en cas d'erreur
      clearPersistedPaymentState();

      const errorMessage = error instanceof Error ? error.message : 'Une erreur est survenue lors du paiement';

      // Ne pas afficher de toast si c'est une erreur 409 déjà gérée
      const is409Handled = errorMessage.includes('paymentId') || errorMessage.includes('existingPaymentStatus');
      
      if (!is409Handled) {
        toast({
          title: 'Erreur de paiement',
          description: errorMessage,
          variant: 'destructive',
          duration: 5000,
        });

        if (onError) {
          onError(error instanceof Error ? error : new Error(errorMessage));
        }
      }
    }
  };

  const refreshPaymentLists = () => {
    void queryClient.invalidateQueries({ queryKey: ['payments'] });
    void queryClient.invalidateQueries({ queryKey: ['appointments'] });
    void queryClient.invalidateQueries({ queryKey: ['patient-appointments'] });
  };

  /** Identifiant du paiement ouvert : celui du 409, sinon le dernier paiement en attente du rendez-vous. */
  const openPaymentId = async () => openPayment?.id
    ?? (await api.get<{ id: string; status: string }[]>('/payments', { query: { appointmentId } })).find((p) => ['initiated', 'pending', 'authorized'].includes(p.status))?.id;

  const backToForm = () => {
    setOpenPayment(null);
    setTransactionId(null);
    setWidgetInitialized(false);
    setPaymentStatus('idle');
  };

  const checkOpenPayment = async () => {
    setIsCheckingOpen(true);
    try {
      const id = await openPaymentId();
      if (!id) {
        // Plus de paiement ouvert (annulé ou expiré entre-temps) : un nouveau paiement est possible.
        refreshPaymentLists();
        backToForm();
        return;
      }
      const result = await api.post<{ status?: string; throttled?: boolean }>(`/payments/${id}/sync`, {});
      if (result.status === 'paid') {
        refreshPaymentLists();
        clearPersistedPaymentState();
        setOpenPayment(null);
        setPaymentStatus('success');
        toast({ title: '✅ Paiement confirmé', description: 'Votre rendez-vous est maintenant validé', duration: 5000 });
        onSuccess?.();
        onComplete?.();
        setTimeout(() => { resetState(); onOpenChange(false); }, 2500);
      } else if (result.status && ['failed', 'canceled'].includes(result.status)) {
        refreshPaymentLists();
        toast({ title: 'Paiement non abouti', description: 'Le précédent paiement n’a pas été validé. Vous pouvez en lancer un nouveau.' });
        backToForm();
      } else {
        toast({ title: 'Paiement toujours en attente', description: 'FedaPay n’a pas encore reçu votre validation. Validez sur votre téléphone puis vérifiez à nouveau, ou annulez-le pour recommencer.' });
      }
    } catch (e) {
      toast({ title: 'Vérification impossible', description: apiErrorMessage(e, 'Réessayez dans un instant.'), variant: 'destructive' });
    } finally {
      setIsCheckingOpen(false);
    }
  };

  const cancelOpenPayment = async () => {
    setIsCheckingOpen(true);
    try {
      const id = await openPaymentId();
      if (id) await api.post(`/payments/${id}/cancel`, {});
      clearPersistedPaymentState();
      refreshPaymentLists();
      toast({ title: '✅ Paiement annulé', description: 'Vous pouvez maintenant lancer un nouveau paiement.' });
      backToForm();
    } catch (e) {
      // Un paiement approuvé entre-temps ne s'annule plus : la vérification le confirmera.
      toast({ title: 'Annulation impossible', description: apiErrorMessage(e, 'Vérifiez le paiement ou réessayez.'), variant: 'destructive' });
    } finally {
      setIsCheckingOpen(false);
    }
  };

  const resetState = () => {
    setPaymentPageUrl(null);
    setIsProcessing(false);
    setOpenPayment(null);
    setPaymentStatus('idle');
    setTransactionId(null);
    setPhoneNumber('');
    setPayerName('');
    setPayerEmail('');
    setSaveMethod(false);
    setWidgetInitialized(false);
    
    // Clear container
    if (containerRef.current) {
      containerRef.current.innerHTML = '';
    }
    
    // ✅ Nettoyer l'état de paiement persisté
    clearPersistedPaymentState();
  };

  const handleClose = () => {
    // Only block closing if payment is actively pending (not if it's successful)
    if ((paymentStatus === 'pending' || isProcessing) && paymentStatus !== 'success') {
      toast({
        title: 'Paiement en cours',
        description: 'Veuillez compléter ou annuler le paiement avant de fermer.',
        variant: 'destructive',
      });
      return;
    }
    resetState();
    onOpenChange(false);
  };

  // Initialize FedaPay widget when we have transactionId
  useEffect(() => {
    if (paymentStatus === 'pending' && transactionId && fedapayConfig && containerRef.current && !widgetInitialized) {
      devLog('Initializing FedaPay widget with transaction:', transactionId);

      // Vérifier si le script a eu une erreur de chargement
      if (fedapayLoadError) {
        console.error('FedaPay script failed to load, cannot initialize widget');
        setPaymentStatus('error');
        toast({
          title: 'Erreur de paiement',
          description: 'Le service de paiement n\'est pas disponible. Veuillez rafraîchir la page et réessayer.',
          variant: 'destructive',
        });
        return;
      }

      // Attendre que le script soit chargé
      if (!fedapayScriptLoaded) {
        devLog('Waiting for FedaPay script to load...');
        return;
      }

      // Clear container first
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }

      // Check if FedaPay is loaded (double vérification)
      if (typeof window !== 'undefined' && window.FedaPay) {
        try {
          const sanitizedPhoneNumber = normalizePhoneNumber(phoneNumber);
          const phoneForFedaPay = sanitizedPhoneNumber ? sanitizedPhoneNumber.replace(/^\+229/, '') : '';
          
          // Initialize FedaPay widget in embedded mode
          const widget = window.FedaPay.init({
            public_key: fedapayConfig.publicKey,
            transaction: {
              id: transactionId,
              amount: amount,
              description: `Paiement rendez-vous médical #${appointmentId.substring(0, 8)}`,
            },
            customer: {
              email: payerEmail || undefined,
              firstname: payerName.split(' ')[0] || 'Patient',
              lastname: payerName.split(' ').slice(1).join(' ') || 'Test',
              phone_number: phoneForFedaPay ? {
                number: phoneForFedaPay,
                country: 'bj',
              } : undefined,
            },
            currency: {
              iso: 'XOF',
            },
            container: '#fedapay-container',
            onComplete: async (data: import("@/lib/fedapay-widget").FedaPayCompletePayload) => {
              const { onSuccess, onComplete, onOpenChange, addPaymentMethod, queryClient, saveMethod, paymentMethod } = completion.current;
              devLog('FedaPay onComplete:', data);
              
              // Check for successful payment - FedaPay returns "CHECKOUT COMPLETE" as string
              const isSuccess = data.reason === "CHECKOUT COMPLETE" || 
                               data.reason === 1 || 
                               data.transaction?.status === "approved";
              
              if (isSuccess) {
                devLog('Payment completed successfully');
                setPaymentStatus('success');
                setIsProcessing(false);

                // Effacer le paiement persisté
                clearPersistedPaymentState();

                // Sauvegarder la méthode de paiement si demandé
                if (saveMethod && phoneNumber) {
                  try {
                    const sanitizedPhone = normalizePhoneNumber(phoneNumber);
                    if (sanitizedPhone) {
                      await addPaymentMethod({
                        provider: paymentMethod,
                        phoneNumber: sanitizedPhone,
                        setAsDefault: true,
                      });
                      devLog('Payment method saved successfully');
                    }
                  } catch (saveError) {
                    console.error('Failed to save payment method:', saveError);
                    // Ne pas bloquer le succès du paiement si la sauvegarde échoue
                  }
                }

                // Synchroniser avec FedaPay et rafraîchir
                const syncAndRefresh = async () => {
                  try {
                    // Attendre un peu pour le webhook
                    await new Promise(resolve => setTimeout(resolve, 1500));
                    
                    // Forcer la synchronisation du statut avec FedaPay
                    devLog('Syncing payment status with FedaPay...');
                    const payments = (await api.get<{ id: string; status: string }[]>('/payments', { query: { appointmentId } }))
                      .filter((p) => ['initiated', 'pending'].includes(p.status));

                    if (payments.length > 0) {
                      await api.post(`/payments/${payments[0].id}/sync`, {}).catch((e) => console.warn('sync-payment-status:', e));
                    }
                    
                    // Attendre encore un peu
                    await new Promise(resolve => setTimeout(resolve, 1500));
                    
                    // Invalider et refetch les queries
                    devLog('Refreshing data...');
                    await queryClient.invalidateQueries({ queryKey: ['payments'] });
                    await queryClient.invalidateQueries({ queryKey: ['appointments'] });
                    await queryClient.invalidateQueries({ queryKey: ['patient-appointments'] });
                    await queryClient.refetchQueries({ queryKey: ['payments'] });
                    await queryClient.refetchQueries({ queryKey: ['patient-appointments'] });
                    
                    toast({
                      title: '✅ Paiement confirmé',
                      description: 'Votre rendez-vous est maintenant validé',
                      duration: 5000,
                    });
                  } catch (error) {
                    console.error('Sync/refresh error:', error);
                  }
                };
                
                syncAndRefresh();
                
                if (onSuccess) onSuccess();
                if (onComplete) onComplete();
                
                // Fermer après avoir tout rafraîchi
                setTimeout(() => {
                  resetState();
                  onOpenChange(false);
                }, 4000);
              } else if (data.reason === 2 || data.reason === "DIALOG_DISMISSED") {
                devLog('Payment dialog dismissed');
                setPaymentStatus('error');
                setIsProcessing(false);
                
                toast({
                  title: '❌ Paiement annulé',
                  description: 'Vous avez fermé la fenêtre de paiement',
                  variant: 'destructive',
                });
              }
            },
          });
          
          setWidgetInitialized(true);
          devLog('FedaPay widget initialized successfully');
        } catch (error) {
          console.error('Error initializing FedaPay widget:', error);
          setPaymentStatus('error');
          toast({
            title: 'Erreur d\'initialisation',
            description: 'Impossible d\'initialiser le formulaire de paiement. Veuillez réessayer.',
            variant: 'destructive',
          });
        }
      } else {
        console.error('FedaPay script not loaded');
        setPaymentStatus('error');
        toast({
          title: 'Erreur de chargement',
          description: 'Le service de paiement n\'est pas disponible. Veuillez rafraîchir la page.',
          variant: 'destructive',
        });
      }
    }
  }, [paymentStatus, transactionId, fedapayConfig, widgetInitialized, fedapayScriptLoaded, fedapayLoadError, phoneNumber, payerName, payerEmail, amount, appointmentId, completion]);

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Paiement sécurisé</DialogTitle>
          <DialogDescription>
            Montant à payer: <strong>{formatAmount(amount)}</strong>
          </DialogDescription>
        </DialogHeader>

        {/* Alerte pour mode sandbox avec numéros de test */}
        {fedapayConfig?.environment === 'sandbox' && (
          <Alert className="border-primary/50 bg-primary/5">
            <AlertTriangle className="h-4 w-4 text-primary" />
            <AlertDescription className="text-sm">
              <p className="font-semibold mb-2">Mode Test - Utilisez ces numéros :</p>
              <FedaPaySandboxNumbers />
              <p className="mt-2 text-xs text-muted-foreground">
                Les vrais numéros ne fonctionnent pas en mode test.
              </p>
            </AlertDescription>
          </Alert>
        )}

        {paymentStatus === 'success' && (
          <Alert className="border-success bg-success/10">
            <CheckCircle2 className="h-4 w-4 text-success" />
            <AlertDescription className="text-success">
              Paiement confirmé ! Votre rendez-vous est réservé.
            </AlertDescription>
          </Alert>
        )}

        {paymentStatus === 'error' && (
          <div className="space-y-3">
            <Alert variant="destructive">
              <XCircle className="h-4 w-4" />
              <AlertDescription>
                Le paiement a échoué ou a été annulé. Veuillez réessayer.
              </AlertDescription>
            </Alert>
            <Button type="button" variant="outline" className="w-full" onClick={backToForm}>
              Réessayer
            </Button>
          </div>
        )}

        {paymentStatus === 'in_progress' && openPayment && (
          <div className="space-y-3">
            <Alert className="border-warning/50 bg-warning/10">
              <Clock className="h-4 w-4" />
              <AlertDescription className="space-y-2">
                <p className="font-semibold">Un paiement est déjà ouvert pour ce rendez-vous</p>
                <p>{openPayment.message}</p>
                <p className="text-sm text-muted-foreground">
                  Si vous l'avez validé sur votre téléphone, vérifiez-le : il sera confirmé. Sinon, annulez-le pour en lancer un nouveau.
                </p>
              </AlertDescription>
            </Alert>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" className="min-w-0 flex-1 whitespace-normal" onClick={checkOpenPayment} disabled={isCheckingOpen}>
                {isCheckingOpen && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Vérifier le paiement
              </Button>
              <Button type="button" variant="outline" className="min-w-0 flex-1 whitespace-normal" onClick={cancelOpenPayment} disabled={isCheckingOpen}>
                Annuler et réessayer
              </Button>
            </div>
          </div>
        )}

        {paymentStatus === 'idle' && (
          <form onSubmit={handlePayment} className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-3">
                <Label>Méthode de paiement *</Label>
                <RadioGroup value={paymentMethod} onValueChange={(value) => setPaymentMethod(value as PaymentMethod)}>
                  {MOBILE_MONEY_PROVIDER_LIST.map(({ id, ...provider }) => (
                    <div key={id} className="flex items-center space-x-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors">
                      <RadioGroupItem value={id} id={id} />
                      <Label htmlFor={id} className="flex items-center gap-3 cursor-pointer flex-1">
                        <OperatorLogo operator={id} />
                        <span className="font-medium">{provider.name}</span>
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>

              <div className="space-y-2">
                <Label htmlFor="payerName">Nom complet *</Label>
                <Input
                  id="payerName"
                  autoComplete="name"
                  type="text"
                  placeholder="Prénom Nom"
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  required
                  disabled={isProcessing}
                  minLength={2}
                />
                <p className="text-sm text-muted-foreground">
                  Votre nom complet tel qu'il apparaît sur votre compte mobile money
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="payerEmail">Email (optionnel)</Label>
                <Input
                  id="payerEmail"
                  autoComplete="email"
                  type="email"
                  placeholder="votre@email.com"
                  value={payerEmail}
                  onChange={(e) => setPayerEmail(e.target.value)}
                  disabled={isProcessing}
                />
                <p className="text-sm text-muted-foreground">
                  Pour recevoir la confirmation de paiement
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Numéro de téléphone *</Label>
                <PhoneInput
                  id="phone" autoComplete="tel"
                  value={phoneNumber}
                  onChange={(value) => setPhoneNumber(value)}
                  countryCode="+229"
                  localNumberLengths={BENIN_LOCAL_NUMBER_LENGTHS}
                  validationPattern={BENIN_MOBILE_MONEY_PATTERN}
                  disabled={isProcessing}
                />
                <p className="text-sm text-muted-foreground">
                  Les deux formats sont acceptés : avec ou sans le préfixe 01
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="save-method"
                  checked={saveMethod}
                  onCheckedChange={(checked) => setSaveMethod(checked as boolean)}
                  disabled={isProcessing}
                />
                <Label htmlFor="save-method" className="text-sm cursor-pointer">
                  Enregistrer cette méthode pour plus tard
                </Label>
              </div>
            </div>

            <Alert className="border-primary/50 bg-primary/5">
              <AlertTriangle className="h-4 w-4 text-primary" />
              <AlertDescription>
                Un formulaire de paiement s'affichera ci-dessous pour compléter votre transaction via {MOBILE_MONEY_PROVIDERS[paymentMethod]?.name}.
              </AlertDescription>
            </Alert>

            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={handleClose} disabled={isProcessing} className="flex-1">
                Annuler
              </Button>
              <Button type="submit" disabled={isProcessing || !phoneNumber || !payerName} className="flex-1">
                {isProcessing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Traitement...
                  </>
                ) : (
                  `Payer ${formatAmount(amount)}`
                )}
              </Button>
            </div>
          </form>
        )}

        {paymentStatus === 'pending' && transactionId && fedapayConfig && (
          <div className="space-y-4">
            <Alert className="border-primary/50 bg-primary/5">
              <AlertTriangle className="h-4 w-4 text-primary" />
              <AlertDescription>
                <p className="font-semibold mb-2">Complétez votre paiement</p>
                <p className="text-sm text-muted-foreground">
                  Remplissez le formulaire ci-dessous pour finaliser votre paiement sécurisé via FedaPay.
                </p>
              </AlertDescription>
            </Alert>
            
            {/* FedaPay Embedded Container */}
            <div 
              id="fedapay-container" 
              ref={containerRef}
              className="w-full min-h-[420px] border rounded-lg overflow-hidden"
              style={{ height: '420px' }}
            />

            <FedaPayPageFallback url={paymentPageUrl} />
            
            <Button 
              variant="outline" 
              onClick={() => {
                resetState();
                onOpenChange(false);
              }}
              className="w-full"
            >
              Annuler
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
