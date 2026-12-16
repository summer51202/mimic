import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, RequestUser } from '../auth/jwt-auth.guard';
import { CreatePersonalImportDto, PreviewPersonalImportDto, UndoPersonalImportDto } from './dto/personal-import.dto';
import { PersonalImportsService } from './personal-imports.service';

@Controller('spaces/:spaceId/personal-imports')
@UseGuards(JwtAuthGuard)
export class PersonalImportsController {
  constructor(private readonly imports: PersonalImportsService) {}

  @Post('preview')
  @HttpCode(200)
  async preview(@Param('spaceId', ParseUUIDPipe) spaceId: string, @CurrentUser() user: RequestUser, @Body() dto: PreviewPersonalImportDto) {
    return { data: await this.imports.preview(spaceId, user.userId, dto) };
  }

  @Post()
  async create(@Param('spaceId', ParseUUIDPipe) spaceId: string, @CurrentUser() user: RequestUser, @Body() dto: CreatePersonalImportDto) {
    return { data: await this.imports.create(spaceId, user.userId, dto) };
  }

  @Get()
  async list(@Param('spaceId', ParseUUIDPipe) spaceId: string, @CurrentUser() user: RequestUser) {
    return { data: await this.imports.list(spaceId, user.userId) };
  }

  @Post(':batchId/undo')
  @HttpCode(200)
  async undo(@Param('spaceId', ParseUUIDPipe) spaceId: string, @Param('batchId', ParseUUIDPipe) batchId: string,
    @CurrentUser() user: RequestUser, @Body() dto: UndoPersonalImportDto) {
    return { data: await this.imports.undo(spaceId, batchId, user.userId, dto) };
  }
}
