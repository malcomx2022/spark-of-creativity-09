import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CAPTURES_DIR, PASSWORD, readState, type GuideAccount, type GuidesState } from './fixtures';

/**
 * Captures des guides utilisateurs : une image par page publique et par onglet de chaque espace
 * (patient, praticien, coach, administrateur), sur les données fictives de global-setup.ts.
 * Fichiers : docs/guides-utilisateurs/captures/<projet>/<nom>.png (projet bureau ou mobile).
 */
let state: GuidesState;
test.beforeAll(() => { state = readState(); });

async function settle(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
  // Squelettes de chargement et animations d'entrée.
  await expect(page.locator('.animate-spin, .animate-pulse').filter({ visible: true })).toHaveCount(0, { timeout: 10_000 }).catch(() => undefined);
  // Les toasts (« Connexion réussie »…) masqueraient une partie de l'écran.
  await page.addStyleTag({ content: '[data-sonner-toaster], [role="region"][aria-label^="Notifications"] > ol { display: none !important; }' });
  await page.waitForTimeout(400);
}

async function shot(page: Page, info: TestInfo, name: string, options: { fullPage?: boolean } = {}) {
  await settle(page);
  const dir = join(CAPTURES_DIR, info.project.name);
  mkdirSync(dir, { recursive: true });
  // En-tête collant : revenir en haut avant une pleine page, sinon il apparaît au milieu de l'image.
  await page.evaluate(() => window.scrollTo(0, 0));
  // Pleine page sur bureau (l'écran entier) ; écran visible sur mobile (ce que voit l'utilisateur).
  await page.screenshot({ path: join(dir, `${name}.png`), fullPage: options.fullPage ?? info.project.name === 'bureau', animations: 'disabled', caret: 'hide' });
}

/** Module seul : le panneau d'onglet actif (bureau), ou l'écran une fois le panneau amené en vue (mobile). */
async function shotPanel(page: Page, info: TestInfo, name: string) {
  await settle(page);
  const dir = join(CAPTURES_DIR, info.project.name);
  mkdirSync(dir, { recursive: true });
  const panel = page.getByRole('tabpanel').filter({ visible: true }).first();
  if (info.project.name === 'bureau') {
    // Panneau plus haut que la fenêtre : Playwright fait défiler la page et l'en-tête fixe
    // (header.app-header) s'incrusterait au milieu de l'image. Il est masqué le temps de la capture.
    await panel.screenshot({ path: join(dir, `${name}.png`), animations: 'disabled', caret: 'hide', style: 'header.app-header { visibility: hidden !important; }' });
  } else {
    // Sous l'en-tête collant, sinon il masque le haut du module.
    await panel.evaluate((el) => {
      const header = document.querySelector('header');
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - (header?.getBoundingClientRect().height ?? 0) - 8);
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(dir, `${name}.png`), animations: 'disabled', caret: 'hide' });
  }
}

