import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, RequestUser } from '../auth/jwt-auth.guard';
import { CelebrateMilestonesDto, MilestonePageDto } from './dto/milestones.dto';
import { MilestonesService } from './milestones.service';

/** Phase milestones (spec §4.2). Every route reads or writes only the signed-in user's own recipient rows. */
@Controller('me/milestones')
@UseGuards(JwtAuthGuard)
export class MilestonesController {
  constructor(private readonly milestones: MilestonesService) {}

  @Get()
  async list(@CurrentUser() actor: RequestUser, @Query() query: MilestonePageDto) {
    return { data: await this.milestones.list(actor.userId, query.cursor) };
  }

  @Get('pending')
  async pending(@CurrentUser() actor: RequestUser) {
    return { data: await this.milestones.pending(actor.userId) };
  }

  @Post('celebrated') @HttpCode(200)
  async celebrated(@CurrentUser() actor: RequestUser, @Body() dto: CelebrateMilestonesDto) {
    return { data: await this.milestones.celebrate(actor.userId, dto.ids) };
  }
}
