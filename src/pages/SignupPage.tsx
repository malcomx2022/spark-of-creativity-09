import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, User, Stethoscope } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthUser } from "@/hooks/useAuthUser";
import { getDashboardPathForUser } from "@/lib/dashboardNavigation";
import Header from "@/components/Header";
import UserTypeCard from "@/components/UserTypeCard";
import { BackgroundMotif } from "@/components/Illustration";
import circlesMotif from "@/assets/illustrations/motif-cercles.svg";

export default function SignupPage() {
  const navigate = useNavigate();
  const { data: user, isLoading } = useAuthUser();

  useEffect(() => {
    if (!isLoading && user) {
      getDashboardPathForUser(user.id).then((path) => {
        navigate(path, { replace: true });
      });
    }
  }, [user, isLoading, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="flex items-center justify-center min-h-[80vh] p-4">
          <div className="w-full max-w-4xl space-y-4">
            <Skeleton className="h-12 w-3/4 mx-auto" />
            <Skeleton className="h-6 w-2/3 mx-auto" />
            <div className="grid md:grid-cols-2 gap-6 mt-12">
              <Skeleton className="h-64 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-screen bg-gradient-to-br from-primary-glow/20 to-secondary/10">
      {/* Lot P1 (docs/design/01) : motif de cercles du logo en fond. */}
      <BackgroundMotif src={circlesMotif} />
      <Header />

      <main className="pt-24 pb-12">
        <div className="container mx-auto px-4 max-w-4xl">
          <div className="mb-6">
            <Button
              variant="ghost"
              onClick={() => navigate("/")}
              className="mb-4"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Retour
            </Button>
          </div>

          <div className="text-center mb-12">
            <h1 className="text-4xl font-bold mb-4">Créer un compte</h1>
            <p className="text-lg text-muted-foreground">
              Choisissez votre type de compte pour commencer
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <UserTypeCard
              titleAs="h2"
              title="Patient"
              description="Accédez aux soins de santé à domicile, prenez rendez-vous et gérez vos consultations"
              icon={User}
              buttonText="S'inscrire comme Patient"
              variant="patient"
              onSelect={() => navigate("/signup/patient")}
              features={[
                "Prise de rendez-vous en ligne",
                "Suivi de vos consultations",
                "Dossier médical sécurisé",
                "Paiement en ligne"
              ]}
            />

            <UserTypeCard
              titleAs="h2"
              title="Praticien"
              description="Rejoignez notre réseau de professionnels de santé certifiés et développez votre activité"
              icon={Stethoscope}
              buttonText="S'inscrire comme Praticien"
              variant="practitioner"
              onSelect={() => navigate("/signup/practitioner")}
              features={[
                "Gestion de votre agenda",
                "Suivi des patients",
                "Paiements sécurisés",
                "Visibilité auprès des patients"
              ]}
            />
          </div>
        </div>
      </main>
    </div>
  );
}