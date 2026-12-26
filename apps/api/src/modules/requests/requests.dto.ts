import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { CanBeMissing, IsLine, IsSearch, IsText, RefDto, ToBoolean } from '../../common/dto.js';
import { PageQuery } from '../../common/pagination.js';
import {
  RequestStatus,
  RequestType,
  StepOrigin,
  StepStatus,
  StepType,
} from '../../generated/prisma/enums.js';
import { BudgetImpactDto } from '../budgets/budgets.dto.js';
import { FormFieldDto } from '../settings/form-field.dto.js';
import { REQUEST_ACTIONS, type RequestAction } from './request-access.js';

const SORTS = ['createdAt', '-createdAt', 'amountMinor', '-amountMinor'] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class RequestsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: RequestType, enumName: 'RequestType' })
  @IsOptional()
  @IsIn(Object.values(RequestType))
  type?: RequestType;

  @ApiPropertyOptional({ enum: RequestStatus, enumName: 'RequestStatus' })
  @IsOptional()
  @IsIn(Object.values(RequestStatus))
  status?: RequestStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  teamId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  requesterId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Expenses linked to this purchase.' })
  @IsOptional()
  @IsUUID()
  purchaseId?: string;

  @ApiPropertyOptional({ description: 'Only the ones created by the person who asks.' })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  mine?: boolean;

  @ApiPropertyOptional({ format: 'date', description: 'First spend date, included.' })
  @IsOptional()
  @Matches(DAY)
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Last spend date, included.' })
  @IsOptional()
  @Matches(DAY)
  @IsISO8601({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: 'Number (`SF-42` or `42`), title, supplier or requester.' })
  @IsOptional()
  @IsSearch()
  search?: string;

  @ApiPropertyOptional({ enum: SORTS, default: '-createdAt' })
  @IsOptional()
  @IsIn(SORTS)
  sort: (typeof SORTS)[number] = '-createdAt';
}

/** Every field but `type` can change while the request is a draft or was returned. */
class RequestFieldsDto {
  @ApiProperty({ type: String, required: false, nullable: true })
  @IsOptional()
  @IsText(2000)
  description?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  @IsOptional()
  @IsLine(120)
  supplier?: string | null;

  @ApiProperty({ type: Number, required: false, nullable: true, example: 120_000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000_000_000_000)
  amountMinor?: number | null;

  @ApiProperty({
    type: String,
    format: 'date',
    required: false,
    nullable: true,
    description: 'Expected in purchases, real in expenses.',
  })
  @IsOptional()
  @Matches(DAY)
  @IsISO8601({ strict: true })
  spendDate?: string | null;

  @ApiProperty({
    type: String,
    format: 'uuid',
    required: false,
    nullable: true,
    description: 'Approved purchase that this expense pays for.',
  })
  @IsOptional()
  @IsUUID()
  purchaseId?: string | null;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Answers to the custom fields, by key. Replaces all the previous ones.',
  })
  @CanBeMissing()
  @IsObject()
  customValues?: Record<string, unknown>;
}

export class CreateRequestDto extends RequestFieldsDto {
  @ApiProperty({ enum: RequestType, enumName: 'RequestType' })
  @IsIn(Object.values(RequestType))
  type!: RequestType;

  @ApiProperty()
  @IsLine(120)
  title!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  teamId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  categoryId!: string;
}

export class RequestVersionDto {
  @ApiProperty({ description: 'The one the person was looking at.' })
  @IsInt()
  version!: number;
}

export class UpdateRequestDto extends RequestFieldsDto {
  @ApiProperty({ description: 'The one the person was looking at.' })
  @IsInt()
  version!: number;

  @ApiPropertyOptional()
  @CanBeMissing()
  @IsLine(120)
  title?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @CanBeMissing()
  @IsUUID()
  teamId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @CanBeMissing()
  @IsUUID()
  categoryId?: string;
}

export class CancelRequestDto extends RequestVersionDto {
  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 2000,
    description: 'Required to cancel an approved purchase.',
  })
  @IsOptional()
  @IsText(2000)
  comment?: string | null;
}

export const DECISIONS = ['APPROVE', 'REJECT', 'RETURN'] as const;
export type Decision = (typeof DECISIONS)[number];

export class DecisionDto extends RequestVersionDto {
  @ApiProperty({ format: 'uuid', description: 'The active step the person was looking at.' })
  @IsUUID()
  stepId!: string;

  @ApiProperty({ enum: DECISIONS, enumName: 'Decision' })
  @IsIn(DECISIONS)
  decision!: Decision;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 2000,
    description: 'Required to reject, to return and to authorize an overrun.',
  })
  @IsOptional()
  @IsText(2000)
  comment?: string | null;

  @ApiProperty({
    type: Number,
    required: false,
    nullable: true,
    description:
      'Only to approve a finance step: the `missingMinor` that the person saw and accepts.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000_000_000_000)
  authorizedOverrunMinor?: number | null;
}

export class CreateCommentDto {
  @ApiProperty({ maxLength: 2000 })
  @IsText(2000)
  @IsNotEmpty()
  body!: string;
}

export class RequestCommentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  body!: string;
}

