import { scrollBehavior } from '@/lib/motion';
import { fieldErrorId, fieldErrorProps } from '@/lib/field-error';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { PasswordInput } from "@/components/ui/password-input";
import { buildMedicalHistory, OTHER_MEDICAL_CONDITION, OTHER_MEDICAL_HISTORY_MAX } from "@/lib/medical-history";
import { BENIN_PHONE_ERROR, BENIN_PHONE_LENGTH, BENIN_PHONE_PATTERN, BENIN_PHONE_PLACEHOLDER } from "@/lib/benin-phone";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, User, Shield } from "lucide-react";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useAuthUser } from "@/hooks/useAuthUser";
import { Skeleton } from "@/components/ui/skeleton";
import Header from "@/components/Header";
import { auth, errorMessage, isApiError, type AuthSession, type AuthUser } from "@/lib/api";
import { completePatientOnboarding, type PatientOnboardingPayload } from "@/lib/patient-onboarding";
import { AUTH_MESSAGES } from "@/lib/auth-constants";
import { navigateToHome, navigateToEmailConfirmation, navigateToDashboard } from "@/lib/auth-navigation";
import { getDashboardPathFromAuth } from "@/lib/userRoleResolver";
import { savePendingRegistration, clearPendingRegistration } from "@/lib/registration-recovery";
import { AddressSearchInput } from "@/components/AddressSearchInput";
import { withTimeout, NetworkTimeoutError } from "@/lib/network-timeout";
import { z } from "zod";
import { TermsDialog } from "@/components/TermsDialog";
import { useTermsDialogs } from "@/hooks/useTermsDialogs";

// Schéma de validation Zod
const patientSignupSchema = z.object({
  firstName: z.string()
    .trim()
    .min(2, "Le prénom doit contenir au moins 2 caractères")
    .max(50, "Le prénom ne peut pas dépasser 50 caractères"),
  lastName: z.string()
    .trim()
    .min(2, "Le nom doit contenir au moins 2 caractères")
    .max(50, "Le nom ne peut pas dépasser 50 caractères"),
  dateOfBirth: z.string()
    .refine((date) => {
      const birthDate = new Date(date);
      const today = new Date();
      const age = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();
      const actualAge = monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())
        ? age - 1
        : age;

      if (actualAge < 0 || actualAge > 120) return false;
      if (birthDate > today) return false;

      // Âge minimum 13 ans pour utiliser le service
      return actualAge >= 13;
    }, "Vous devez avoir au moins 13 ans pour vous inscrire"),
  gender: z.string()
    .min(1, "Veuillez sélectionner votre sexe"),
  address: z.string()
    .trim()
    .min(10, "L'adresse doit contenir au moins 10 caractères"),
  phone: z.string()
    .regex(BENIN_PHONE_PATTERN, BENIN_PHONE_ERROR),
  email: z.string()
    .email("Adresse email invalide")
    .max(255, "L'email ne peut pas dépasser 255 caractères"),
  password: z.string()
    .min(8, "Le mot de passe doit contenir au moins 8 caractères")
    .max(72, "Le mot de passe ne peut pas dépasser 72 caractères"),
  confirmPassword: z.string(),
  emergencyContactName: z.string()
    .trim()
    .min(2, "Le nom du contact doit contenir au moins 2 caractères"),
  emergencyContactPhone: z.string()
    .regex(BENIN_PHONE_PATTERN, BENIN_PHONE_ERROR),
  medicalHistory: z.array(z.string()),
  otherMedicalHistory: z.string()
    .trim()
    .max(OTHER_MEDICAL_HISTORY_MAX, `La précision ne peut pas dépasser ${OTHER_MEDICAL_HISTORY_MAX} caractères`),
  acceptTerms: z.boolean()
    .refine((val) => val === true, "Vous devez accepter les conditions d'utilisation")
}).refine((data) => data.password === data.confirmPassword, {
  message: "Les mots de passe ne correspondent pas",
  path: ["confirmPassword"]
}).refine((data) => !data.medicalHistory.includes(OTHER_MEDICAL_CONDITION) || data.otherMedicalHistory.trim().length >= 2, {
  message: "Précisez l'antécédent « Autre »",
  path: ["otherMedicalHistory"]
});

