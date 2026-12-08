import { useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, Briefcase, Home, LayoutDashboard, LogIn, Mail, Search, Stethoscope, Users } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { useAuthUser } from "@/hooks/useAuthUser";
import { ROUTES } from "@/lib/routes";

/** Raccourcis publics : uniquement des routes déclarées dans App.tsx. */
const SUGGESTIONS = [
  { to: ROUTES.SERVICES, label: "Nos services", description: "Soins et accompagnement à domicile", icon: Briefcase },
  { to: ROUTES.SEARCH_PRACTITIONERS, label: "Trouver un praticien", description: "Médecins, infirmiers, kinés…", icon: Stethoscope },
  { to: ROUTES.SEARCH_COACHES, label: "Trouver un coach", description: "Séances individuelles ou de groupe", icon: Users },
  { to: ROUTES.CONTACT, label: "Nous contacter", description: "Une question ? Notre équipe répond", icon: Mail },
] as const;

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { data: user } = useAuthUser();
  // React Router renseigne `idx` dans l'historique : > 0 signifie qu'une page de l'application précède.
  const canGoBack = typeof window !== "undefined" && ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-background via-primary/5 to-secondary/20 overflow-hidden">
      <Helmet>
        <title>Page introuvable | DomiCares</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Header />

      <main className="relative flex-1 container mx-auto px-4 sm:px-6 pt-28 pb-16">
        {/* Halos décoratifs */}
        <div aria-hidden="true" className="pointer-events-none absolute -top-10 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute bottom-10 right-0 h-56 w-56 rounded-full bg-secondary/30 blur-3xl" />

        <section className="relative mx-auto max-w-2xl text-center" aria-labelledby="not-found-title">
          <div className="relative mx-auto mb-6 flex w-fit items-center justify-center">
            <span
              aria-hidden="true"
              className="select-none bg-gradient-to-br from-primary via-primary-light to-secondary bg-clip-text text-[7rem] font-extrabold leading-none tracking-tighter text-transparent sm:text-[10rem]"
            >
              404
            </span>
            <span
              aria-hidden="true"
              className="animate-float motion-reduce:[animation:none] absolute -right-4 -top-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-card text-primary shadow-medical ring-1 ring-primary/20 sm:-right-8 sm:h-16 sm:w-16"
            >
              <Search className="h-7 w-7 sm:h-8 sm:w-8" />
            </span>
          </div>

          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-primary">Erreur 404 · Page introuvable</p>
          <h1 id="not-found-title" className="mb-4 text-3xl font-bold text-foreground sm:text-4xl">
            Cette page s’est égarée en chemin
          </h1>
          <p className="mx-auto mb-4 max-w-xl text-base text-muted-foreground sm:text-lg">
            Le lien que vous avez suivi est peut-être ancien, incomplet ou la page a été déplacée.
            Pas d’inquiétude : vos rendez-vous et vos données restent en sécurité.
          </p>
          <p className="mx-auto mb-8 max-w-full text-sm text-muted-foreground">
            Adresse demandée :{" "}
            <code className="break-all rounded-md bg-muted px-2 py-1 font-mono text-foreground">{location.pathname}</code>
          </p>

          <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Button asChild size="lg" className="whitespace-normal">
              <Link to={ROUTES.HOME}>
                <Home className="mr-2 h-5 w-5" aria-hidden="true" />
                Retour à l’accueil
              </Link>
            </Button>
            {user ? (
              <Button asChild size="lg" variant="outline" className="whitespace-normal">
                {/* /dashboard ouvre l'espace correspondant au rôle (DashboardRedirect). */}
                <Link to="/dashboard">
                  <LayoutDashboard className="mr-2 h-5 w-5" aria-hidden="true" />
                  Mon espace
                </Link>
              </Button>
            ) : (
              <Button asChild size="lg" variant="outline" className="whitespace-normal">
                <Link to={ROUTES.LOGIN}>
                  <LogIn className="mr-2 h-5 w-5" aria-hidden="true" />
                  Se connecter
                </Link>
              </Button>
            )}
            {canGoBack && (
              <Button size="lg" variant="ghost" className="whitespace-normal" onClick={() => navigate(-1)}>
                <ArrowLeft className="mr-2 h-5 w-5" aria-hidden="true" />
                Page précédente
              </Button>
            )}
          </div>
        </section>

        <nav aria-label="Pages utiles" className="relative mx-auto mt-14 max-w-4xl">
          <h2 className="mb-4 text-center text-lg font-semibold text-foreground">Vous cherchiez peut-être…</h2>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SUGGESTIONS.map(({ to, label, description, icon: Icon }) => (
              <li key={to} className="min-w-0">
                <Link
                  to={to}
                  className="group flex h-full flex-col gap-3 rounded-xl border bg-card p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-medical focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-medium text-foreground">{label}</span>
                  <span className="text-sm text-muted-foreground">{description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>

      <Footer />
    </div>
  );
};

export default NotFound;
