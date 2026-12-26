import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { CanBeMissing, IsName, RefDto, ToBoolean } from '../../common/dto.js';
import { PageQuery } from '../../common/pagination.js';
import { RequestType, StepType } from '../../generated/prisma/enums.js';
import { FormFieldDto } from './form-field.dto.js';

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

export class CreateFormDto {
  @ApiProperty()
  @IsName()
  name!: string;

  @ApiProperty({ enum: RequestType, enumName: 'RequestType' })
  @IsIn(Object.values(RequestType))
  requestType!: RequestType;

  @ApiPropertyOptional({ format: 'uuid', description: 'Form whose fields are copied.' })
  @CanBeMissing()
  @IsUUID()
  copyFromId?: string;
}

export class UpdateFormDto {
  @ApiPropertyOptional()
  @CanBeMissing()
  @IsName()
  name?: string;

  @ApiPropertyOptional({ description: 'An inactive form loses its categories.' })
  @CanBeMissing()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'Replaces the previous ones, and takes them from other forms of the same type.',
  })
  @CanBeMissing()
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  categoryIds?: string[];
}

export class PublishFormDto {
  @ApiProperty({ description: 'Version the person was editing.' })
  @IsInt()
  baseVersion!: number;

  @ApiProperty({ type: [FormFieldDto], description: 'Complete definition, in order.' })
  @IsArray()
  fields!: unknown[];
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

  @ApiProperty({ type: [FormFieldDto] })
  fields!: FormFieldDto[];

  @ApiProperty()
  publishedBy!: RefDto;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

class ApprovalRuleStepInputDto {
  @ApiProperty({ enum: StepType, enumName: 'StepType' })
  @IsIn(Object.values(StepType))
  type!: StepType;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Only, and always, in `SPECIFIC_USER`.',
  })
  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;
}

/** The default rule has no conditions and is always active. */
export class SaveApprovalRuleDto {
  @ApiProperty()
  @IsName()
  name!: string;

  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;

  @ApiPropertyOptional({ enum: RequestType, enumName: 'RequestType', nullable: true })
  @IsOptional()
  @IsIn(Object.values(RequestType))
  requestType?: RequestType | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  teamId?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Applies to amounts strictly above it.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000_000_000_000)
  aboveAmountMinor?: number | null;

  @ApiProperty({ type: [ApprovalRuleStepInputDto], description: 'In the order they are decided.' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => ApprovalRuleStepInputDto)
  steps!: ApprovalRuleStepInputDto[];
}

export class ApprovalRulesOrderDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'Every rule except the default one, which always goes last.',
  })
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids!: string[];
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