/** Boîte de dialogue ouverte par un bouton du module courant, puis refermée. */
async function shotDialog(page: Page, info: TestInfo, button: RegExp, name: string) {
  await page.getByRole('button', { name: button }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog').filter({ visible: true }).first();
  await expect(dialog).toBeVisible();
  await settle(page);
  const dir = join(CAPTURES_DIR, info.project.name);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`), animations: 'disabled', caret: 'hide' });
  await page.keyboard.press('Escape');
  // Certaines boîtes (formulaire de séance) ignorent Échap : recharger la page referme proprement.
  if (await dialog.isVisible()) await page.reload();
}

async function login(page: Page, who: GuideAccount) {
  const account = state.accounts[who];
  if (who === 'admin') {
    await page.goto('/admin/login');
  } else {
    await page.goto(who === 'patient' || who === 'patient2' ? '/patient-login' : '/practitioner-login');
  }
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.locator('form button[type="submit"]').filter({ visible: true }).first().click();
  const space = who === 'admin' ? '/admin' : who === 'coach' ? '/dashboard/coach' : who === 'patient' || who === 'patient2' ? '/dashboard/patient' : '/dashboard/practitioner';
  await page.waitForURL((url) => url.pathname.startsWith(space));
  await settle(page);
  return space;
}

async function tabs(page: Page, info: TestInfo, space: string, prefix: string, list: Array<[tab: string, name: string]>) {
  for (const [tab, name] of list) {
    await page.goto(`${space}?tab=${tab}`);
    await shotPanel(page, info, `${prefix}-${name}`);
  }
}

test('pages publiques', async ({ page }, info) => {
  for (const [path, name] of [
    ['/', 'public-01-accueil'], ['/services', 'public-02-services'], ['/triage', 'public-03-triage'],
    ['/search-practitioners', 'public-04-recherche-praticiens'], ['/search-coaches', 'public-05-recherche-coachs'],
    ['/signup', 'public-06-inscription-choix'], ['/signup/patient', 'public-07-inscription-patient'],
    ['/signup/practitioner', 'public-08-inscription-praticien'], ['/login', 'public-09-connexion-otp'],
    ['/patient-login', 'public-10-connexion-patient'], ['/practitioner-login', 'public-11-connexion-praticien'],
    ['/forgot-password', 'public-12-mot-de-passe-oublie'], ['/contact', 'public-13-contact'], ['/admin/login', 'public-14-connexion-admin'],
  ] as const) {
    await page.goto(path);
    await shot(page, info, name);
  }
});

test('espace patient', async ({ page }, info) => {
  const space = await login(page, 'patient');
  await shot(page, info, 'patient-00-accueil');
  await tabs(page, info, space, 'patient', [
    ['appointments', '01-rendez-vous'], ['group-sessions', '02-seances'], ['triage', '03-triage'], ['reports', '04-rapports'],
    ['profile', '05-profil'], ['medical', '06-dossier-medical'], ['payments', '07-paiements'], ['messages', '08-messages'],
    ['notifications', '09-notifications'], ['reviews', '10-avis'], ['support', '11-support'],
  ]);
  await page.goto(`${space}?tab=messages&appointment=${state.confirmedAppointmentId}`);
  await shotPanel(page, info, 'patient-08b-conversation');
  await page.goto(`${space}?tab=appointments`);
  await shotDialog(page, info, /Nouveau rendez-vous/, 'patient-01b-nouveau-rendez-vous');
  await shotDialog(page, info, /Payer maintenant/, 'patient-01c-paiement');
});

test('espace praticien', async ({ page }, info) => {
  const space = await login(page, 'practitioner');
  await shot(page, info, 'praticien-00-accueil');
  await tabs(page, info, space, 'praticien', [
    ['appointments', '01-rendez-vous'], ['profile', '02-profil'], ['availability', '03-disponibilites'], ['payment-info', '04-coordonnees'],
    ['payouts', '05-revenus'], ['reports', '06-rapports'], ['messages', '07-messages'], ['reviews', '08-avis'],
    ['notifications', '09-notifications'], ['support', '10-support'], ['academy', '11-academy'],
  ]);
  await page.goto(`${space}?tab=messages&appointment=${state.confirmedAppointmentId}`);
  await shotPanel(page, info, 'praticien-07b-conversation');
  // Note SOAP de la consultation terminée, ouverte depuis la liste des rendez-vous récents.
  await page.goto(`${space}?tab=care-notes`);
  await page.getByRole('tabpanel').getByText('Aïcha Dossou').first().click();
  await page.getByLabel('Subjectif (S)').waitFor();
  await shotPanel(page, info, 'praticien-06c-note-soin');
  await page.goto(`${space}?tab=availability`);
  await shotDialog(page, info, /Ajouter un créneau/, 'praticien-03b-ajout-creneau');
});

test('espace praticien en attente de validation', async ({ page }, info) => {
  await login(page, 'pendingPractitioner');
  await shot(page, info, 'praticien-00b-attente-kyc');
});

test('espace coach', async ({ page }, info) => {
  const space = await login(page, 'coach');
  await shot(page, info, 'coach-00-accueil');
  await tabs(page, info, space, 'coach', [
    ['sessions', '01-seances'], ['appointments', '02-rendez-vous'], ['revenue', '03-revenus'], ['availability', '04-disponibilites'],
    ['profile', '05-profil'], ['notifications', '06-notifications'], ['support', '07-support'], ['messages', '08-messages'],
  ]);
  await page.goto(`${space}?tab=sessions`);
  await shotDialog(page, info, /Créer une séance/, 'coach-01b-creation-seance');
});

test('espace administrateur', async ({ page }, info) => {
  const space = await login(page, 'admin');
  await shot(page, info, 'admin-00-accueil');
  await tabs(page, info, space, 'admin', [
    ['dashboard', '01-vue-ensemble'], ['admins', '02-administrateurs'], ['kyc', '03-kyc'], ['operations', '04-operations'],
    ['finance', '05-finance'], ['support', '06-support'], ['otp', '07-otp'], ['api', '08-api'], ['compliance', '09-conformite'],
    ['audit', '10-audit'], ['webhooks', '11-webhooks'], ['search-activity', '12-recherches'], ['academy', '13-academy'],
  ]);
});
