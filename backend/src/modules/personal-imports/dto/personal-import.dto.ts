import { Type } from 'class-transformer';
import { USER_LOCALES } from '../../taxonomy/term-locale';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, Matches, MaxLength,
  Min, ValidateNested } from 'class-validator';
import { SpaceRequestDto } from '../../financial-spaces/dto/space-request.dto';

/** Import P1 preview row (spec §7.1): what the browser read from one CSV row. Date and amount may be missing. */
export class PreviewImportRowDto {
  @IsInt() @Min(0) row: number;
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) occurred_on?: string;
  @IsString() @MaxLength(1000) title: string;
  @IsOptional() @IsString() @Matches(/^[1-9][0-9]{0,18}$/) amount_minor?: string;
}

export class PreviewPersonalImportDto extends SpaceRequestDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(2000) @ValidateNested({ each: true }) @Type(() => PreviewImportRowDto)
  rows: PreviewImportRowDto[];
}

export class ImportSourceDto {
  @IsIn(['CSV', 'TEXT']) kind: 'CSV' | 'TEXT';
  @IsString() @Length(1, 200) name: string;
}

/**
 * Import P1 write (spec §7.2). Rows are checked one by one in the service (import-rows.ts), so a failed batch can
 * name each failed row with its EXPENSE_* code instead of one SPACE_INPUT_INVALID for the whole body.
 */
export class CreatePersonalImportDto extends SpaceRequestDto {
  @IsUUID() request_id: string;
  @ValidateNested() @Type(() => ImportSourceDto) source: ImportSourceDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsObject({ each: true }) rows: Array<Record<string, unknown>>;
}

/** Import P2 (spec §6.2). `locale` is the interface language, for the category names; default: the account's. */
export class ParseTextDto extends SpaceRequestDto {
  @IsUUID() request_id: string;
  @IsString() @Length(1, 1000) @Matches(/\S/) text: string;
  @IsOptional() @IsIn(USER_LOCALES) locale?: string;
}

export class SuggestCategoriesDto extends SpaceRequestDto {
  @IsUUID() request_id: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @IsString({ each: true }) @Length(1, 200, { each: true }) titles: string[];
  @IsOptional() @IsIn(USER_LOCALES) locale?: string;
}

export class UndoPersonalImportDto extends SpaceRequestDto {
  @IsUUID() request_id: string;
}
