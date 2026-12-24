import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ExchangeRatesService } from './exchange-rates.service';
import { RateSource, rateSourceFromEnv } from './rate-source';

@Module({
  imports: [PrismaModule],
  providers: [ExchangeRatesService, { provide: RateSource, useFactory: () => rateSourceFromEnv(process.env) }],
  exports: [ExchangeRatesService],
})
export class ExchangeRatesModule {}
