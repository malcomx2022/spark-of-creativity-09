import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Heart, User, Stethoscope, Clock, Shield, CheckCircle, Star, Phone, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { usePublicConfig } from "@/hooks/usePublicConfig";
import type { PublicConfig } from "@/lib/public-config";
import { Helmet } from "react-helmet-async";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import UserTypeCard from "@/components/UserTypeCard";
import heroImage from "@/assets/visuels/accueil-soin-domicile.webp";
import circlesMotif from "@/assets/illustrations/motif-cercles.svg";
import circlesMotifDark from "@/assets/illustrations/motif-cercles-sombre.svg";
import { BackgroundMotif } from "@/components/Illustration";
import { useAuthUser } from "@/hooks/useAuthUser";
import { getDashboardPathForUser } from "@/lib/dashboardNavigation";
import { api } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { ROUTES } from "@/lib/routes";
import { usePublicStats } from "@/hooks/usePublicStats";
import { SITE_HOST } from '@/lib/contact';

const HeroImage = () => {
  const [imageError, setImageError] = useState(false);

  return (
    <div className="relative z-10">
      {!imageError ? (
        <img
          src={heroImage}
          alt="Une infirmière prend la tension d'une patiente âgée dans son salon, à Cotonou"
          className="rounded-2xl shadow-2xl animate-float w-full h-auto"
          loading="eager"
          decoding="async"
          width="1280"
          height="853"
          fetchPriority="high"
          onError={() => setImageError(true)}
        />
      ) : (
        <div className="w-full h-96 bg-gradient-primary rounded-2xl flex items-center justify-center text-white">
          <div className="text-center">
            <Stethoscope className="h-24 w-24 mx-auto mb-4" />
            <p className="text-xl font-semibold">Soins à domicile</p>
            <p className="text-sm opacity-80">DomiCares - Afrique</p>
          </div>
        </div>
      )}
    </div>
  );
};

// URL de base du site pour les meta tags
const SITE_URL = import.meta.env.VITE_SITE_URL || `https://${SITE_HOST}`;
const OG_IMAGE_URL = `${SITE_URL}/og-image.jpg`;

const selectFeatures = (config: PublicConfig) => config.features ?? {};

