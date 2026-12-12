import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { sql, type Transaction } from 'kysely';
import { DatabaseService, SERVICE_CONTEXT } from '../database/database.service';
import { freeSlots, loadPractitionerDay, notBeforeFor, type DayClosedReason } from '../appointments/booking-rules';
import { AVAILABILITY_ORDER_MESSAGE, type AvailabilityDto, type AvailabilityUpdateDto, type ExceptionDto, type RateDto, type RateUpdateDto } from './practitioners.dto';
import { withDateOnly } from '../common/utils/date-only';
import type { DB } from '../database/types';

export const EXCEPTION_EXISTS_MESSAGE = 'Une exception existe déjà pour cette date : supprimez-la avant d’en ajouter une autre';

/** « 08:00 » et « 08:00:00 » se comparent sur la même forme (la base renvoie les secondes). */
const withSeconds = (time: string) => (time.length === 5 ? `${time}:00` : time);

/** Sérialise ajouts et modifications de créneaux d'un même praticien : le contrôle de chevauchement reste vrai jusqu'au COMMIT. */
async function lockAvailability(trx: Transaction<DB>, practitionerId: string) {
  await sql`select pg_advisory_xact_lock(hashtextextended(${`practitioner_availability:${practitionerId}`}, 0))`.execute(trx);
}

async function assertNoOverlap(trx: Transaction<DB>, practitionerId: string, dayOfWeek: number, startTime: string, endTime: string, exceptId?: string) {
  let query = trx
    .selectFrom('practitioner_availability')
    .select('id')
    .where('practitioner_id', '=', practitionerId)
    .where('day_of_week', '=', dayOfWeek)
    .where('start_time', '<', endTime)
    .where('end_time', '>', startTime);
  if (exceptId) query = query.where('id', '!=', exceptId);
  if (await query.executeTakeFirst()) throw new ConflictException('Ce créneau chevauche une disponibilité existante');
}

export const RATE_EXISTS_MESSAGE = 'Un tarif existe déjà pour ce service : modifiez-le plutôt que d’en ajouter un autre';

async function lockRates(trx: Transaction<DB>, practitionerId: string) {
  await sql`select pg_advisory_xact_lock(hashtextextended(${`practitioner_rates:${practitionerId}`}, 0))`.execute(trx);
}

async function assertRateServiceFree(trx: Transaction<DB>, practitionerId: string, serviceType: string, exceptId?: string) {
  let query = trx.selectFrom('practitioner_rates').select('id').where('practitioner_id', '=', practitionerId).where('service_type', '=', serviceType);
  if (exceptId) query = query.where('id', '!=', exceptId);
  if (await query.executeTakeFirst()) throw new ConflictException(RATE_EXISTS_MESSAGE);
}

/** Disponibilités hebdomadaires, exceptions par date et tarifs (ex useAvailability / usePractitionerRates). */
@Injectable()
export class ScheduleService {
  constructor(private readonly database: DatabaseService) {}

  // --- Disponibilités ---
  listAvailability(practitionerId: string) {
    return this.database.db.selectFrom('practitioner_availability').selectAll().where('practitioner_id', '=', practitionerId).orderBy('day_of_week').orderBy('start_time').execute();
  }

  async addAvailability(userId: string, practitionerId: string, dto: AvailabilityDto) {
    return this.database.runAs({ role: 'authenticated', userId }, async (trx) => {
      await lockAvailability(trx, practitionerId);
      await assertNoOverlap(trx, practitionerId, dto.dayOfWeek, dto.startTime, dto.endTime);
      return trx
        .insertInto('practitioner_availability')
        .values({ practitioner_id: practitionerId, day_of_week: dto.dayOfWeek, start_time: dto.startTime, end_time: dto.endTime, is_active: dto.isActive ?? true })
        .returningAll()
        .executeTakeFirstOrThrow();
    });
  }

