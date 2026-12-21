import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth, errorMessage } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { Mail, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { z } from "zod";
import { BackgroundMotif } from "@/components/Illustration";
import circlesMotif from "@/assets/illustrations/motif-cercles.svg";

const emailSchema = z.object({
  email: z.string().email("Email invalide").max(255, "Email trop long"),
});

export default function ForgotPassword() {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation avec Zod
    const validation = emailSchema.safeParse({ email: email.trim().toLowerCase() });
    if (!validation.success) {
      toast({
        title: "Erreur de validation",
        description: validation.error.issues[0].message,
        variant: "destructive"
      });
      return;
    }
    
    setIsSubmitting(true);

    // L'API envoie un lien `${FRONTEND_URL}/reset-password?token=…` (réponse identique que l'adresse existe ou non)
    let error: unknown = null;
    try {
      await auth.forgotPassword(email.trim().toLowerCase());
    } catch (e) {
      error = e;
    }

    if (error) {
      toast({
        title: "Erreur",
        description: errorMessage(error),
        variant: "destructive"
      });
      setIsSubmitting(false);
    } else {
      setEmailSent(true);
      toast({
        title: "Email envoyé",
        description: "Vérifiez votre boîte mail pour réinitialiser votre mot de passe"
      });
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative isolate min-h-screen bg-gradient-to-br from-primary-glow/20 to-secondary/10">
      <BackgroundMotif src={circlesMotif} />
      <Header />
      
      <main className="pt-24 pb-12">
        <div className="container mx-auto px-4 max-w-md">
          <div className="mb-6">
            <Button asChild variant="ghost" className="mb-4">
              <Link to="/login-email">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Retour
              </Link>
            </Button>
          </div>

          <Card className="w-full p-6 shadow-medical">
            <div className="flex flex-col items-center mb-6">
              <div className="w-16 h-16 gradient-primary rounded-full flex items-center justify-center mb-4">
                <Mail className="h-8 w-8 text-white" />
              </div>
              <h1 className="text-2xl font-bold">Mot de passe oublié ?</h1>
              <p className="text-muted-foreground text-center mt-2">
                {emailSent 
                  ? "Un email a été envoyé avec les instructions"
                  : "Entrez votre email pour recevoir un lien de réinitialisation"}
              </p>
            </div>

            {!emailSent ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email" autoComplete="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="votre@email.com"
                    required
                  />
                </div>

                <Button 
                  type="submit" 
                  variant="patient"
                  size="xl"
                  className="w-full" 
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Envoi..." : "Envoyer le lien"}
                </Button>
              </form>
            ) : (
              <div className="text-center space-y-4">
                <p className="text-sm text-muted-foreground">
                  Si un compte existe avec cet email, vous recevrez un lien de réinitialisation.
                </p>
                <Button asChild variant="outline" className="w-full">
                  <Link to="/login-email">
                    Retour à la connexion
                  </Link>
                </Button>
              </div>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}
