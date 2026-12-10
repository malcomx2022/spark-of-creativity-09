import { loadConfig } from './config.schema';

// Configuration minimale acceptée hors production.
const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/d',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};

// Configuration complète acceptée en production : les fournisseurs « fake » y sont refusés,
// chacun exige donc ses identifiants.
const prod = {
  ...base,
  NODE_ENV: 'production',
  OTP_PROVIDER: 'twilio',
  SMS_PROVIDER: 'twilio',
  TWILIO_ACCOUNT_SID: 'a',
  TWILIO_AUTH_TOKEN: 'b',
  TWILIO_VERIFY_SERVICE_SID: 'c',
  TWILIO_PHONE_NUMBER: '+1',
  STORAGE_PROVIDER: 's3',
  S3_ACCESS_KEY: 'k',
  S3_SECRET_KEY: 's',
  PHONE_ENCRYPTION_KEY: 'p'.repeat(32),
  FEDAPAY_PROVIDER: 'fedapay',
  FEDAPAY_SECRET_KEY: 'sk',
  FEDAPAY_PUBLIC_KEY: 'pk',
  FEDAPAY_WEBHOOK_SECRET: 'wh',
  PUSH_PROVIDER: 'webpush',
  WEB_PUSH_PUBLIC_KEY: 'pub',
  WEB_PUSH_PRIVATE_KEY: 'priv',
  EMAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 're',
};

/** Reproduit la décision prise par createApp (app.factory.ts). */
const documentationPubliee = (env: Record<string, string>) => {
  const config = loadConfig(env as NodeJS.ProcessEnv);
  return config.API_DOCS_ENABLED ?? config.NODE_ENV !== 'production';
};

describe('publication de la documentation OpenAPI', () => {
  it('non renseignée hors production : publiée', () => {
    expect(documentationPubliee(base)).toBe(true);
  });

  it('non renseignée en production : non publiée', () => {
    expect(documentationPubliee(prod)).toBe(false);
  });

  it('chaîne vide : vaut non renseignée, pas false', () => {
    expect(documentationPubliee({ ...base, API_DOCS_ENABLED: '' })).toBe(true);
  });

  it('true en production : publiée', () => {
    expect(documentationPubliee({ ...prod, API_DOCS_ENABLED: 'true' })).toBe(true);
  });

  it('false hors production : non publiée', () => {
    expect(documentationPubliee({ ...base, API_DOCS_ENABLED: 'false' })).toBe(false);
  });
});

describe('DomiCares Academy (Akambi)', () => {
  const akambi = { AKAMBI_PROVIDER: 'akambi', AKAMBI_BASE_URL: 'https://preprod.akambiconsulting.com', AKAMBI_API_KEY: 'key', AKAMBI_API_SECRET: 'secret' };

  it('désactivée et factice par défaut ; valeurs vides du .env ignorées', () => {
    const config = loadConfig({ ...base, AKAMBI_BASE_URL: '', AKAMBI_API_KEY: '', AKAMBI_API_SECRET: '' } as NodeJS.ProcessEnv);
    expect(config.ACADEMY_ENABLED).toBe(false);
    expect(config.AKAMBI_PROVIDER).toBe('fake');
    expect(config.AKAMBI_BASE_URL).toBeUndefined();
    expect(config.AKAMBI_TIMEOUT_MS).toBe(10_000);
  });

  it('AKAMBI_PROVIDER=akambi exige URL, clé et secret', () => {
    expect(() => loadConfig({ ...base, ...akambi, AKAMBI_API_SECRET: '' } as NodeJS.ProcessEnv)).toThrow('AKAMBI_BASE_URL, AKAMBI_API_KEY et AKAMBI_API_SECRET requis');
    expect(loadConfig({ ...base, ...akambi } as NodeJS.ProcessEnv).AKAMBI_PROVIDER).toBe('akambi');
  });

  it('refuse une URL Akambi non HTTPS', () => {
    expect(() => loadConfig({ ...base, ...akambi, AKAMBI_BASE_URL: 'http://preprod.akambiconsulting.com' } as NodeJS.ProcessEnv)).toThrow('HTTPS');
  });

  it('production : client factice refusé seulement si l’Academy est activée', () => {
    expect(loadConfig(prod as NodeJS.ProcessEnv).ACADEMY_ENABLED).toBe(false);
    expect(() => loadConfig({ ...prod, ACADEMY_ENABLED: 'true' } as NodeJS.ProcessEnv)).toThrow('AKAMBI_PROVIDER=fake est interdit en production');
    expect(loadConfig({ ...prod, ...akambi, ACADEMY_ENABLED: 'true' } as NodeJS.ProcessEnv).ACADEMY_ENABLED).toBe(true);
  });
});

describe('S3_PUBLIC_ENDPOINT (liens signés remis au navigateur)', () => {
  it('facultative ; vide équivaut à absente', () => {
    expect(loadConfig(prod as NodeJS.ProcessEnv).S3_PUBLIC_ENDPOINT).toBeUndefined();
    expect(loadConfig({ ...prod, S3_PUBLIC_ENDPOINT: '' } as NodeJS.ProcessEnv).S3_PUBLIC_ENDPOINT).toBeUndefined();
  });

  it('HTTPS exigée en production, HTTP accepté hors production', () => {
    expect(loadConfig({ ...prod, S3_PUBLIC_ENDPOINT: 'https://files.domicares.life' } as NodeJS.ProcessEnv).S3_PUBLIC_ENDPOINT).toBe('https://files.domicares.life');
    expect(() => loadConfig({ ...prod, S3_PUBLIC_ENDPOINT: 'http://files.domicares.life' } as NodeJS.ProcessEnv)).toThrow('S3_PUBLIC_ENDPOINT doit être une URL HTTPS');
    expect(() => loadConfig({ ...prod, S3_PUBLIC_ENDPOINT: 'pas une adresse' } as NodeJS.ProcessEnv)).toThrow();
    expect(loadConfig({ ...base, S3_PUBLIC_ENDPOINT: 'http://localhost:9000' } as NodeJS.ProcessEnv).S3_PUBLIC_ENDPOINT).toBe('http://localhost:9000');
  });
});


describe('MAPBOX_TOKEN (jeton exposé au navigateur)', () => {
  it('facultatif ; vide ou blanc équivaut à absent', () => {
    expect(loadConfig(base as NodeJS.ProcessEnv).MAPBOX_TOKEN).toBeUndefined();
    expect(loadConfig({ ...base, MAPBOX_TOKEN: '' } as NodeJS.ProcessEnv).MAPBOX_TOKEN).toBeUndefined();
    expect(loadConfig({ ...base, MAPBOX_TOKEN: '  ' } as NodeJS.ProcessEnv).MAPBOX_TOKEN).toBeUndefined();
  });

  it('accepte un jeton public pk. (espaces retirés)', () => {
    expect(loadConfig({ ...prod, MAPBOX_TOKEN: ' pk.eyJ1IjoidGVzdCJ9.abc ' } as NodeJS.ProcessEnv).MAPBOX_TOKEN).toBe('pk.eyJ1IjoidGVzdCJ9.abc');
  });

  it('refuse un jeton secret sk. ou une valeur quelconque', () => {
    expect(() => loadConfig({ ...prod, MAPBOX_TOKEN: 'sk.eyJ1IjoidGVzdCJ9.abc' } as NodeJS.ProcessEnv)).toThrow('jeton public Mapbox');
    expect(() => loadConfig({ ...base, MAPBOX_TOKEN: 'mon-jeton' } as NodeJS.ProcessEnv)).toThrow('jeton public Mapbox');
  });
});
