import { IsIn } from 'class-validator';
import { MONEY_CURRENCIES } from '../../exchange-rates/currencies';
import { SpaceRequestDto } from '../../financial-spaces/dto/space-request.dto';

export class MoneyPreferencesDto extends SpaceRequestDto {
  @IsIn(MONEY_CURRENCIES) main_currency: string;
}
