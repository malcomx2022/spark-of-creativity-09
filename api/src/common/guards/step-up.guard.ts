import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { TokensService } from '../../auth/tokens.service';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

export const STEP_UP_HEADER = 'x-step-up-token';

/**
 * Exige une confirmation récente du mot de passe (POST /auth/reauth) pour les actions qui font sortir
 * de l'argent : remboursements et versements (document 15 §102). À placer après JwtAuthGuard.
 * Sans jeton valide pour cet utilisateur : 403 STEP_UP_REQUIRED, que le front traite en redemandant le mot de passe.
 */
@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(private readonly tokens: TokensService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<FastifyRequest & { user?: AuthenticatedUser }>();
    const raw = req.headers[STEP_UP_HEADER];
    const token = Array.isArray(raw) ? raw[0] : raw;
    if (req.user && token && (await this.tokens.verifyStepUpToken(token, req.user.id))) return true;
    throw new ForbiddenException({ statusCode: 403, error: 'STEP_UP_REQUIRED', message: 'Confirmez votre mot de passe pour effectuer cette opération.' });
  }
}
