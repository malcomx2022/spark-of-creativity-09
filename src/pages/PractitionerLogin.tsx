import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Stethoscope } from "lucide-react";
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import Header from "@/components/Header";
import { AuthIllustrationPanel } from "@/components/Illustration";
import practitionerIllustration from "@/assets/visuels/connexion-praticien.webp";
import { auth, errorMessage } from "@/lib/api";
import { AUTH_MESSAGES } from "@/lib/auth-constants";
import { navigateToHome, navigateToDashboard } from "@/lib/auth-navigation";
import { withTimeout, NetworkTimeoutError } from "@/lib/network-timeout";
import { z } from "zod";
import { postLoginPath } from "@/lib/return-path";

const loginSchema = z.object({
  email: z.string().email("Email invalide").max(255, "Email trop long"),
  password: z.string().min(1, "Mot de passe requis"),
});

export default function PractitionerLogin() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation des données
    const validation = loginSchema.safeParse(formData);
    if (!validation.success) {
      toast({
        title: "Erreur de validation",
        description: validation.error.issues[0].message,
        variant: "destructive"
      });
      return;
    }
    
    setIsSubmitting(true);

    try {
      try {
        await withTimeout(
          auth.signInWithPassword({
            email: formData.email.trim().toLowerCase(),
            password: formData.password,
          })
        );
      } catch (error) {
        toast({
          ...AUTH_MESSAGES.LOGIN_ERROR,
          description: errorMessage(error, AUTH_MESSAGES.LOGIN_ERROR.defaultDescription),
          variant: "destructive"
        });
        setIsSubmitting(false);
        return;
      }

      // Rôle résolu côté serveur (GET /api/auth/me)
      const me = await auth.me({ force: true });
      const isSuperAdmin = me?.adminRoles.includes('super_admin') ?? false;
      const practitionerData = me?.role === 'practitioner' || me?.role === 'coach' ? { practitioner_type: me.role === 'coach' ? 'coach_sportif' : me.practitionerType ?? 'autre' } : null;

      // Si admin, autoriser la connexion
      if (isSuperAdmin) {
        toast(AUTH_MESSAGES.LOGIN_SUCCESS);
        navigate(postLoginPath('/admin'), { replace: true });
        setIsSubmitting(false);
        return;
      }

      if (!practitionerData) {
        toast({
          title: "Erreur de connexion",
          description: "Ce compte n'est pas un compte praticien valide. Si vous êtes un praticien, veuillez créer un nouveau compte.",
          variant: "destructive"
        });
        await auth.signOut();
        setIsSubmitting(false);
        return;
      }

      toast(AUTH_MESSAGES.LOGIN_SUCCESS);
      
      // Rediriger selon le type de praticien
      if (practitionerData.practitioner_type === 'coach_sportif') {
        navigateToDashboard(navigate, 'coach');
      } else {
        navigateToDashboard(navigate, 'practitioner');
      }
      
      setIsSubmitting(false);
    } catch (error: unknown) {
      const isTimeoutError = error instanceof NetworkTimeoutError;
      toast({
        ...AUTH_MESSAGES.LOGIN_ERROR,
        description: isTimeoutError 
          ? error.message 
          : ((error instanceof Error ? error.message : "") || AUTH_MESSAGES.LOGIN_ERROR.defaultDescription),
        variant: "destructive"
      });
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/10 via-background to-secondary/20">
      <Header />

      <main className="pt-24 pb-12">
        {/* Lot P1 (docs/design/01) : scène à gauche du formulaire à partir de 1024 px. */}
        <div className="container mx-auto px-4 max-w-md lg:max-w-5xl lg:grid lg:grid-cols-2 lg:gap-12 lg:items-center">
          <AuthIllustrationPanel src={practitionerIllustration} width={960} height={1280} />
          <div className="w-full max-w-md mx-auto min-w-0">
          <div className="mb-6">
            <Button
              variant="ghost"
              onClick={() => navigate("/login-email")}
              className="mb-4"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Retour
            </Button>
          </div>

          <Card className="shadow-elegant border-primary/20">
            <CardHeader className="text-center">
              <div className="w-16 h-16 mx-auto gradient-primary rounded-full flex items-center justify-center mb-4 shadow-glow">
                <Stethoscope className="h-8 w-8 text-white" />
              </div>
              <CardTitle as="h1" className="text-2xl font-bold text-foreground">
                Connexion Praticien
              </CardTitle>
              <CardDescription>
                Accédez à votre espace professionnel
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="email">Email *</Label>
                  <Input
                    id="email" autoComplete="username"
                    type="email"
                    placeholder="votre@email.com"
                    value={formData.email}
                    onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                    required
                    className="border-primary/20 focus:border-primary"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Mot de passe *</Label>
                  <PasswordInput
                    id="password"
                    autoComplete="current-password"
                    placeholder="Votre mot de passe"
                    value={formData.password}
                    onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                    required
                    className="border-primary/20 focus:border-primary"
                  />
                </div>

                <Button
                  type="submit"
                  variant="practitioner"
                  size="xl"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Connexion en cours..." : "Se connecter"}
                </Button>

                <div className="text-center space-y-2 pt-4">
                  <Link to="/forgot-password" className="block text-sm text-primary hover:underline">
                    Mot de passe oublié ?
                  </Link>
                  <Link to="/login" className="block text-sm text-primary hover:underline">
                    Se connecter avec numéro de téléphone (OTP)
                  </Link>
                  <div className="pt-4 border-t">
                    <p className="text-sm text-muted-foreground mb-2">
                      Pas encore de compte praticien ?
                    </p>
                    <Button asChild variant="outline" className="w-full">
                      <Link to="/signup/practitioner">
                        Créer un compte praticien
                      </Link>
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
