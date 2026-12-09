import { defineConfig, devices } from '@playwright/test';

/**
 * Captures d'écran des guides utilisateurs (docs/guides-utilisateurs/) sur une pile LOCALE réelle :
 * API compilée (fournisseurs factices, Academy factice), front en preview, PostgreSQL de développement.
 *   npm run guides:captures   (recrée la base GUIDES_DATABASE_URL, puis lance cette configuration)
 * Ne jamais viser une base de production : le jeu de démonstration crée comptes, paiements et messages.
 * Les captures écrasent celles de docs/guides-utilisateurs/captures/ (voir tests/guides/captures.spec.ts).
 */
const API_PORT = 3100;
const WEB_PORT = 4174;
// Langue du navigateur : champs date et formats natifs en français.
const chromiumLaunch = { args: ['--lang=fr-FR'], ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) };
const databaseUrl = process.env.GUIDES_DATABASE_URL ?? '';
const databaseHost = (() => { try { return new URL(databaseUrl).hostname; } catch { return ''; } })();
if (!['localhost', '127.0.0.1', '[::1]', 'postgres'].includes(databaseHost)) {
  throw new Error('GUIDES_DATABASE_URL doit désigner une base PostgreSQL de développement locale (localhost, 127.0.0.1, ::1 ou postgres)');
}
// Serveurs déjà lancés sur la même base (itérations sur les captures) : GUIDES_REUSE_SERVERS=1.
const reuse = process.env.GUIDES_REUSE_SERVERS === '1';

export default defineConfig({
  testDir: './tests/guides',
  globalSetup: './tests/guides/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  // Position fictive à Cotonou (Cadjèhoun) : la demande de rendez-vous utilise la géolocalisation.
  use: { baseURL: `http://127.0.0.1:${WEB_PORT}`, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Africa/Porto-Novo', colorScheme: 'light', permissions: ['geolocation'], geolocation: { latitude: 6.3561, longitude: 2.3829 } },
  projects: [
    // Bureau (1280 px) et téléphone (gabarit iPhone 13 sous Chromium) : deux jeux de captures.
    { name: 'bureau', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions: chromiumLaunch } },
    // Densité 2 au lieu de 3 : images deux fois plus légères, lisibles dans un guide.
    { name: 'mobile', use: { ...devices['iPhone 13'], browserName: 'chromium', deviceScaleFactor: 2, launchOptions: chromiumLaunch } },
  ],
  webServer: [
    {
      command: 'npm --prefix api run build && node api/dist/main.js',
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      timeout: 180_000,
      reuseExistingServer: reuse,
      env: {
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        DATABASE_URL: databaseUrl,
        JWT_ACCESS_SECRET: process.env.GUIDES_JWT_SECRET ?? 'guides-locales-guides-locales-guides-00001',
        FRONTEND_URL: `http://127.0.0.1:${WEB_PORT}`,
        CORS_ORIGINS: `http://127.0.0.1:${WEB_PORT}`,
        REQUIRE_EMAIL_VERIFICATION: 'false',
        EMAIL_PROVIDER: 'console',
        CONTACT_RECIPIENT_EMAIL: 'guides-contact@domicares.test',
        OTP_PROVIDER: 'fake',
        SMS_PROVIDER: 'console',
        PUSH_PROVIDER: 'console',
        STORAGE_PROVIDER: 'fake',
        FEDAPAY_PROVIDER: 'fake',
        JOBS_ENABLED: 'false',
        ACADEMY_ENABLED: 'true',
        AKAMBI_PROVIDER: 'fake',
      },
    },
    {
      command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      timeout: 240_000,
      reuseExistingServer: reuse,
      env: { VITE_DEV_API_TARGET: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
