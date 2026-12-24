import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, RequestUser } from '../auth/jwt-auth.guard';
import { AnalysisService } from './analysis.service';
import { AnalysisEntriesQueryDto, AnalysisOverviewQueryDto } from './dto/analysis.dto';

/** Read only: no writes, and no milestone observation. */
@Controller('me/analysis')
@UseGuards(JwtAuthGuard)
export class AnalysisController {
  constructor(private readonly analysis: AnalysisService) {}

  @Get()
  async overview(@CurrentUser() actor: RequestUser, @Query() query: AnalysisOverviewQueryDto) {
    return { data: await this.analysis.overview(actor.userId, query) };
  }

  @Get('entries')
  async entries(@CurrentUser() actor: RequestUser, @Query() query: AnalysisEntriesQueryDto) {
    return { data: await this.analysis.entries(actor.userId, query) };
  }
}
