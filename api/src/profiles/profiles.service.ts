import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { isValidE164, normalizeAccountPhone } from '../auth/phone.util';
import { withDateOnly } from '../common/utils/date-only';
import { DatabaseService } from '../database/database.service';
import type { Profile, ProfileUpdate } from '../database/types';
import { assertPhotoUnlocked } from '../practitioners/photo-lock';
import type { UpdateProfileDto } from './profiles.dto';

/** Table profiles : lecture/écriture de son propre profil (ex policies "Users can view/update own profile"). */
@Injectable()
export class ProfilesService {
  constructor(private readonly database: DatabaseService) {}

  async getOwn(userId: string): Promise<Profile> {
    const profile = await this.database.runAs({ role: 'authenticated', userId }, (trx) =>
      trx.selectFrom('profiles').selectAll().where('id', '=', userId).executeTakeFirst(),
    );
    if (!profile) throw new NotFoundException('Profil introuvable');
    return withDateOnly(profile, 'date_of_birth');
  }

  async updateOwn(userId: string, dto: UpdateProfileDto): Promise<Profile> {
    const phone = dto.phone !== undefined ? normalizeAccountPhone(dto.phone) : undefined;
    // Document 15 §53 : un numéro qui n'est pas au format international n'est pas enregistré.
    if (phone !== undefined && !isValidE164(phone)) throw new BadRequestException('Format de numéro invalide (ex : +2290190123456)');
    const patch: ProfileUpdate = {
      ...(dto.fullName !== undefined ? { full_name: dto.fullName } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
      ...(dto.dateOfBirth !== undefined ? { date_of_birth: dto.dateOfBirth } : {}),
      ...(dto.avatarUrl !== undefined ? { avatar_url: dto.avatarUrl } : {}),
      updated_at: new Date(),
    };
    try {
      const profile = await this.database.runAs({ role: 'authenticated', userId }, async (trx) => {
        if (dto.avatarUrl !== undefined) await assertPhotoUnlocked(trx, userId, dto.avatarUrl);
        const row = await trx.updateTable('profiles').set(patch).where('id', '=', userId).returningAll().executeTakeFirst();
        // Ex ProfileSection : la photo de profil est aussi celle de la fiche praticien.
        if (row && dto.avatarUrl !== undefined) await trx.updateTable('practitioners').set({ image: dto.avatarUrl, updated_at: new Date() }).where('user_id', '=', userId).execute();
        return row;
      });
      if (!profile) throw new NotFoundException('Profil introuvable');
      return withDateOnly(profile, 'date_of_birth');
    } catch (err) {
      // Trigger check_phone_uniqueness() : RAISE EXCEPTION 'Phone number … already exists'
      if (err instanceof ForbiddenException) throw err;
      if (err instanceof Error && /already exists/i.test(err.message)) throw new ConflictException('Ce numéro de téléphone est déjà utilisé');
      throw err;
    }
  }
}