const Index = () => {
  const navigate = useNavigate();
  const { data: user } = useAuthUser();
  const [dashboardLoading, setDashboardLoading] = useState(false);

  // Fonctionnalités de la page d'accueil (system_config), lues dans la configuration publique partagée.
  const { data: enabledFeatures } = usePublicConfig(selectFeatures);

  // Utilisation des statistiques publiques sécurisées
  const { data: publicStats, isLoading: statsLoading } = usePublicStats();

  const realStats = {
    practitioners: publicStats?.practitioners_count || 0,
    patients: publicStats?.patients_count || 0,
    coaches: publicStats?.coaches_count || 0,
  };

  const handleDashboardClick = async () => {
    if (!user?.id) {
      toast({
        title: 'Erreur',
        description: 'Vous devez être connecté pour accéder au tableau de bord.',
        variant: 'destructive'
      });
      return;
    }

    setDashboardLoading(true);
    try {
      const path = await getDashboardPathForUser(user.id);
      navigate(path);
    } catch (error) {
      toast({
        title: 'Erreur',
        description: 'Impossible de charger votre tableau de bord. Réessayez.',
        variant: 'destructive'
      });
    } finally {
      setDashboardLoading(false);
    }
  };

  const patientFeatures = [
    enabledFeatures?.feature_consultation_247 && "Consultation à domicile 24/7",
    "Professionnels certifiés",
    "Suivi médical personnalisé",
    enabledFeatures?.feature_mobile_money && "Paiement sécurisé Mobile Money",
    enabledFeatures?.feature_geolocation && "Géolocalisation en temps réel"
  ].filter(Boolean) as string[];

  const practitionerFeatures = [
    "Rejoignez un réseau professionnel",
    "Gestion d'agenda intelligente",
    "Paiements automatisés (63%)",
    enabledFeatures?.feature_continuous_training && "Formation continue",
    "Support technique 24/7"
  ].filter(Boolean) as string[];

  return (
    <>
      <Helmet>
        <title>DomiCares - Soins de santé à domicile en Afrique | 24/7</title>
        <meta 
          name="description" 
          content="Consultez un professionnel de santé certifié à domicile. Médecins, infirmiers, kinésithérapeutes disponibles 24/7 au Bénin. Paiement Mobile Money sécurisé." 
        />
        <meta name="keywords" content="soins domicile, médecin domicile, infirmier domicile, kinésithérapeute, santé Bénin, santé Afrique" />
        
        {/* Open Graph */}
        <meta property="og:title" content="DomiCares - Soins de santé à domicile 24/7" />
        <meta property="og:description" content="Consultez un professionnel de santé certifié directement chez vous en Afrique." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={SITE_URL} />
        <meta property="og:image" content={OG_IMAGE_URL} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:locale" content="fr_FR" />
        <meta property="og:site_name" content="DomiCares" />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="DomiCares - Soins de santé à domicile" />
        <meta name="twitter:description" content="Professionnels de santé certifiés à domicile 24/7" />
        <meta name="twitter:image" content={OG_IMAGE_URL} />

        {/* Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "MedicalBusiness",
            "name": "DomiCares",
            "description": "Plateforme de soins de santé à domicile en Afrique",
            "url": SITE_URL,
            "image": OG_IMAGE_URL,
            "address": {
              "@type": "PostalAddress",
              "addressCountry": "BJ",
              "addressLocality": "Cotonou",
              "addressRegion": "Littoral"
            },
            "priceRange": "$$",
            "openingHours": "Mo-Su 00:00-23:59",
            "availableService": [
              {
                "@type": "MedicalProcedure",
                "name": "Consultation médicale à domicile"
              },
              {
                "@type": "MedicalProcedure",
                "name": "Soins infirmiers à domicile"
              },
              {
                "@type": "MedicalProcedure",
                "name": "Kinésithérapie à domicile"
              }
            ],
            ...(realStats?.patients > 0 && {
              "aggregateRating": {
                "@type": "AggregateRating",
                "ratingValue": "4.5",
                "bestRating": "5",
                "worstRating": "1",
                "ratingCount": realStats.patients.toString()
              }
            })
          })}
        </script>
      </Helmet>

      <div className="min-h-screen bg-gradient-to-br from-primary-glow/10 to-secondary/5">
        <Header />

      {/* Zone principale unique de la page (repère <main>), entre l'en-tête et le pied de page. */}
      <main>
      {/* Hero Section */}
      <section className="pt-20 sm:pt-24 pb-12 sm:pb-16">
        <div className="container mx-auto px-3 sm:px-4">
          <div className="grid lg:grid-cols-2 gap-8 sm:gap-12 items-center">
            <div className="space-y-6 sm:space-y-8">
              <div className="space-y-3 sm:space-y-4">
                <h1 className="text-3xl sm:text-4xl lg:text-6xl font-bold text-foreground leading-tight">
                  Des soins de santé{" "}
                  <span className="gradient-primary bg-clip-text text-transparent">
                    à domicile
                  </span>
                </h1>
                <p className="text-base sm:text-lg lg:text-xl text-muted-foreground leading-relaxed">
                  Consultez un professionnel de santé certifié directement chez vous. 
                  Médecins, infirmiers, kinésithérapeutes disponibles 24/7 en Afrique.
                </p>
              </div>

              {user ? (
                <div className="flex justify-center">
                  <Button 
                    size="xl" 
                    onClick={handleDashboardClick}
                    disabled={dashboardLoading}
                  >
                    {dashboardLoading ? (
                      <>
                        <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                        Chargement...
                      </>
                    ) : (
                      'Mon tableau de bord'
                    )}
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                  <Button
                    variant="medical"
                    size="xl"
                    onClick={() => navigate(ROUTES.SIGNUP_PATIENT)}
                    className="flex-1 min-h-[52px] text-base sm:text-lg"
                  >
                    <User className="h-5 w-5 mr-2" />
                    Je suis patient
                  </Button>
                  <Button
                    variant="practitioner"
                    size="xl"
                    onClick={() => navigate(ROUTES.SIGNUP_PRACTITIONER)}
                    className="flex-1 min-h-[52px] text-base sm:text-lg"
                  >
                    <Stethoscope className="h-5 w-5 mr-2" />
                    Je suis praticien
                  </Button>
                  </div>
                </>
              )}

              {/* Stats — temporairement masquées */}
              {/* <div className="grid grid-cols-3 gap-6 pt-8">
                <div className="text-center">
                  {statsLoading ? (
                    <Skeleton className="h-8 w-16 mx-auto mb-1" />
                  ) : (
                    <div className="text-2xl font-bold text-primary">
                      {realStats.practitioners}+
                    </div>
                  )}
                  <div className="text-sm text-muted-foreground">Praticiens certifiés</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-secondary">24/7</div>
                  <div className="text-sm text-muted-foreground">Disponibilité</div>
                </div>
                <div className="text-center">
                  {statsLoading ? (
                    <Skeleton className="h-8 w-16 mx-auto mb-1" />
                  ) : (
                    <div className="text-2xl font-bold text-primary">
                      {realStats.patients}+
                    </div>
                  )}
                  <div className="text-sm text-muted-foreground">Patients</div>
                </div>
              </div> */}
            </div>

            <div className="relative hidden lg:block">
              <HeroImage />
              <div className="absolute -top-4 -right-4 w-full h-full bg-gradient-primary rounded-2xl opacity-20 blur-xl" />
            </div>
          </div>
        </div>
      </section>

      {/* User Type Selection */}
      {!user && (
        <section id="services" className="relative isolate overflow-hidden py-12 md:py-16 bg-white/50 px-4 sm:px-6" aria-label="Choisissez votre profil">
          {/* Lot P2 (docs/design/01) : motif de cercles du logo en fond. */}
          <BackgroundMotif src={circlesMotif} />
          <div className="container mx-auto">
            <div className="text-center mb-12">
              <h2 className="text-3xl lg:text-4xl font-bold text-foreground mb-4">
                Choisissez votre profil
              </h2>
              <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                Que vous soyez patient en quête de soins ou professionnel de santé, 
                DomiCares vous accompagne.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
              <UserTypeCard
                title="Patient"
                description="Accédez aux soins de santé à domicile"
                icon={User}
                features={patientFeatures}
                buttonText="Commencer en tant que patient"
                variant="patient"
                onSelect={() => navigate(ROUTES.SIGNUP_PATIENT)}
              />

              <UserTypeCard
                title="Praticien"
                description="Rejoignez notre réseau professionnel"
                icon={Stethoscope}
                features={practitionerFeatures}
                buttonText="Rejoindre comme praticien"
                variant="practitioner"
                onSelect={() => navigate(ROUTES.SIGNUP_PRACTITIONER)}
              />
            </div>
          </div>
        </section>
      )}

      {/* How it Works */}
      <section id="how-it-works" className="py-12 sm:py-16" aria-label="Comment ça marche">
        <div className="container mx-auto px-3 sm:px-4">
          <div className="text-center mb-8 sm:mb-12">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground mb-3 sm:mb-4">
              Comment ça marche ?
            </h2>
            <p className="text-base sm:text-lg md:text-xl text-muted-foreground px-4">
              Un processus simple et sécurisé en 4 étapes
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            {[
              {
                icon: User,
                title: "1. Inscription",
                description: user 
                  ? "Vous êtes déjà inscrit ! Demandez un rendez-vous dès maintenant." 
                  : "Créez votre profil et complétez le questionnaire médical en 2 minutes"
              },
              {
                icon: CheckCircle,
                title: "2. Évaluation",
                description: "Notre système intelligent évalue vos besoins et détecte les urgences médicales"
              },
              {
                icon: Stethoscope,
                title: "3. Réservation",
                description: statsLoading
                  ? "Praticiens certifiés disponibles dans votre zone"
                  : `${realStats.practitioners || 'Des'} praticiens certifiés disponibles dans votre zone`
              },
              {
                icon: Heart,
                title: "4. Soins",
                description: "Recevez vos soins à domicile avec suivi GPS en temps réel du praticien"
              }
            ].map((step, index) => (
              <Card key={index} className="text-center shadow-medical hover:shadow-glow transition-all duration-300">
                <CardHeader>
                  <div className="w-16 h-16 mx-auto gradient-primary rounded-full flex items-center justify-center mb-4">
                    <step.icon className="h-8 w-8 text-white" />
                  </div>
                  <CardTitle className="text-lg">{step.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{step.description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Services rapides */}
      <section id="quick-access" className="py-12 sm:py-16 bg-gradient-to-br from-secondary/10 to-primary-glow/5" aria-label="Accès rapide aux services">
        <div className="container mx-auto px-3 sm:px-4">
          <div className="text-center mb-8 sm:mb-12">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground mb-3 sm:mb-4">
              Accédez rapidement à nos services
            </h2>
            <p className="text-base sm:text-lg md:text-xl text-muted-foreground px-4">
              Trouvez le professionnel qu'il vous faut
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            <Card className="hover:shadow-lg transition-shadow cursor-pointer group" onClick={() => navigate(ROUTES.SEARCH_PRACTITIONERS)}>
              <CardHeader>
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-16 h-16 gradient-primary rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Stethoscope className="h-8 w-8 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-2xl">Praticiens médicaux</CardTitle>
                    <CardDescription>Médecins, infirmiers, kinés</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground mb-4">
                  Consultations à domicile, soins infirmiers, rééducation et plus encore
                </p>
                <Button className="w-full" variant="medical">
                  <Stethoscope className="mr-2 h-4 w-4" />
                  Rechercher un praticien
                </Button>
              </CardContent>
            </Card>

            <Card className="hover:shadow-lg transition-shadow cursor-pointer group" onClick={() => navigate(ROUTES.SEARCH_COACHES)}>
              <CardHeader>
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-16 h-16 bg-gradient-to-br from-green-500 to-green-600 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Heart className="h-8 w-8 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-2xl">Coachs sportifs</CardTitle>
                    <CardDescription>Séances groupe & individuelles</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground mb-4">
                  Remise en forme, coaching personnalisé, séances de groupe dynamiques
                </p>
                <Button className="w-full bg-green-700 hover:bg-green-800">
                  <Heart className="mr-2 h-4 w-4" />
                  Trouver un coach
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-16 bg-white/50" aria-label="Pourquoi choisir DomiCares">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-bold text-foreground mb-4">
              Pourquoi choisir DomiCares ?
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              {
                icon: Shield,
                title: "Sécurisé & Certifié",
                description: "Tous nos praticiens sont vérifiés et certifiés par les ordres professionnels"
              },
              {
                icon: Clock,
                title: "Disponible 24/7",
                description: "Service d'urgence et consultations programmées disponibles à tout moment"
              },
              {
                icon: Star,
                title: "Qualité garantie",
                description: "Système d'évaluation et de notation pour assurer la meilleure qualité de soins"
              },
              {
                icon: Heart,
                title: "Suivi personnalisé",
                description: "Historique médical et suivi continu de votre état de santé"
              },
              {
                icon: Phone,
                title: "Support 24/7",
                description: "Équipe de support technique et médicale disponible en permanence"
              },
              {
                icon: CheckCircle,
                title: "Paiement sécurisé",
                description: "Paiements Mobile Money et cartes bancaires avec commission transparente"
              }
            ].map((feature, index) => (
              <Card key={index} className="shadow-medical hover:shadow-glow transition-all duration-300">
                <CardHeader>
                  <feature.icon className="h-10 w-10 text-primary mb-2" />
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{feature.description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="relative isolate overflow-hidden py-12 md:py-16 gradient-hero px-4 sm:px-6">
        {/* Lot P2 : cercles blancs à 6–8 % d'opacité, le texte blanc garde son contraste. */}
        <BackgroundMotif src={circlesMotifDark} />
        <div className="container mx-auto text-center">
          <div className="max-w-3xl mx-auto space-y-6 md:space-y-8">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white">
              Prêt à commencer ?
            </h2>
            <p className="text-base sm:text-lg lg:text-xl text-white/90">
              Rejoignez des milliers d'utilisateurs qui font confiance à DomiCares 
              pour leurs soins de santé à domicile.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              {!user ? (
                <Button
                  variant="secondary"
                  size="xl"
                  onClick={() => navigate(ROUTES.SIGNUP_PATIENT)}
                  className="bg-white text-primary hover:bg-white/90"
                >
                  <User className="h-5 w-5 mr-2" />
                  Créer mon compte gratuit
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="xl"
                  onClick={handleDashboardClick}
                  disabled={dashboardLoading}
                  className="bg-white text-primary hover:bg-white/90"
                >
                  {dashboardLoading ? (
                    <>
                      <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                      Chargement...
                    </>
                  ) : (
                    'Accéder à mon espace'
                  )}
                </Button>
              )}
              <Button
                variant="ghost"
                size="xl"
                className="border-2 border-white text-white hover:bg-white hover:!text-primary transition-colors"
                onClick={() => navigate(ROUTES.SERVICES)}
              >
                En savoir plus
              </Button>
            </div>
          </div>
        </div>
      </section>
      </main>

        <Footer />
      </div>
    </>
  );
};

export default Index;
