import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID, ValidateIf } from 'class-validator';

/** Strict like the space requests: unknown fields are rejected, not stripped. */
class StrictMilestoneRequest {
  static readonly strictSpaceRequest = true;
}

export class MilestonePageDto extends StrictMilestoneRequest {
  @ValidateIf((_o, value) => value !== undefined) @IsUUID() cursor?: string;
}

export class CelebrateMilestonesDto extends StrictMilestoneRequest {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @IsUUID('all', { each: true }) ids: string[];
}
