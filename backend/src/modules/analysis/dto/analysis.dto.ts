import { IsIn, IsString, IsUUID, Matches, ValidateIf } from 'class-validator';
import { SpaceRequestDto } from '../../financial-spaces/dto/space-request.dto';
import { ANALYSIS_PERIODS, ANALYSIS_SCOPES, AnalysisPeriod, AnalysisScope } from '../analysis-period';

export class AnalysisQueryDto extends SpaceRequestDto {
  @IsIn(ANALYSIS_PERIODS) period: AnalysisPeriod;
  /** Any day of the period; the reader's today when left out. */
  @ValidateIf((_o, value) => value !== undefined) @IsString() anchor?: string;
  @ValidateIf((_o, value) => value !== undefined) @IsIn(ANALYSIS_SCOPES) scope?: AnalysisScope;
  @ValidateIf((_o, value) => value !== undefined) @Matches(/^[A-Z]{3}$/) currency?: string;
  @ValidateIf((_o, value) => value !== undefined) @IsIn(['zh-TW', 'en', 'ja']) locale?: string;
}
/** `detail=2` adds fields. Without it the answer keeps its old shape: a web that is still open checks that shape strictly. */
export class AnalysisOverviewQueryDto extends AnalysisQueryDto {
  @ValidateIf((_o, value) => value !== undefined) @IsIn(['2']) detail?: '2';
}
export class AnalysisEntriesQueryDto extends AnalysisQueryDto {
  @IsUUID() category_id: string;
}
