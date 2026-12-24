import { Module } from '@nestjs/common';
import { FinancialSpacesModule } from '../financial-spaces/financial-spaces.module';
import { LlmModule } from '../llm/llm.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AiCallsService } from './ai-calls.service';

@Module({ imports: [PrismaModule, FinancialSpacesModule, LlmModule], providers: [AiCallsService], exports: [AiCallsService, LlmModule] })
export class AiCallsModule {}