// Helper pour retry avec timeout
const retryWithTimeout = async <T,>(
  promise: Promise<T>,
  retries = 3,
  delay = 2000
): Promise<T> => {
  for (let i = 0; i < retries; i++) {
    try {
      return await withTimeout(promise);
    } catch (error) {
      if (i === retries - 1 || !(error instanceof NetworkTimeoutError)) {
        throw error;
      }
      // Attendre avant retry avec délai croissant
      await new Promise(resolve => setTimeout(resolve, delay * (i + 1)));
    }
  }
  throw new Error('Max retries reached');
};

export default function PatientSignup() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { data: user, isLoading } = useAuthUser();
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const termsDialogs = useTermsDialogs();

  useEffect(() => {
    if (!isLoading && user) {
      // Rediriger vers le bon dashboard selon le rôle de l'utilisateur
      getDashboardPathFromAuth().then(path => {
        navigate(path, { replace: true });
      });
    }
  }, [user, isLoading, navigate]);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    gender: "",
    address: "",
    phone: "",
    email: "",
    password: "",
    confirmPassword: "",
    medicalHistory: [],
    otherMedicalHistory: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    acceptTerms: false,
  });

  const medicalConditions = [
    "Hypertension",
    "Diabète",
    "Asthme",
    "Allergies médicamenteuses", 
    "Problèmes cardiaques",
    "Arthrite",
    OTHER_MEDICAL_CONDITION
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setValidationErrors({});

    // Validation Zod
    try {
      patientSignupSchema.parse(formData);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const errors: Record<string, string> = {};
        error.issues.forEach((err) => {
          if (err.path[0]) {
            errors[err.path[0].toString()] = err.message;
          }
        });
        setValidationErrors(errors);
        
        // Afficher TOUTES les erreurs dans le toast
        toast({
          title: `${error.issues.length} erreur(s) détectée(s)`,
          description: (
            <ul className="list-disc list-inside space-y-1 text-sm">
              {error.issues.slice(0, 5).map((issue, idx) => (
                <li key={idx}>{issue.message}</li>
              ))}
              {error.issues.length > 5 && (
                <li className="text-muted-foreground">+ {error.issues.length - 5} autre(s) erreur(s)</li>
              )}
            </ul>
          ),
          variant: "destructive",
          duration: 10000,
        });

        // Scroll vers la première erreur
        const firstErrorField = document.getElementById(error.issues[0].path[0]?.toString() || '');
        if (firstErrorField) {
          firstErrorField.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
          firstErrorField.focus();
        }

        setIsSubmitting(false);
        return;
      }
    }

    const acceptedAt = new Date().toISOString();

    const onboardingPayload: PatientOnboardingPayload = {
      profile: {
        fullName: `${formData.firstName} ${formData.lastName}`.trim(),
        phone: formData.phone,
        gender: formData.gender,
        dateOfBirth: formData.dateOfBirth,
      },
      address: formData.address
        ? {
            label: "Domicile",
            address: formData.address,
          }
        : null,
      emergencyContact:
        formData.emergencyContactName && formData.emergencyContactPhone
          ? {
              name: formData.emergencyContactName,
              phone: formData.emergencyContactPhone,
              relationship: "Contact d'urgence",
            }
          : null,
      medicalHistory: buildMedicalHistory(formData.medicalHistory, formData.otherMedicalHistory),
      acceptTermsAt: acceptedAt,
    };

    // Inscription via l'API
    try {
      // 1. Créer le compte utilisateur (auto-confirmé)
      let authData: { user: AuthUser; session: AuthSession | null; requiresEmailVerification: boolean } | null = null;
      let authError: Error | null = null;
      try {
        authData = await retryWithTimeout(
          auth.signUp({
            email: formData.email,
            password: formData.password,
            fullName: `${formData.firstName} ${formData.lastName}`,
            phone: formData.phone,
            userType: 'patient',
            // ✅ Sauvegarder les données en backup dans les métadonnées au cas où la finalisation échoue
            pendingOnboarding: onboardingPayload as unknown as Record<string, unknown>,
          })
        );
      } catch (e) {
        authError = e instanceof Error ? e : new Error(String(e));
      }

      if (authError) {
        const normalizedMessage = authError.message?.toLowerCase() ?? '';
        const isEmailAlreadyUsed = normalizedMessage.includes('already registered') || normalizedMessage.includes('already been registered') || normalizedMessage.includes('existe déjà avec cette adresse');
        const isPhoneAlreadyUsed = isApiError(authError, 409) && normalizedMessage.includes('téléphone');
        if (isPhoneAlreadyUsed) {
          toast({
            title: "Téléphone déjà utilisé",
            description: "Ce numéro de téléphone est déjà associé à un compte. Veuillez en utiliser un autre ou vous connecter.",
            variant: "destructive"
          });
          setIsSubmitting(false);
          return;
        }

        toast({
          ...AUTH_MESSAGES.SIGNUP_ERROR,
          description: isEmailAlreadyUsed
            ? "Cet email est déjà lié à un compte patient ou praticien. Connectez-vous ou utilisez une autre adresse."
            : (authError.message || AUTH_MESSAGES.SIGNUP_ERROR.defaultDescription),
          variant: "destructive"
        });
        setIsSubmitting(false);
        return;
      }
      
      if (!authData?.user) {
        toast({
          ...AUTH_MESSAGES.SIGNUP_ERROR,
          description: "Échec de création du compte",
          variant: "destructive"
        });
        setIsSubmitting(false);
        return;
      }

      // Vérifier si l'email nécessite une confirmation
      if (!authData.session) {
        // Les données d'onboarding sont déjà sauvegardées dans user_metadata lors du signUp
        // Pas besoin d'appeler updateUser car il n'y a pas de session active
        toast({
          ...AUTH_MESSAGES.EMAIL_NEEDS_CONFIRMATION,
          description: "Vos données sont sauvegardées. Après confirmation de l'email, vous pourrez finaliser votre inscription.",
        });

        navigateToEmailConfirmation(navigate, formData.email, 'patient');
        setIsSubmitting(false);
        return;
      }

      // Si l'utilisateur est auto-confirmé et a une session, on continue
      const userId = authData.user.id;

      // 2. Finaliser l'inscription (profil, adresse, contact d'urgence, profil médical, CGU) via l'API
      let registrationError: unknown = null;
      try {
        await completePatientOnboarding(userId, onboardingPayload);
      } catch (e) {
        registrationError = e;
      }

      if (registrationError) {
        if (import.meta.env.DEV) {
          console.error('Erreur lors de la finalisation:', registrationError);
        }

        // Sauvegarder les données pour récupération ultérieure
        savePendingRegistration({
          userId,
          email: formData.email,
          userType: 'patient',
          profileData: onboardingPayload.profile as unknown as Record<string, unknown>,
        });

        // Ne PAS déconnecter, proposer de réessayer
        toast({
          title: "Finalisation en attente",
          description: "Votre compte est créé mais certaines données n'ont pas pu être sauvegardées.",
          variant: "destructive",
          action: (
            <Button 
              size="sm"
              onClick={() => handleRetryFinalization(userId, onboardingPayload, formData.email)}
            >
              Réessayer
            </Button>
          ),
          duration: 30000,
        });

        setIsSubmitting(false);
        return;
      }

      // ✅ Finalisation réussie : nettoyer le pending_onboarding
      await auth.updateMetadata({
        pending_onboarding: null,
        patient_onboarding_completed: true
      });

      // Nettoyer les données de récupération localStorage
      clearPendingRegistration();

      // ✅ Inscription réussie : reste connecté et redirige vers succès
      toast({
        title: "Inscription réussie !",
        description: "Bienvenue sur Domicares",
      });
      
      // Rediriger vers la page de confirmation avec l'email
      navigate(`/registration-success?type=patient&email=${encodeURIComponent(formData.email)}`, { replace: true });
    } catch (error: unknown) {
      console.error('Erreur inscription:', error);
      const isTimeoutError = error instanceof NetworkTimeoutError;
      toast({
        ...AUTH_MESSAGES.SIGNUP_ERROR,
        description: isTimeoutError 
          ? error.message 
          : ((error instanceof Error ? error.message : "") || AUTH_MESSAGES.SIGNUP_ERROR.defaultDescription),
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMedicalHistoryChange = (condition: string, checked: boolean) => {
    setFormData(prev => ({
      ...prev,
      medicalHistory: checked 
        ? [...prev.medicalHistory, condition]
        : prev.medicalHistory.filter(c => c !== condition)
    }));
  };

  // Fonction de retry manuel de l'edge function
  const handleRetryFinalization = async (userId: string, payload: PatientOnboardingPayload, email: string) => {
    setIsSubmitting(true);

    let error: unknown = null;
    try {
      await completePatientOnboarding(userId, payload as PatientOnboardingPayload);
      await auth.updateMetadata({ pending_onboarding: null, patient_onboarding_completed: true });
    } catch (e) {
      error = e;
    }

    if (error) {
      toast({
        title: "Échec du retry",
        description: errorMessage(error, "Veuillez vous déconnecter et vous reconnecter pour réessayer"),
        variant: "destructive"
      });
    } else {
      // Nettoyer les données de récupération
      clearPendingRegistration();

      toast({
        title: "Finalisation réussie !",
        description: "Bienvenue sur Domicares"
      });
      navigate(`/registration-success?type=patient&email=${encodeURIComponent(email)}`, { replace: true });
    }

    setIsSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-glow/20 to-secondary/10">
      <Header />
      
      <main className="pt-20 sm:pt-24 pb-8 sm:pb-12">
        <div className="container mx-auto px-3 sm:px-4 max-w-2xl">
          <div className="mb-4 sm:mb-6">
            <Button
              variant="ghost"
              onClick={() => navigateToHome(navigate)}
              className="mb-3 sm:mb-4 min-h-[44px]"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Retour
            </Button>
          </div>

          <Card className="shadow-medical">
            <CardHeader className="text-center px-4 sm:px-6">
              <div className="w-14 h-14 sm:w-16 sm:h-16 mx-auto gradient-primary rounded-full flex items-center justify-center mb-3 sm:mb-4">
                <User className="h-7 w-7 sm:h-8 sm:w-8 text-white" />
              </div>
              <CardTitle as="h1" className="text-xl sm:text-2xl font-bold">Inscription Patient</CardTitle>
              <CardDescription className="text-sm sm:text-base">
                Créez votre compte pour accéder aux soins de santé à domicile
              </CardDescription>
            </CardHeader>

            <CardContent className="px-4 sm:px-6">
              <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
                {/* Informations personnelles */}
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold flex items-center">
                    <User className="h-5 w-5 mr-2 text-primary" />
                    Informations personnelles
                  </h2>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="firstName">Prénom *</Label>
                      <Input
                        id="firstName" autoComplete="given-name" {...fieldErrorProps('firstName', validationErrors.firstName)}
                        placeholder="Votre prénom"
                        value={formData.firstName}
                        onChange={(e) => setFormData(prev => ({ ...prev, firstName: e.target.value }))}
                        required
                        className={validationErrors.firstName ? "border-destructive" : ""}
                      />
                      {validationErrors.firstName && (
                        <p id={fieldErrorId('firstName')} className="text-sm text-destructive">{validationErrors.firstName}</p>
                      )}
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="lastName">Nom de famille *</Label>
                      <Input
                        id="lastName" autoComplete="family-name" {...fieldErrorProps('lastName', validationErrors.lastName)}
                        placeholder="Votre nom"
                        value={formData.lastName}
                        onChange={(e) => setFormData(prev => ({ ...prev, lastName: e.target.value }))}
                        required
                        className={validationErrors.lastName ? "border-destructive" : ""}
                      />
                      {validationErrors.lastName && (
                        <p id={fieldErrorId('lastName')} className="text-sm text-destructive">{validationErrors.lastName}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="dateOfBirth">Date de naissance *</Label>
                      <Input
                        id="dateOfBirth" autoComplete="bday" {...fieldErrorProps('dateOfBirth', validationErrors.dateOfBirth)}
                        type="date"
                        value={formData.dateOfBirth}
                        onChange={(e) => setFormData(prev => ({ ...prev, dateOfBirth: e.target.value }))}
                        required
                        className={validationErrors.dateOfBirth ? "border-destructive" : ""}
                      />
                      {validationErrors.dateOfBirth && (
                        <p id={fieldErrorId('dateOfBirth')} className="text-sm text-destructive">{validationErrors.dateOfBirth}</p>
                      )}
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="gender">Sexe *</Label>
                      <Select 
                        value={formData.gender} 
                        onValueChange={(value) => setFormData(prev => ({ ...prev, gender: value }))}
                        required
                      >
                        <SelectTrigger id="gender" {...fieldErrorProps('gender', validationErrors.gender)} className={validationErrors.gender ? "border-destructive" : ""}>
                          <SelectValue placeholder="Sélectionnez" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="homme">Homme</SelectItem>
                          <SelectItem value="femme">Femme</SelectItem>
                        </SelectContent>
                      </Select>
                      {validationErrors.gender && (
                        <p id={fieldErrorId('gender')} className="text-sm text-destructive">{validationErrors.gender}</p>
                      )}
                    </div>
                  </div>

                  <AddressSearchInput
                    id="address"
                    label="Adresse complète"
                    value={formData.address}
                    onChange={(location) => setFormData(prev => ({ ...prev, address: location.address }))}
                    placeholder="Rechercher ou saisir votre adresse (quartier, carré, ville)"
                    required
                    allowFreeText
                    error={validationErrors.address}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="phone">Téléphone *</Label>
                      <PhoneInput
                        id="phone" autoComplete="tel" {...fieldErrorProps('phone', validationErrors.phone)}
                        value={formData.phone}
                        onChange={(value) => setFormData(prev => ({ ...prev, phone: value }))}
                        countryCode="+229"
                        localNumberLength={BENIN_PHONE_LENGTH}
                        validationPattern={BENIN_PHONE_PATTERN}
                        placeholder={BENIN_PHONE_PLACEHOLDER}
                        className={validationErrors.phone ? "border-destructive" : ""}
                      />
                      <p className="text-xs text-muted-foreground">Numéro béninois à 10 chiffres, commençant par 01 (ex. +229 01 97 00 00 00).</p>
                      {validationErrors.phone && (
                        <p id={fieldErrorId('phone')} className="text-sm text-destructive">{validationErrors.phone}</p>
                      )}
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="email">Email *</Label>
                      <Input
                        id="email" autoComplete="email" {...fieldErrorProps('email', validationErrors.email)}
                        type="email"
                        placeholder="votre@email.com"
                        value={formData.email}
                        onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                        required
                        className={validationErrors.email ? "border-destructive" : ""}
                      />
                      {validationErrors.email && (
                        <p id={fieldErrorId('email')} className="text-sm text-destructive">{validationErrors.email}</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Sécurité */}
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold flex items-center">
                    <Shield className="h-5 w-5 mr-2 text-primary" />
                    Sécurité
                  </h2>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="password">Mot de passe *</Label>
                      <PasswordInput
                        id="password" {...fieldErrorProps('password', validationErrors.password)}
                        autoComplete="new-password"
                        placeholder="Min. 8 caractères"
                        value={formData.password}
                        onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                        required
                        className={validationErrors.password ? "border-destructive" : ""}
                      />
                      {validationErrors.password && (
                        <p id={fieldErrorId('password')} className="text-sm text-destructive">{validationErrors.password}</p>
                      )}
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="confirmPassword">Confirmer le mot de passe *</Label>
                      <PasswordInput
                        id="confirmPassword" {...fieldErrorProps('confirmPassword', validationErrors.confirmPassword)}
                        autoComplete="new-password"
                        placeholder="Répétez le mot de passe"
                        value={formData.confirmPassword}
                        onChange={(e) => setFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                        required
                        className={validationErrors.confirmPassword ? "border-destructive" : ""}
                      />
                      {validationErrors.confirmPassword && (
                        <p id={fieldErrorId('confirmPassword')} className="text-sm text-destructive">{validationErrors.confirmPassword}</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Antécédents médicaux */}
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold">Antécédents médicaux</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {medicalConditions.map((condition) => (
                      <div key={condition} className="flex items-center space-x-2">
                        <Checkbox
                          id={condition}
                          checked={formData.medicalHistory.includes(condition)}
                          onCheckedChange={(checked) => handleMedicalHistoryChange(condition, checked as boolean)}
                        />
                        <Label htmlFor={condition} className="text-sm font-normal">
                          {condition}
                        </Label>
                      </div>
                    ))}
                  </div>
                  {formData.medicalHistory.includes(OTHER_MEDICAL_CONDITION) && (
                    <div className="space-y-2">
                      <Label htmlFor="otherMedicalHistory">Précisez l'antécédent *</Label>
                      <Input
                        id="otherMedicalHistory" {...fieldErrorProps('otherMedicalHistory', validationErrors.otherMedicalHistory)}
                        placeholder="Ex. drépanocytose, épilepsie…"
                        value={formData.otherMedicalHistory}
                        maxLength={OTHER_MEDICAL_HISTORY_MAX}
                        onChange={(e) => setFormData(prev => ({ ...prev, otherMedicalHistory: e.target.value }))}
                        className={validationErrors.otherMedicalHistory ? "border-destructive" : ""}
                      />
                      {validationErrors.otherMedicalHistory && (
                        <p id={fieldErrorId('otherMedicalHistory')} className="text-sm text-destructive">{validationErrors.otherMedicalHistory}</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Contact d'urgence */}
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold">Contact d'urgence</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="emergencyContactName">Nom du contact *</Label>
                      <Input
                        id="emergencyContactName" {...fieldErrorProps('emergencyContactName', validationErrors.emergencyContactName)}
                        placeholder="Nom du contact d'urgence"
                        value={formData.emergencyContactName}
                        onChange={(e) => setFormData(prev => ({ ...prev, emergencyContactName: e.target.value }))}
                        required
                        className={validationErrors.emergencyContactName ? "border-destructive" : ""}
                      />
                      {validationErrors.emergencyContactName && (
                        <p id={fieldErrorId('emergencyContactName')} className="text-sm text-destructive">{validationErrors.emergencyContactName}</p>
                      )}
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="emergencyContactPhone">Téléphone du contact *</Label>
                      <PhoneInput
                        id="emergencyContactPhone" {...fieldErrorProps('emergencyContactPhone', validationErrors.emergencyContactPhone)}
                        value={formData.emergencyContactPhone}
                        onChange={(value) => setFormData(prev => ({ ...prev, emergencyContactPhone: value }))}
                        countryCode="+229"
                        localNumberLength={BENIN_PHONE_LENGTH}
                        validationPattern={BENIN_PHONE_PATTERN}
                        placeholder={BENIN_PHONE_PLACEHOLDER}
                        className={validationErrors.emergencyContactPhone ? "border-destructive" : ""}
                      />
                      <p className="text-xs text-muted-foreground">Numéro béninois à 10 chiffres, commençant par 01.</p>
                      {validationErrors.emergencyContactPhone && (
                        <p id={fieldErrorId('emergencyContactPhone')} className="text-sm text-destructive">{validationErrors.emergencyContactPhone}</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Conditions */}
                <div className="space-y-2">
                  <div className="flex items-start space-x-2">
                    <Checkbox
                      id="terms" {...fieldErrorProps('terms', validationErrors.acceptTerms)}
                      checked={formData.acceptTerms}
                      onCheckedChange={(checked) => setFormData(prev => ({ ...prev, acceptTerms: checked as boolean }))}
                      className="mt-1"
                    />
                    {/* Liens dans la phrase : `min-h-0` annule la hauteur tactile de 44 px des boutons sur mobile
                        (index.css), qui coupait la phrase en blocs centrés (exception WCAG 2.5.8 des liens en ligne). */}
                    <Label htmlFor="terms" className="text-sm leading-relaxed">
                      J'accepte les{" "}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          termsDialogs.openCGU();
                        }}
                        className="inline min-h-0 text-left align-baseline text-primary hover:underline font-medium"
                      >
                        Conditions Générales d'Utilisation
                      </button>{" "}
                      et la{" "}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          termsDialogs.openPrivacy();
                        }}
                        className="inline min-h-0 text-left align-baseline text-primary hover:underline font-medium"
                      >
                        Politique de Confidentialité
                      </button>
                    </Label>
                  </div>
                  {validationErrors.acceptTerms && (
                    <p id={fieldErrorId('terms')} className="text-sm text-destructive">{validationErrors.acceptTerms}</p>
                  )}
                </div>

                {/* Dialogues des termes */}
                <TermsDialog
                  open={termsDialogs.isOpen('cgu')}
                  onOpenChange={termsDialogs.closeDialog}
                  type="cgu"
                />
                <TermsDialog
                  open={termsDialogs.isOpen('privacy')}
                  onOpenChange={termsDialogs.closeDialog}
                  type="privacy"
                />

                <Button
                  type="submit"
                  variant="patient"
                  size="xl"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Inscription en cours..." : "Créer mon compte patient"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}