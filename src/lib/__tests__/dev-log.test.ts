import { afterEach, describe, expect, it, vi } from 'vitest';
import { devLog } from '../dev-log';

describe('devLog', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('écrit dans la console en développement', () => {
    vi.stubEnv('DEV', true);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    devLog('Push subscription:', { endpoint: 'https://push.example/abc' });
    expect(log).toHaveBeenCalledWith('Push subscription:', { endpoint: 'https://push.example/abc' });
  });

  it('reste muet hors développement', () => {
    vi.stubEnv('DEV', false);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    devLog('FedaPay onComplete:', { transaction: { id: 42 } });
    expect(log).not.toHaveBeenCalled();
  });
});