export class ApprovalsQuery extends PageQuery {
  @ApiPropertyOptional({
    enum: ['mine', 'all'],
    default: 'mine',
    description: 'With `all`, an admin also gets what they could decide as a substitute.',
  })
  @CanBeMissing()
  @IsIn(['mine', 'all'])
  scope: 'mine' | 'all' = 'mine';
}

export class UploadAttachmentDto {
  @ApiPropertyOptional({ description: 'Key of the `FILE` field it answers.' })
  @CanBeMissing()
  @IsLine(80)
  fieldKey?: string;
}

class CurrentStepDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: StepType, enumName: 'StepType' })
  type!: StepType;

  @ApiProperty({ type: RefDto, nullable: true })
  assignee!: RefDto | null;
}

export class RequestSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  number!: number;

  @ApiProperty({ enum: RequestType, enumName: 'RequestType' })
  type!: RequestType;

  @ApiProperty({ enum: RequestStatus, enumName: 'RequestStatus' })
  status!: RequestStatus;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: String, nullable: true })
  supplier!: string | null;

  @ApiProperty({ type: Number, nullable: true })
  amountMinor!: number | null;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  spendDate!: string | null;

  @ApiProperty()
  requester!: RefDto;

  @ApiProperty()
  team!: RefDto;

  @ApiProperty()
  category!: RefDto;

  @ApiProperty({ type: CurrentStepDto, nullable: true })
  currentStep!: CurrentStepDto | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

class RequestStepDto extends CurrentStepDto {
  @ApiProperty()
  round!: number;

  @ApiProperty()
  position!: number;

  @ApiProperty({ enum: StepOrigin, enumName: 'StepOrigin' })
  origin!: StepOrigin;

  @ApiProperty({ enum: StepStatus, enumName: 'StepStatus' })
  status!: StepStatus;

  @ApiProperty({ type: RefDto, nullable: true })
  decidedBy!: RefDto | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  decidedAt!: string | null;

  @ApiProperty({ type: Number, nullable: true })
  authorizedOverrunMinor!: number | null;
}

export class RequestAttachmentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  fieldKey!: string | null;

  @ApiProperty()
  fileName!: string;

  @ApiProperty()
  mimeType!: string;

  @ApiProperty()
  sizeBytes!: number;
}

class LinkedPurchaseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  number!: number;

  @ApiProperty()
  title!: string;
}

class RequestFormVersionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  formId!: string;

  @ApiProperty()
  version!: number;

  @ApiProperty({ type: [FormFieldDto] })
  fields!: FormFieldDto[];
}

export class RequestDetailDto extends RequestSummaryDto {
  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ description: 'Send it back when changing the request.' })
  version!: number;

  @ApiProperty()
  round!: number;

  @ApiProperty({ example: 'EUR' })
  currency!: string;

  @ApiProperty()
  formVersion!: RequestFormVersionDto;

  @ApiProperty({ type: 'object', additionalProperties: true })
  customValues!: Record<string, unknown>;

  @ApiProperty({ type: [RequestStepDto], description: 'Steps of every round, in order.' })
  steps!: RequestStepDto[];

  @ApiProperty({ type: [RequestAttachmentDto] })
  attachments!: RequestAttachmentDto[];

  @ApiProperty({
    type: LinkedPurchaseDto,
    nullable: true,
    description: 'Null also when the person cannot see that purchase.',
  })
  purchase!: LinkedPurchaseDto | null;

  @ApiProperty({
    type: BudgetImpactDto,
    nullable: true,
    description:
      'Only while it is not resolved and has amount and date. Null also when the person cannot see that budget.',
  })
  budget!: BudgetImpactDto | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'What an approved purchase still holds without its expense.',
  })
  committedMinor!: number | null;

  @ApiProperty({ enum: REQUEST_ACTIONS, enumName: 'RequestAction', isArray: true })
  allowedActions!: RequestAction[];
}

export class RequestEventDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'request.returned' })
  action!: string;

  @ApiProperty({ type: RefDto, nullable: true, description: 'Null when the system did it.' })
  actor!: RefDto | null;

  @ApiProperty({ enum: RequestStatus, enumName: 'RequestStatus', nullable: true })
  fromStatus!: RequestStatus | null;

  @ApiProperty({ enum: RequestStatus, enumName: 'RequestStatus', nullable: true })
  toStatus!: RequestStatus | null;

  @ApiProperty({ type: String, nullable: true })
  comment!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}
