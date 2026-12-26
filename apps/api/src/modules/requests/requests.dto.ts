import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';
import { IsSearch, RefDto, ToBoolean } from '../../common/dto.js';
import { PageQuery } from '../../common/pagination.js';
import {
  RequestStatus,
  RequestType,
  StepOrigin,
  StepStatus,
  StepType,
} from '../../generated/prisma/enums.js';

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
}

class RequestAttachmentDto {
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

  @ApiProperty({ type: [Object] })
  fields!: object[];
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

  @ApiProperty({ type: Object })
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
}