  /**
   * Document 15 §73 : la modification applique les règles de l'ajout (fin après début, aucun chevauchement
   * sur le même jour) au créneau résultant, sous le même verrou que l'ajout.
   */
  async updateAvailability(userId: string, practitionerId: string, id: string, dto: AvailabilityUpdateDto) {
    return this.database.runAs({ role: 'authenticated', userId }, async (trx) => {
      await lockAvailability(trx, practitionerId);
      const current = await trx
        .selectFrom('practitioner_availability')
        .select(['day_of_week', 'start_time', 'end_time'])
        .where('id', '=', id)
        .where('practitioner_id', '=', practitionerId)
        .executeTakeFirst();
      if (!current) throw new NotFoundException('Disponibilité introuvable');
      const startTime = dto.startTime ?? current.start_time;
      const endTime = dto.endTime ?? current.end_time;
      if (withSeconds(startTime) >= withSeconds(endTime)) throw new BadRequestException(AVAILABILITY_ORDER_MESSAGE);
      await assertNoOverlap(trx, practitionerId, current.day_of_week, startTime, endTime, id);
      return trx
        .updateTable('practitioner_availability')
        .set({ ...(dto.startTime ? { start_time: dto.startTime } : {}), ...(dto.endTime ? { end_time: dto.endTime } : {}), ...(dto.isActive !== undefined ? { is_active: dto.isActive } : {}) })
        .where('id', '=', id)
        .where('practitioner_id', '=', practitionerId)
        .returningAll()
        .executeTakeFirstOrThrow();
    });
  }

  async deleteAvailability(userId: string, practitionerId: string, id: string) {
    const res = await this.database.runAs({ role: 'authenticated', userId }, (trx) =>
      trx.deleteFrom('practitioner_availability').where('id', '=', id).where('practitioner_id', '=', practitionerId).executeTakeFirst(),
    );
    if (Number(res.numDeletedRows) === 0) throw new NotFoundException('Disponibilité introuvable');
    return { deleted: true };
  }

  /**
   * Heures de début libres d'un praticien pour une date et une durée (document 15 §103) : plages du jour,
   * exception, rendez-vous déjà pris et heure courante au Bénin. Seules les heures libres sortent, jamais les
   * rendez-vous eux-mêmes. `reason` explique une liste vide quand la journée est fermée.
   */
  async listFreeSlots(practitionerId: string, date: string, duration: number): Promise<{ date: string; duration: number; slots: string[]; reason: DayClosedReason | 'full' | null }> {
    const practitioner = await this.database.db.selectFrom('practitioners').select('id').where('id', '=', practitionerId).executeTakeFirst();
    if (!practitioner) throw new NotFoundException('Praticien introuvable');
    const notBefore = notBeforeFor(date);
    if (notBefore === 'past_day') return { date, duration, slots: [], reason: 'past_day' };
    const day = await this.database.runAs(SERVICE_CONTEXT, (trx) => loadPractitionerDay(trx, practitionerId, date));
    if (day.windows.length === 0) {
      const exception = await this.database.db.selectFrom('practitioner_exceptions').select('is_available').where('practitioner_id', '=', practitionerId).where(sql<string>`date::text`, '=', date).executeTakeFirst();
      return { date, duration, slots: [], reason: exception && !exception.is_available ? 'day_off' : 'no_availability' };
    }
    const slots = freeSlots({ ...day, duration, notBefore });
    return { date, duration, slots, reason: slots.length ? null : 'full' };
  }

  // --- Exceptions ---
  /** Route publique : le motif (donnée personnelle possible) n'est renvoyé qu'au praticien propriétaire. */
  async listExceptions(practitionerId: string, from?: string, viewerId?: string) {
    let q = this.database.db.selectFrom('practitioner_exceptions').selectAll().where('practitioner_id', '=', practitionerId);
    if (from) q = q.where('date', '>=', from);
    const [rows, owner] = await Promise.all([
      q.orderBy('date').execute(),
      viewerId ? this.database.db.selectFrom('practitioners').select('id').where('id', '=', practitionerId).where('user_id', '=', viewerId).executeTakeFirst() : undefined,
    ]);
    return rows.map((r) => withDateOnly(owner ? r : { ...r, reason: null }, 'date'));
  }

