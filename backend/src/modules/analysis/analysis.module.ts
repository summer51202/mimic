import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import { FinancialSpacesModule } from '../financial-spaces/financial-spaces.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AnalysisController } from './analysis.controller';
import { AnalysisService } from './analysis.service';

@Module({
  imports: [AuthModule, PrismaModule, FinancialSpacesModule, ExchangeRatesModule],
  controllers: [AnalysisController],
  providers: [AnalysisService],
})
export class AnalysisModule {}
