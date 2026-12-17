import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Transaction } from 'kysely';
import { AccessTokenPayload } from '../common/guards/jwt-auth.guard';
import { APP_CONFIG, AppConfig } from '../config/config.module';
import type { AuthTokenKind, DB } from '../database/types';
import { assertActiveAccount } from './account-status.service';

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: 'Bearer';
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function randomToken(bytes = 48): string {
  return randomBytes(bytes).toString('base64url');
}

function stepUpSecret(config: AppConfig): string {
  return `${config.JWT_ACCESS_SECRET}:step-up`;
}

function practitionerRegistrationSecret(config: AppConfig): string {
  return `${config.JWT_ACCESS_SECRET}:practitioner-registration`;
}

/** Durée de validité du jeton d'inscription praticien : le temps de téléverser le dossier juste après l'inscription. */
export const PRACTITIONER_REGISTRATION_TTL_SECONDS = 2 * 60 * 60;

/** JWT d'accès courts + refresh tokens opaques (hashés, rotation, détection de réutilisation). */
@Injectable()
export class TokensService {
  constructor(private readonly jwt: JwtService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async signAccessToken(payload: AccessTokenPayload): Promise<string> {
    return this.jwt.signAsync(payload, { secret: this.config.JWT_ACCESS_SECRET, expiresIn: this.config.JWT_ACCESS_TTL_SECONDS });
  }

  /**
   * Durées de session par rôle (document 15 §102). Le refresh token glisse de `ttl` à chaque rotation,
   * sans dépasser `familyStartedAt + maxAge` : la connexion d'origine borne la session entière.
   * Administrateurs (user_roles) : 30 min glissantes, 12 h maximum ; autres comptes : 30 jours, 90 jours maximum.
   */
  async issueSession(
    trx: Transaction<DB>,
    user: { id: string; email: string | null },
    meta: { userAgent?: string; ip?: string; familyId?: string; familyStartedAt?: Date },
  ): Promise<IssuedSession> {
    assertActiveAccount(await trx.selectFrom('users').select(['deleted_at', 'banned_until']).where('id', '=', user.id).executeTakeFirst());
    const admin = await trx.selectFrom('user_roles').select('role').where('user_id', '=', user.id).limit(1).executeTakeFirst();
    const ttl = admin ? this.config.ADMIN_REFRESH_TTL_SECONDS : this.config.JWT_REFRESH_TTL_SECONDS;
    const maxAge = admin ? this.config.ADMIN_SESSION_MAX_AGE_SECONDS : this.config.SESSION_MAX_AGE_SECONDS;
    const now = Date.now();
    const startedAt = meta.familyStartedAt?.getTime() ?? now;
    const expiresAt = Math.min(now + ttl * 1000, startedAt + maxAge * 1000);
    if (expiresAt <= now) throw new UnauthorizedException('Session expirée. Veuillez vous reconnecter.');
    const refreshToken = randomToken();
    await trx
      .insertInto('refresh_tokens')
      .values({
        user_id: user.id,
        token_hash: sha256(refreshToken),
        ...(meta.familyId ? { family_id: meta.familyId } : {}),
        user_agent: meta.userAgent ?? null,
        ip_address: meta.ip ?? null,
        expires_at: new Date(expiresAt),
        family_started_at: new Date(startedAt),
      })
      .execute();
    const accessToken = await this.signAccessToken({ sub: user.id, email: user.email, role: 'authenticated' });
    return { accessToken, refreshToken, expiresIn: this.config.JWT_ACCESS_TTL_SECONDS, tokenType: 'Bearer' };
  }

  /**
   * Jeton de confirmation (step-up) remis après saisie du mot de passe : signé avec un secret dérivé,
   * il ne vaut jamais jeton d'accès, et un jeton d'accès ne vaut jamais confirmation.
   */
  async signStepUpToken(userId: string): Promise<{ stepUpToken: string; expiresIn: number }> {
    const expiresIn = this.config.STEP_UP_TTL_SECONDS;
    const stepUpToken = await this.jwt.signAsync({ sub: userId, purpose: 'step_up' }, { secret: stepUpSecret(this.config), expiresIn });
    return { stepUpToken, expiresIn };
  }

  /** Vrai si le jeton de confirmation est valide, non expiré et émis pour cet utilisateur. */
  async verifyStepUpToken(token: string, userId: string): Promise<boolean> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string; purpose?: string }>(token, { secret: stepUpSecret(this.config) });
      return payload.purpose === 'step_up' && payload.sub === userId;
    } catch {
      return false;
    }
  }

  /**
   * Jeton remis par POST /auth/register à un praticien qui doit encore confirmer son e-mail : il autorise
   * seulement POST /practitioners/register/pending pour ce compte (dossier enregistré côté serveur dès
   * l'inscription). Secret dérivé : il ne vaut jamais jeton d'accès, et un jeton d'accès ne le vaut pas.
   */
  async signPractitionerRegistrationToken(userId: string): Promise<string> {
    return this.jwt.signAsync({ sub: userId, purpose: 'practitioner_registration' }, { secret: practitionerRegistrationSecret(this.config), expiresIn: PRACTITIONER_REGISTRATION_TTL_SECONDS });
  }

  /** Identifiant du compte si le jeton d'inscription praticien est valide et non expiré, sinon null. */
  async verifyPractitionerRegistrationToken(token: string): Promise<string | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string; purpose?: string }>(token, { secret: practitionerRegistrationSecret(this.config) });
      return payload.purpose === 'practitioner_registration' && typeof payload.sub === 'string' ? payload.sub : null;
    } catch {
      return null;
    }
  }

  /** Crée un jeton à usage unique (vérification e-mail, reset…) et renvoie sa valeur en clair. */
  async createOneTimeToken(
    trx: Transaction<DB>,
    params: { userId: string | null; identifier: string; kind: AuthTokenKind; ttlSeconds: number },
  ): Promise<string> {
    const token = randomToken(32);
    await trx
      .updateTable('auth_tokens')
      .set({ consumed_at: new Date() })
      .where('identifier', '=', params.identifier)
      .where('kind', '=', params.kind)
      .where('consumed_at', 'is', null)
      .execute();
    await trx
      .insertInto('auth_tokens')
      .values({
        user_id: params.userId,
        identifier: params.identifier,
        kind: params.kind,
        token_hash: sha256(token),
        expires_at: new Date(Date.now() + params.ttlSeconds * 1000),
      })
      .execute();
    return token;
  }

  /** Consomme un jeton à usage unique ; renvoie null s'il est inconnu, expiré ou déjà utilisé. */
  async consumeOneTimeToken(trx: Transaction<DB>, kind: AuthTokenKind, token: string) {
    return trx
      .updateTable('auth_tokens')
      .set({ consumed_at: new Date() })
      .where('kind', '=', kind)
      .where('token_hash', '=', sha256(token))
      .where('consumed_at', 'is', null)
      .where('expires_at', '>', new Date())
      .returningAll()
      .executeTakeFirst();
  }
}