  /**
   * Document 15 §74 : une seule exception par date. Deux exceptions du même jour se contredisaient (« indisponible »
   * et « disponible ») et la recherche de praticien retenait l'une ou l'autre. Contrôle et écriture sous le verrou
   * du praticien, comme les créneaux (§73).
   */
  async addException(userId: string, practitionerId: string, dto: ExceptionDto) {
    const row = await this.database.runAs({ role: 'authenticated', userId }, async (trx) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`practitioner_exceptions:${practitionerId}`}, 0))`.execute(trx);
      const existing = await trx.selectFrom('practitioner_exceptions').select('id').where('practitioner_id', '=', practitionerId).where('date', '=', dto.date).executeTakeFirst();
      if (existing) throw new ConflictException(EXCEPTION_EXISTS_MESSAGE);
      return trx.insertInto('practitioner_exceptions').values({ practitioner_id: practitionerId, date: dto.date, reason: dto.reason ?? null, is_available: dto.isAvailable }).returningAll().executeTakeFirstOrThrow();
    });
    return withDateOnly(row, 'date');
  }

  async deleteException(userId: string, practitionerId: string, id: string) {
    const res = await this.database.runAs({ role: 'authenticated', userId }, (trx) =>
      trx.deleteFrom('practitioner_exceptions').where('id', '=', id).where('practitioner_id', '=', practitionerId).executeTakeFirst(),
    );
    if (Number(res.numDeletedRows) === 0) throw new NotFoundException('Exception introuvable');
    return { deleted: true };
  }

  // --- Tarifs ---
  listRates(practitionerId: string) {
    return this.database.db.selectFrom('practitioner_rates').selectAll().where('practitioner_id', '=', practitionerId).orderBy('service_type').execute();
  }

  /**
   * Document 15 §76 : un seul tarif par type de service. L'acceptation d'un rendez-vous lit le tarif du service
   * (`appointments.service.ts`) : avec deux tarifs, le montant payé dépendait de la ligne renvoyée par la base.
   * Contrôle et écriture sous le verrou du praticien, comme les créneaux (§73) et les exceptions (§74).
   */
  async addRate(userId: string, practitionerId: string, dto: RateDto) {
    return this.database.runAs({ role: 'authenticated', userId }, async (trx) => {
      await lockRates(trx, practitionerId);
      await assertRateServiceFree(trx, practitionerId, dto.serviceType);
      return trx.insertInto('practitioner_rates').values({ practitioner_id: practitionerId, service_type: dto.serviceType, base_price: dto.basePrice, duration_minutes: dto.durationMinutes }).returningAll().executeTakeFirstOrThrow();
    });
  }

  async updateRate(userId: string, practitionerId: string, id: string, dto: RateUpdateDto) {
    return this.database.runAs({ role: 'authenticated', userId }, async (trx) => {
      await lockRates(trx, practitionerId);
      if (dto.serviceType) await assertRateServiceFree(trx, practitionerId, dto.serviceType, id);
      const row = await trx
        .updateTable('practitioner_rates')
        .set({ ...(dto.serviceType ? { service_type: dto.serviceType } : {}), ...(dto.basePrice !== undefined ? { base_price: dto.basePrice } : {}), ...(dto.durationMinutes !== undefined ? { duration_minutes: dto.durationMinutes } : {}), updated_at: new Date() })
        .where('id', '=', id)
        .where('practitioner_id', '=', practitionerId)
        .returningAll()
        .executeTakeFirst();
      if (!row) throw new NotFoundException('Tarif introuvable');
      return row;
    });
  }

  async deleteRate(userId: string, practitionerId: string, id: string) {
    const res = await this.database.runAs({ role: 'authenticated', userId }, (trx) =>
      trx.deleteFrom('practitioner_rates').where('id', '=', id).where('practitioner_id', '=', practitionerId).executeTakeFirst(),
    );
    if (Number(res.numDeletedRows) === 0) throw new NotFoundException('Tarif introuvable');
    return { deleted: true };
  }
}
