/**
 * Confirmation du mot de passe avant une opération qui fait sortir de l'argent (remboursement,
 * versement) : l'API exige l'en-tête X-Step-Up-Token, obtenu par POST /auth/reauth et valable
 * 5 minutes (document 15 §102). Le jeton reste en mémoire seulement (jamais en stockage) et
 * disparaît à la déconnexion ou au rechargement de la page.
 */
export const STEP_UP_HEADER = 'X-Step-Up-Token';
export const STEP_UP_CANCELLED = 'Opération annulée : confirmez votre mot de passe pour la réaliser.';

/** Marge avant l'expiration annoncée : un jeton presque expiré est redemandé plutôt que refusé. */
const EXPIRY_MARGIN_MS = 15_000;

/** Affiche la demande de mot de passe ; résout true une fois le jeton obtenu, false si l'utilisateur annule. */
export type StepUpPrompt = () => Promise<boolean>;

let current: { token: string; expiresAt: number } | null = null;
const prompts: StepUpPrompt[] = [];

export function storeStepUp(token: string, expiresInSeconds: number, now = Date.now()): void {
  current = { token, expiresAt: now + expiresInSeconds * 1000 };
}

export function clearStepUp(): void {
  current = null;
}

function validToken(now = Date.now()): string | null {
  return current && current.expiresAt - EXPIRY_MARGIN_MS > now ? current.token : null;
}

/** Enregistre la fenêtre de confirmation montée ; la dernière montée répond. Renvoie la fonction de retrait. */
export function registerStepUpPrompt(prompt: StepUpPrompt): () => void {
  prompts.push(prompt);
  return () => {
    const index = prompts.lastIndexOf(prompt);
    if (index >= 0) prompts.splice(index, 1);
  };
}

/** Refus de l'API faute de confirmation récente (403 STEP_UP_REQUIRED). */
export function isStepUpRequired(error: unknown): boolean {
  const e = error as { status?: number; code?: string; body?: { error?: string } } | null;
  return e?.status === 403 && (e.code === 'STEP_UP_REQUIRED' || e.body?.error === 'STEP_UP_REQUIRED');
}

async function confirm(): Promise<void> {
  const prompt = prompts[prompts.length - 1];
  if (!prompt) throw new Error('Confirmation du mot de passe indisponible sur cet écran. Rechargez la page.');
  if (!(await prompt()) || !validToken()) throw new Error(STEP_UP_CANCELLED);
}

/**
 * Exécute `run` avec l'en-tête de confirmation. Sans jeton valide, demande d'abord le mot de passe ;
 * si l'API refuse quand même (jeton expiré entre-temps), redemande une fois puis rejoue.
 */
export async function withStepUp<T>(run: (headers: Record<string, string>) => Promise<T>): Promise<T> {
  if (!validToken()) await confirm();
  try {
    return await run({ [STEP_UP_HEADER]: validToken() ?? '' });
  } catch (error) {
    if (!isStepUpRequired(error)) throw error;
    clearStepUp();
    await confirm();
    return run({ [STEP_UP_HEADER]: validToken() ?? '' });
  }
}
