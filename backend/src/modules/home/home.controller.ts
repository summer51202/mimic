import { Controller, Get, Logger, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, RequestUser } from '../auth/jwt-auth.guard';
import { MilestonesService } from '../milestones/milestones.service';
import { HomeService } from './home.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class HomeController {
  private readonly logger = new Logger(HomeController.name);

  constructor(private readonly service: HomeService, private readonly milestones?: MilestonesService) {}

  @Get('home')
  async home(@CurrentUser() actor: RequestUser, @Query('group_id') groupId?: string) {
    const data = await this.service.home(actor.userId, groupId);
    await this.observeQuestBoard(actor.userId, data.task_count);
    return { data };
  }

  @Get('tasks')
  async tasks(@CurrentUser() actor: RequestUser) {
    const data = await this.service.tasks(actor.userId);
    await this.observeQuestBoard(actor.userId, data.count);
    return { data };
  }

  /**
   * Phase milestones §3.1: every computed task count feeds the quest-board edge detection. It runs after the
   * read, so the response is unchanged, and a failure here never fails Home or the task center.
   */
  private async observeQuestBoard(userId: string, taskCount: number) {
    try {
      await this.milestones?.observeQuestBoard(userId, taskCount);
    } catch (error) {
      this.logger.error(`QUEST_BOARD_OBSERVE_FAILED ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
