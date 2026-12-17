/**
 * Document 15 §31 : titre d'onglet propre à chaque page (WCAG 2.4.2). Sans lui, l'onglet, l'historique
 * et l'annonce d'un lecteur d'écran à chaque navigation affichaient le titre générique de `index.html`
 * ou celui de la page précédente. Les pages qui fixent elles-mêmes leur titre (accueil, page 404)
 * restent prioritaires : leur `<Helmet>` est plus profond dans l'arbre.
 */
export const SITE_NAME = 'DomiCares';

const PAGE_TITLES: Record<string, string> = {
  '/services': 'Nos services de santé à domicile',
  '/contact': 'Contactez-nous',
  '/terms-of-service': "Conditions générales d'utilisation",
  '/privacy-policy': 'Politique de confidentialité',
  '/login': 'Connexion par SMS',
  '/login-email': 'Connexion',
  '/patient-login': 'Connexion patient',
  '/practitioner-login': 'Connexion praticien ou coach',
  '/verify-otp': 'Vérification du code',
  '/forgot-password': 'Mot de passe oublié',
  '/reset-password': 'Nouveau mot de passe',
  '/signup': 'Créer un compte',
  '/signup/patient': 'Inscription patient',
  '/signup/practitioner': 'Inscription praticien',
  '/confirm-email': 'Confirmation de l’adresse email',
  '/registration-success': 'Inscription réussie',
  '/complete-registration': 'Finaliser votre inscription',
  '/complete-registration/dossier': 'Finaliser votre dossier praticien',
  '/triage': 'Triage médical',
  '/search-practitioners': 'Trouver un praticien',
  '/search-coaches': 'Coachs sportifs',
  '/create-test-accounts': 'Comptes de test',
  '/payment/callback': 'Vérification du paiement',
  '/dashboard/patient': 'Espace patient',
  '/dashboard/practitioner': 'Espace praticien',
  '/dashboard/coach': 'Espace coach',
  '/admin': 'Administration',
  '/admin/login': 'Connexion administration',
};

/** Titre complet de l'onglet pour un chemin, ou `null` si la page fixe le sien (ou n'existe pas). */
export function pageTitle(pathname: string): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const label = PAGE_TITLES[path] ?? (path.startsWith('/payment/callback/') ? PAGE_TITLES['/payment/callback'] : undefined);
  return label ? `${label} | ${SITE_NAME}` : null;
}
