import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { FinancialSpacesModule } from '../financial-spaces/financial-spaces.module';
import { ExpenseRecordsModule } from '../expense-records/expense-records.module';
import { TaxonomyModule } from '../taxonomy/taxonomy.module';
import { AiCallsModule } from './ai-calls.module';
import { PersonalImportsAiService } from './personal-imports-ai.service';
import { PersonalImportsController } from './personal-imports.controller';
import { PersonalImportsService } from './personal-imports.service';

/** Import P1: CSV rows reviewed in the browser, written to a personal space as one batch that can be undone. P2: entries from a sentence and AI categories. */
@Module({ imports: [AuthModule, PrismaModule, FinancialSpacesModule, ExpenseRecordsModule, TaxonomyModule, AiCallsModule],
  controllers: [PersonalImportsController], providers: [PersonalImportsService, PersonalImportsAiService] })
export class PersonalImportsModule {}
