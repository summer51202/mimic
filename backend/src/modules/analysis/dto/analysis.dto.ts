import { IsIn, IsString, IsUUID, Matches, ValidateIf } from 'class-validator';
import { SpaceRequestDto } from '../../financial-spaces/dto/space-request.dto';
import { ANALYSIS_PERIODS, ANALYSIS_SCOPES, AnalysisPeriod, AnalysisScope } from '../analysis-period';

/**
 * `detail=2` adds fields. Without it the answers keep their old shape: a web that is still open checks that shape strictly.
 * `currency=CONVERTED` (everything in the main currency) needs it, because that answer has fields of its own.
 * `prefer` lets the server choose when no currency is given: the usual one where the period has it, otherwise (`AUTO`) converted
 * where it has two or more. Without `prefer` nothing is converted unasked: a web from before 2026-12-25 cannot read that answer.
 */
export class AnalysisQueryDto extends SpaceRequestDto {
  @IsIn(ANALYSIS_PERIODS) period: AnalysisPeriod;
  /** Any day of the period; the reader's today when left out. */
  @ValidateIf((_o, value) => value !== undefined) @IsString() anchor?: string;
  @ValidateIf((_o, value) => value !== undefined) @IsIn(ANALYSIS_SCOPES) scope?: AnalysisScope;
  @ValidateIf((_o, value) => value !== undefined) @Matches(/^([A-Z]{3}|CONVERTED)$/) currency?: string;
  @ValidateIf((_o, value) => value !== undefined) @Matches(/^([A-Z]{3}|CONVERTED|AUTO)$/) prefer?: string;
  @ValidateIf((_o, value) => value !== undefined) @IsIn(['zh-TW', 'en', 'ja']) locale?: string;
  @ValidateIf((_o, value) => value !== undefined) @IsIn(['2']) detail?: '2';
}
export class AnalysisEntriesQueryDto extends AnalysisQueryDto {
  @IsUUID() category_id: string;
}
