import type { PractitionerProfile } from "@/types/practitioner";
import { errorMessage } from '@/lib/api';
import { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle, XCircle, Clock, AlertCircle,
  RefreshCw, User, Copy, Check, Loader2, FileCheck, Info
} from "lucide-react";
import { AvatarUpload } from "@/components/dashboard/AvatarUpload";
import { professionalNumbersError } from "@/lib/practitioner-validation";

const BIO_MAX_LENGTH = 500;

const professionalForm = (data: PractitionerProfile) => ({
  bio: data.bio || "",
  diplomas: data.diplomas?.join(", ") || "",
  languages: data.languages?.join(", ") || "",
  years_experience: (data.years_experience || 0) as number | "",
  intervention_radius: (data.intervention_radius || 10) as number | "",
  communes_served: data.communes_served?.join(", ") || "",
  license_number: data.license_number || "",
});

interface ProfessionalProfileSectionProps {
  practitionerId: string;
  practitionerData: PractitionerProfile;
  isCoach?: boolean;
}

export function ProfessionalProfileSection({ practitionerId, practitionerData, isCoach = false }: ProfessionalProfileSectionProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [documentState, setDocumentState] = useState({
    idDocument: practitionerData?.id_document_url ?? null,
    licenseDocument: practitionerData?.license_document_url ?? null,
    insuranceDocument: practitionerData?.insurance_document_url ?? null,
  });

  const [formData, setFormData] = useState({
    bio: "",
    diplomas: "",
    languages: "",
    years_experience: 0 as number | "",
    intervention_radius: 10 as number | "",
    communes_served: "",
    license_number: "",
  });

  // Hors édition, le formulaire suit les données enregistrées. Pendant l'édition, un rechargement (dépôt d'un
  // document ou d'une photo sur le même onglet) ne remplace pas la saisie ; « Annuler » la rétablit (document 15 §47).
  useEffect(() => {
    if (practitionerData && !isEditing) setFormData(professionalForm(practitionerData));
  }, [practitionerData, isEditing]);

  useEffect(() => {
    setDocumentState({
      idDocument: practitionerData?.id_document_url ?? null,
      licenseDocument: practitionerData?.license_document_url ?? null,
      insuranceDocument: practitionerData?.insurance_document_url ?? null,
    });
  }, [practitionerData]);

  // Calcul de la complétion du profil
  const profileCompletion = useMemo(() => {
    if (!practitionerData) return { percentage: 0, completed: 0, total: 10 };

    const fields = [
      { name: 'bio', value: practitionerData.bio },
      { name: 'diplomas', value: practitionerData.diplomas?.length > 0 },
      { name: 'languages', value: practitionerData.languages?.length > 0 },
      { name: 'years_experience', value: practitionerData.years_experience > 0 },
      { name: 'license_number', value: practitionerData.license_number },
      { name: 'intervention_radius', value: practitionerData.intervention_radius > 0 },
      { name: 'communes_served', value: practitionerData.communes_served?.length > 0 },
      { name: 'id_document', value: practitionerData.id_document_url },
      { name: 'license_document', value: practitionerData.license_document_url },
      { name: 'insurance_document', value: practitionerData.insurance_document_url },
    ];

    const completed = fields.filter(f => !!f.value).length;
    const total = fields.length;
    const percentage = Math.round((completed / total) * 100);

    return { percentage, completed, total };
  }, [practitionerData]);

  // Compter les documents téléchargés
  const documentsCount = useMemo(() => {
    let count = 0;
    if (documentState.idDocument) count++;
    if (documentState.licenseDocument) count++;
    if (documentState.insuranceDocument) count++;
    return count;
  }, [documentState]);

  // Fonction de copie
  const handleCopy = async (text: string, fieldName: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
      toast({
        title: "Copié",
        description: "Le contenu a été copié dans le presse-papiers.",
      });
    } catch {
      toast({
        title: "Erreur",
        description: "Impossible de copier le contenu.",
        variant: "destructive",
      });
    }
  };

  // Fonction de rafraîchissement
  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ["practitioner", practitionerData?.user_id] });
      toast({
        title: "Actualisé",
        description: "Les données ont été rafraîchies.",
      });
    } catch {
      toast({
        title: "Erreur",
        description: "Impossible de rafraîchir les données.",
        variant: "destructive",
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  /** Champ numérique : vide conservé tel quel (contrôlé avant l'envoi), jamais NaN. */
  const numberInput = (value: string): number | "" => (value === "" ? "" : Number(value));

  const handleSave = async () => {
    const numbersError = professionalNumbersError({
      yearsExperience: formData.years_experience,
      interventionRadius: formData.intervention_radius,
    });
    if (numbersError) {
      toast({ title: "Erreur", description: numbersError, variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      if (!practitionerData?.user_id) {
        throw new Error("Identifiant utilisateur introuvable");
      }

      await api.patch('/practitioners/me', {
        bio: formData.bio,
        diplomas: formData.diplomas.split(",").map((d) => d.trim()).filter(Boolean),
        languages: formData.languages.split(",").map((l) => l.trim()).filter(Boolean),
        yearsExperience: formData.years_experience,
        interventionRadius: formData.intervention_radius,
        communesServed: formData.communes_served.split(",").map((c) => c.trim()).filter(Boolean),
        licenseNumber: formData.license_number || null,
      });
      // Données affichées (complétion, autres sections) rechargées avant de quitter l'édition.
      await queryClient.invalidateQueries({ queryKey: ["practitioner", practitionerData.user_id] });
      toast({
        title: "Profil mis à jour",
        description: "Vos informations professionnelles ont été sauvegardées.",
      });
      setIsEditing(false);
    } catch (error) {
      toast({
        title: "Erreur",
        description: errorMessage(error, "Impossible de mettre à jour le profil."),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // ✅ CORRECTION P0-3: Seul "approved" est un statut KYC valide en base de données
  const isKYCValidated = () => {
    const status = practitionerData?.kyc_status || "pending";
    return status === "approved";
  };

  const getKYCStatusBadge = () => {
    const status = practitionerData?.kyc_status || "pending";
    // Statuts KYC selon la base de données: pending, incomplete, rejected, approved
    const config = {
      pending: { icon: Clock, variant: "secondary" as const, label: "En attente" },
      approved: { icon: CheckCircle, variant: "default" as const, label: "Validé" },
      rejected: { icon: XCircle, variant: "destructive" as const, label: "Refusé" },
      incomplete: { icon: AlertCircle, variant: "outline" as const, label: "Incomplet" },
    };
    const { icon: Icon, variant, label } = config[status as keyof typeof config] || config.pending;
    
    return (
      <Badge variant={variant} className="gap-1">
        <Icon className="h-3 w-3" />
        {label}
      </Badge>
    );
  };

  // Skeleton loading
  if (!practitionerData) {
    return (
      <div className="space-y-6">
        {/* Skeleton en-tête */}
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-8 w-48 mb-2" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-28" />
        </div>

        {/* Skeleton complétion */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-2 w-full" />
          </CardContent>
        </Card>

        {/* Skeleton KYC */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <Skeleton className="h-6 w-40 mb-2" />
                <Skeleton className="h-4 w-56" />
              </div>
              <Skeleton className="h-6 w-24" />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i}>
                <Skeleton className="h-4 w-32 mb-2" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Skeleton profil */}
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-40 mb-2" />
            <Skeleton className="h-4 w-48" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Photo de profil */}
      <Card>
        <CardContent className="py-6 flex justify-center">
          <AvatarUpload
            userId={practitionerData?.user_id || ""}
            currentImageUrl={practitionerData?.image}
            userName={practitionerData?.name || ""}
            editable={!isKYCValidated()}
            onImageUploaded={async (path) => {
              // L'API met à jour profiles.avatar_url et synchronise practitioners.image
              await api.patch('/profile', { avatarUrl: path });
              
              queryClient.invalidateQueries({ queryKey: ["practitioner", practitionerData?.user_id] });
            }}
          />
        </CardContent>
      </Card>

      {/* En-tête global */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold flex flex-wrap items-center gap-2">
            <User className="h-6 w-6" />
            Profil professionnel
            {profileCompletion.percentage === 100 && (
              <Badge className="bg-green-500">Complet</Badge>
            )}
          </h2>
          <p className="text-muted-foreground">
            Gérez vos informations et documents professionnels
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isRefreshing}
          aria-label="Actualiser le profil professionnel"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
          Actualiser
        </Button>
      </div>

      {/* Barre de complétion */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium flex items-center gap-2">
              <FileCheck className="h-4 w-4" />
              Complétion du profil
            </span>
            <span className="text-sm text-muted-foreground">
              {profileCompletion.completed}/{profileCompletion.total} champs
            </span>
          </div>
          <Progress value={profileCompletion.percentage} className="h-2" aria-label="Complétion du profil" />
          <p className="text-xs text-muted-foreground mt-2">
            {profileCompletion.percentage < 100
              ? `Complétez votre profil pour améliorer votre visibilité (${profileCompletion.percentage}%)`
              : "Votre profil est complet !"}
          </p>
        </CardContent>
      </Card>

      {/* Statut KYC */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2">
                Statut d'agrément
                <Badge variant="outline">{documentsCount}/3 documents</Badge>
              </CardTitle>
              <CardDescription>Validation de vos documents professionnels</CardDescription>
            </div>
            {getKYCStatusBadge()}
          </div>
        </CardHeader>
        <CardContent>
          {isKYCValidated() && (
            <div className="bg-primary/10 text-primary p-4 rounded-lg flex items-start gap-3 mb-4">
              <CheckCircle className="h-5 w-5 mt-0.5" />
              <div>
                <p className="font-medium">Dossier validé</p>
                <p className="text-sm mt-1">
                  Votre dossier a été validé. Vous ne pouvez plus modifier vos documents, uniquement les consulter.
                </p>
              </div>
            </div>
          )}

          {!practitionerData?.can_accept_missions && !isKYCValidated() && (
            <div className="bg-destructive/10 text-destructive p-4 rounded-lg flex items-start gap-3">
              <AlertCircle className="h-5 w-5 mt-0.5" />
              <div>
                <p className="font-medium">Acceptation de missions bloquée</p>
                <p className="text-sm mt-1">
                  Vous ne pouvez pas accepter de missions tant que votre profil n'est pas validé. Vous pouvez resoummettre votre dossier avec de nouveaux documents.
                </p>
              </div>
            </div>
          )}
          
          {practitionerData?.kyc_comment && (
            <div className="mt-4 p-4 bg-muted rounded-lg">
              <p className="text-sm font-medium mb-1">Commentaire de l'administrateur</p>
              <p className="text-sm text-muted-foreground">{practitionerData.kyc_comment}</p>
            </div>
          )}

          {/* Les documents se consultent et se remplacent dans la section « Documents KYC » : une seconde
              série de champs fichier et de boutons « Voir » faisait doublon sur le même écran. */}
          <p className="mt-4 text-sm text-muted-foreground flex items-start gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            Consultez, envoyez ou remplacez vos documents dans la section « Documents KYC ».
          </p>
        </CardContent>
      </Card>

      {/* Profil professionnel */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <CardTitle>Profil professionnel</CardTitle>
              <CardDescription>Vos informations et compétences</CardDescription>
            </div>
            {!isKYCValidated() && (
              <>
                {!isEditing ? (
                  <Button onClick={() => setIsEditing(true)}>Modifier</Button>
                ) : (
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setIsEditing(false)} disabled={loading}>
                      Annuler
                    </Button>
                    <Button onClick={handleSave} disabled={loading}>
                      {loading ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Enregistrement...
                        </>
                      ) : (
                        "Sauvegarder"
                      )}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label htmlFor="bio">Biographie</Label>
              <span className={`text-xs ${formData.bio.length > BIO_MAX_LENGTH ? 'text-destructive' : 'text-muted-foreground'}`}>
                {formData.bio.length}/{BIO_MAX_LENGTH}
              </span>
            </div>
            <Textarea
              id="bio"
              value={formData.bio}
              onChange={(e) => setFormData({ ...formData, bio: e.target.value.slice(0, BIO_MAX_LENGTH) })}
              disabled={!isEditing || isKYCValidated()}
              rows={4}
              placeholder="Présentez votre parcours et votre approche..."
              className={formData.bio.length > BIO_MAX_LENGTH * 0.9 ? 'border-orange-500' : ''}
            />
          </div>
          
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="diplomas">Diplômes (séparés par des virgules)</Label>
              <Input
                id="diplomas"
                value={formData.diplomas}
                onChange={(e) => setFormData({ ...formData, diplomas: e.target.value })}
                disabled={!isEditing || isKYCValidated()}
                placeholder="Master en Soins Infirmiers, ..."
              />
            </div>
            <div>
              <Label htmlFor="languages">Langues (séparées par des virgules)</Label>
              <Input
                id="languages"
                value={formData.languages}
                onChange={(e) => setFormData({ ...formData, languages: e.target.value })}
                disabled={!isEditing || isKYCValidated()}
                placeholder="Français, Anglais, ..."
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="experience">Années d'expérience</Label>
              <Input
                id="experience"
                type="number"
                min={0}
                max={70}
                step={1}
                inputMode="numeric"
                value={formData.years_experience}
                onChange={(e) => setFormData({ ...formData, years_experience: numberInput(e.target.value) })}
                disabled={!isEditing || isKYCValidated()}
              />
            </div>
            <div>
              <Label htmlFor="license">Numéro d'agrément</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="license"
                  value={formData.license_number}
                  onChange={(e) => setFormData({ ...formData, license_number: e.target.value })}
                  disabled={!isEditing || isKYCValidated()}
                  placeholder="N° d'agrément"
                />
                {formData.license_number && !isEditing && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button aria-label="Copier le numéro d'agrément"
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => handleCopy(formData.license_number, 'license')}
                        >
                          {copiedField === 'license' ? (
                            <Check className="h-4 w-4 text-green-500" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Copier le numéro</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </div>
            </div>
          </div>

          <div>
            <Label htmlFor="radius">Rayon d'intervention (km)</Label>
            <Input
              id="radius"
              type="number"
              min={1}
              max={100}
              step={1}
              inputMode="numeric"
              value={formData.intervention_radius}
              onChange={(e) => setFormData({ ...formData, intervention_radius: numberInput(e.target.value) })}
              disabled={!isEditing || isKYCValidated()}
            />
          </div>

          <div>
            <Label htmlFor="communes">Communes desservies (séparées par des virgules)</Label>
            <Textarea
              id="communes"
              value={formData.communes_served}
              onChange={(e) => setFormData({ ...formData, communes_served: e.target.value })}
              disabled={!isEditing || isKYCValidated()}
              rows={2}
              placeholder="Paris 15e, Issy-les-Moulineaux, ..."
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}