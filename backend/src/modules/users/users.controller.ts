import { Body, Controller, Get, NotFoundException, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, RequestUser } from '../auth/jwt-auth.guard';
import { toAvatarClass } from './avatar-class';
import { MoneyPreferencesDto } from './dto/money-preferences.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { UsersService } from './users.service';

@UseGuards(JwtAuthGuard)
@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  async getMe(@CurrentUser() user: RequestUser) {
    const currentUser = await this.usersService.findById(user.userId);
    return { data: this.mapMe(currentUser) };
  }

  @Patch('me')
  async updateMe(@CurrentUser() user: RequestUser, @Body() dto: UpdateMeDto) {
    return this.updateCurrentUser(user, dto);
  }

  @Post('me')
  async updateMeCompatibility(
    @CurrentUser() user: RequestUser,
    @Body() dto: UpdateMeDto,
  ) {
    return this.updateCurrentUser(user, dto);
  }

  /** Its own endpoint: an open web checks the shape of `GET /me` strictly, so nothing can be added there. */
  @Get('me/preferences/money')
  async moneyPreferences(@CurrentUser() user: RequestUser) {
    const currentUser = await this.usersService.findById(user.userId);
    if (!currentUser) throw new NotFoundException('USER_NOT_FOUND');
    return { data: { main_currency: currentUser.mainCurrency } };
  }

  @Patch('me/preferences/money')
  async updateMoneyPreferences(@CurrentUser() user: RequestUser, @Body() dto: MoneyPreferencesDto) {
    const updatedUser = await this.usersService.updateProfile(user.userId, { mainCurrency: dto.main_currency });
    return { data: { main_currency: updatedUser.mainCurrency } };
  }

  private async updateCurrentUser(
    user: RequestUser,
    dto: UpdateMeDto,
  ) {
    const updatedUser = await this.usersService.updateProfile(user.userId, {
      displayName: dto.display_name,
      locale: dto.locale,
      timezone: dto.timezone,
      avatarClass: toAvatarClass(dto.avatar_class) ?? undefined,
      avatarPromptDismissed: dto.avatar_prompt_dismissed === true ? true : undefined,
    });
    return { data: this.mapMe(updatedUser) };
  }

  private mapMe(
    user: {
      id: string;
      mimicId: string;
      email: string;
      displayName: string;
      locale: string;
      timezone: string;
      avatarClass?: string | null;
      avatarPromptDismissedAt?: Date | null;
    } | null,
  ) {
    if (!user) {
      return {};
    }

    return {
      id: user.id,
      mimic_id: user.mimicId,
      email: user.email,
      display_name: user.displayName,
      locale: user.locale,
      timezone: user.timezone,
      avatar_class: toAvatarClass(user.avatarClass),
      avatar_prompt_dismissed: user.avatarPromptDismissedAt != null,
    };
  }
}
