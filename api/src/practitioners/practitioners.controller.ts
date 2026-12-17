import { Body, Controller, Delete, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Query, UnauthorizedException, UseGuards, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccountStatusService } from '../auth/account-status.service';
import { TokensService } from '../auth/tokens.service';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  AvailabilityDto, availabilitySchema, AvailabilityUpdateDto, availabilityUpdateSchema, AvailableQuery, availableQuerySchema,
  ExceptionDto, exceptionSchema, FreeSlotsQuery, freeSlotsQuerySchema, ListPractitionersQuery, listPractitionersQuerySchema, RateDto, rateSchema, RateUpdateDto, rateUpdateSchema,
  RegisterPractitionerDto, registerPractitionerSchema, UpdatePractitionerDto, updatePractitionerSchema, updateDocumentsSchema, UpdateDocumentsDto,
} from './practitioners.dto';
import { PractitionersService } from './practitioners.service';
import { ScheduleService } from './schedule.service';

@ApiTags('practitioners')
@Controller('practitioners')
export class PractitionersController {
  constructor(
    private readonly practitioners: PractitionersService,
    private readonly schedule: ScheduleService,
    private readonly tokens: TokensService,
    private readonly accounts: AccountStatusService,
  ) {}

  // --- Public ---
  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Liste publique des praticiens validés (ex get_public_practitioners) ; coordonnées arrondies pour un utilisateur connecté' })
  list(@CurrentUser() user: AuthenticatedUser | undefined, @Query(new ZodValidationPipe(listPractitionersQuerySchema)) q: ListPractitionersQuery) {
    return this.practitioners.listPublic(q, { includeCoordinates: !!user });
  }

  @Get('available')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Praticiens disponibles autour d’un point à une date/heure (ex find-available-practitioner) ; distance arrondie au demi-kilomètre' })
  available(@Query(new ZodValidationPipe(availableQuerySchema)) q: AvailableQuery) {
    return this.practitioners.findAvailable(q);
  }

  // --- Espace praticien (déclaré avant :id pour la priorité de route) ---
  @Post('register')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Inscription praticien/coach atomique avec documents KYC (ex create-practitioner-account)' })
  register(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(registerPractitionerSchema)) dto: RegisterPractitionerDto) {
    return this.practitioners.register(user.id, dto);
  }

  @Post('register/pending')
  @ApiHeader({ name: 'x-registration-token', required: true, description: 'Jeton remis par POST /auth/register (e-mail à confirmer)' })
  @ApiOperation({ summary: "Même inscription praticien, envoyée avant la confirmation de l'e-mail avec le jeton d'inscription" })
  async registerPending(@Headers('x-registration-token') token: string | undefined, @Body(new ZodValidationPipe(registerPractitionerSchema)) dto: RegisterPractitionerDto) {
    const userId = token ? await this.tokens.verifyPractitionerRegistrationToken(token) : null;
    if (!userId) throw new UnauthorizedException("Jeton d'inscription invalide ou expiré. Connectez-vous pour finaliser votre inscription.");
    await this.accounts.assertActive(userId);
    return this.practitioners.registerBeforeEmailVerification(userId, dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  getOwn(@CurrentUser() user: AuthenticatedUser) {
    return this.practitioners.getOwn(user.id);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  updateOwn(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(updatePractitionerSchema)) dto: UpdatePractitionerDto) {
    return this.practitioners.updateOwn(user.id, dto);
  }

  @Put('me/documents')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remplace un document KYC et remet le dossier en attente de validation (ex DocumentsSection)' })
  updateDocuments(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(updateDocumentsSchema)) dto: UpdateDocumentsDto) {
    return this.practitioners.updateDocuments(user.id, dto);
  }

  @Post('me/availability')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async addAvailability(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(availabilitySchema)) dto: AvailabilityDto) {
    return this.schedule.addAvailability(user.id, await this.practitioners.requireOwnId(user.id), dto);
  }

  @Patch('me/availability/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async updateAvailability(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(availabilityUpdateSchema)) dto: AvailabilityUpdateDto) {
    return this.schedule.updateAvailability(user.id, await this.practitioners.requireOwnId(user.id), id, dto);
  }

  @Delete('me/availability/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async deleteAvailability(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.schedule.deleteAvailability(user.id, await this.practitioners.requireOwnId(user.id), id);
  }

  @Post('me/exceptions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async addException(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(exceptionSchema)) dto: ExceptionDto) {
    return this.schedule.addException(user.id, await this.practitioners.requireOwnId(user.id), dto);
  }

  @Delete('me/exceptions/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async deleteException(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.schedule.deleteException(user.id, await this.practitioners.requireOwnId(user.id), id);
  }

  @Post('me/rates')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async addRate(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(rateSchema)) dto: RateDto) {
    return this.schedule.addRate(user.id, await this.practitioners.requireOwnId(user.id), dto);
  }

  @Patch('me/rates/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async updateRate(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(rateUpdateSchema)) dto: RateUpdateDto) {
    return this.schedule.updateRate(user.id, await this.practitioners.requireOwnId(user.id), id, dto);
  }

  @Delete('me/rates/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async deleteRate(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.schedule.deleteRate(user.id, await this.practitioners.requireOwnId(user.id), id);
  }

  // --- Public, par identifiant ---
  @Get(':id')
  getPublic(@Param('id', ParseUUIDPipe) id: string) {
    return this.practitioners.getPublic(id);
  }

  @Get(':id/availability')
  listAvailability(@Param('id', ParseUUIDPipe) id: string) {
    return this.schedule.listAvailability(id);
  }

  @Get(':id/slots')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Heures de début libres pour une date et une durée (plages, exception, rendez-vous pris, heure du Bénin)' })
  listFreeSlots(@Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(freeSlotsQuerySchema)) q: FreeSlotsQuery) {
    return this.schedule.listFreeSlots(id, q.date, q.duration);
  }

  @Get(':id/exceptions')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Exceptions de planning ; le motif n’est renvoyé qu’au praticien propriétaire' })
  listExceptions(@CurrentUser() user: AuthenticatedUser | undefined, @Param('id', ParseUUIDPipe) id: string, @Query('from') from?: string) {
    return this.schedule.listExceptions(id, from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : undefined, user?.id);
  }

  @Get(':id/rates')
  listRates(@Param('id', ParseUUIDPipe) id: string) {
    return this.schedule.listRates(id);
  }
}
