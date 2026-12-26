import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsUUID } from 'class-validator';
import { IsName, RefDto, ToBoolean } from '../../common/dto.js';
import { PageQuery } from '../../common/pagination.js';
import { RequestType, StepType } from '../../generated/prisma/enums.js';

export class CategoriesQuery extends PageQuery {
  @ApiPropertyOptional({ description: 'Only has effect with `settings.manage`.' })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  includeArchived?: boolean;
}

export class CategoryNameDto {
  @ApiProperty()
  @IsName()
  name!: string;
}

export class CategoryDto extends RefDto {
  @ApiProperty()
  isArchived!: boolean;
}

export class FormsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: RequestType, enumName: 'RequestType' })
  @IsOptional()
  @IsIn(Object.values(RequestType))
  type?: RequestType;
}

export class ResolveFormQuery {
  @ApiProperty({ enum: RequestType, enumName: 'RequestType' })
  @IsIn(Object.values(RequestType))
  type!: RequestType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  categoryId!: string;
}

export class FormDto extends RefDto {
  @ApiProperty({ enum: RequestType, enumName: 'RequestType' })
  requestType!: RequestType;

  @ApiProperty()
  isDefault!: boolean;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty({ description: 'Version that new requests use.' })
  version!: number;

  @ApiProperty({ description: 'Custom fields in that version.' })
  fieldCount!: number;

  @ApiProperty({ type: [RefDto] })
  categories!: RefDto[];
}

export class FormVersionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  formId!: string;

  @ApiProperty()
  version!: number;

  @ApiProperty()
  isCurrent!: boolean;

  @ApiProperty({ type: [Object], description: 'Described in docs/DATABASE.md, `form_versions`.' })
  fields!: object[];

  @ApiProperty()
  publishedBy!: RefDto;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

class ApprovalRuleStepDto {
  @ApiProperty({ enum: StepType, enumName: 'StepType' })
  type!: StepType;

  @ApiProperty({ type: RefDto, nullable: true })
  assignee!: RefDto | null;
}

export class ApprovalRuleDto extends RefDto {
  @ApiProperty({ description: 'The first rule that matches applies, lowest number first.' })
  priority!: number;

  @ApiProperty()
  isDefault!: boolean;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty({ enum: RequestType, enumName: 'RequestType', nullable: true })
  requestType!: RequestType | null;

  @ApiProperty({ type: RefDto, nullable: true })
  team!: RefDto | null;

  @ApiProperty({ type: RefDto, nullable: true })
  category!: RefDto | null;

  @ApiProperty({ type: Number, nullable: true })
  aboveAmountMinor!: number | null;

  @ApiProperty({ type: [ApprovalRuleStepDto] })
  steps!: ApprovalRuleStepDto[];
}
