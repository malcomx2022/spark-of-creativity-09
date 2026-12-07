import { loadConfig } from '../config/config.schema';
import { S3StorageProvider } from './storage.provider';

// Signature locale (aucun appel réseau) : l'hôte du lien remis au navigateur suit S3_PUBLIC_ENDPOINT,
// les opérations de l'API gardent l'adresse interne S3_ENDPOINT.
const config = (extra: Record<string, string> = {}) => loadConfig({
  DATABASE_URL: 'postgres://u:p@localhost:5432/d',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  STORAGE_PROVIDER: 's3',
  S3_ENDPOINT: 'http://minio:9000',
  S3_ACCESS_KEY: 'k',
  S3_SECRET_KEY: 's',
  ...extra,
} as NodeJS.ProcessEnv);

describe('S3StorageProvider — adresse des liens signés', () => {
  it('signe envoi et lecture pour l’adresse publique, en chemin (bucket dans le chemin)', async () => {
    const provider = new S3StorageProvider(config({ S3_PUBLIC_ENDPOINT: 'https://files.domicares.test' }));
    const upload = new URL((await provider.presignUpload('documents', '_pending/u/a.pdf', 'application/pdf', 900, 12)).url);
    const download = new URL(await provider.presignDownload('documents', 'u/a.pdf', 900));
    for (const url of [upload, download]) {
      expect(url.origin).toBe('https://files.domicares.test');
      expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('host');
    }
    expect(upload.pathname).toBe('/documents/_pending/u/a.pdf');
    expect(download.pathname).toBe('/documents/u/a.pdf');
  });

  it('sans adresse publique : liens signés pour S3_ENDPOINT (comportement antérieur, développement local)', async () => {
    const provider = new S3StorageProvider(config());
    expect(new URL(await provider.presignDownload('avatars', 'u/p.png', 60)).origin).toBe('http://minio:9000');
  });
});
