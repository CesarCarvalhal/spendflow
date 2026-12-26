import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsISO8601, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { CanBeMissing, IsName, RefDto } from '../../common/dto.js';
import { PageQuery } from '../../common/pagination.js';
import { BudgetEntryType } from '../../generated/prisma/enums.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 10_000_000_000_000;

export class OverviewQuery {
  @ApiPropertyOptional({ format: 'date', description: 'Budgets whose period includes this day.' })
  @IsOptional()
  @Matches(DAY)
  @IsISO8601({ strict: true })
  on?: string;
}

export class BudgetsQuery extends PageQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  teamId?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Budgets whose period includes this day.' })
  @IsOptional()
  @Matches(DAY)
  @IsISO8601({ strict: true })
  on?: string;
}

export class CreateBudgetDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  teamId!: string;

  @ApiProperty({ example: '2027' })
  @IsName()
  name!: string;

  @ApiProperty({ format: 'date' })
  @Matches(DAY)
  @IsISO8601({ strict: true })
  startsOn!: string;

  @ApiProperty({ format: 'date', description: 'Included.' })
  @Matches(DAY)
  @IsISO8601({ strict: true })
  endsOn!: string;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT)
  amountMinor!: number;
}

/** The team never changes. The period, only without entries. */
export class UpdateBudgetDto {
  @ApiPropertyOptional()
  @CanBeMissing()
  @IsName()
  name?: string;

  @ApiPropertyOptional({ format: 'date' })
  @CanBeMissing()
  @Matches(DAY)
  @IsISO8601({ strict: true })
  startsOn?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Included.' })
  @CanBeMissing()
  @Matches(DAY)
  @IsISO8601({ strict: true })
  endsOn?: string;

  @ApiPropertyOptional({ minimum: 0 })
  @CanBeMissing()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT)
  amountMinor?: number;
}

export const BUDGET_STATUSES = ['SUFFICIENT', 'INSUFFICIENT', 'MISSING'] as const;

export class BudgetImpactDto {
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  id!: string | null;

  @ApiProperty({ description: '0 without a budget.' })
  availableMinor!: number;

  @ApiProperty({
    description:
      'What the request takes from the available amount: only the excess in linked expenses.',
  })
  neededMinor!: number;

  @ApiProperty({
    description: 'How far below zero the budget would end. Finance authorizes this amount.',
  })
  missingMinor!: number;

  @ApiProperty({ enum: BUDGET_STATUSES, enumName: 'BudgetStatus' })
  status!: (typeof BUDGET_STATUSES)[number];
}

class BudgetTotalsDto {
  @ApiProperty()
  amountMinor!: number;

  @ApiProperty({ description: 'Approved purchases without their expense yet.' })
  committedMinor!: number;

  @ApiProperty()
  consumedMinor!: number;

  @ApiProperty({ description: 'Negative when finance authorized an overrun.' })
  availableMinor!: number;

  @ApiProperty({
    description:
      'Waiting for approval; it reserves nothing. Without the expenses of a purchase, whose money is already committed.',
  })
  pendingMinor!: number;

  @ApiProperty({ description: 'Rounded down. 100 when there is no amount and something is spent.' })
  consumedPercent!: number;
}

export class BudgetsOverviewDto extends BudgetTotalsDto {
  @ApiProperty({ format: 'date' })
  on!: string;

  @ApiProperty({ description: 'How many budgets add up here.' })
  budgets!: number;
}

export class BudgetDto extends BudgetTotalsDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  team!: RefDto;

  @ApiProperty({ format: 'date' })
  startsOn!: string;

  @ApiProperty({ format: 'date', description: 'Included.' })
  endsOn!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'The highest alert threshold of the company that the consumption has reached.',
  })
  reachedThreshold!: number | null;

  @ApiProperty({ description: 'Entries, breakdown and commitments.' })
  canSeeDetails!: boolean;
}

class RequestRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  number!: number;

  @ApiProperty()
  title!: string;
}

export class BudgetEntryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: BudgetEntryType, enumName: 'BudgetEntryType' })
  type!: BudgetEntryType;

  @ApiProperty()
  amountMinor!: number;

  @ApiProperty({ description: 'The request that caused it.' })
  request!: RequestRefDto;

  @ApiProperty({ description: 'Whoever made the last decision.' })
  actor!: RefDto;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class BudgetCommitmentDto extends RequestRefDto {
  @ApiProperty({ type: String, nullable: true })
  supplier!: string | null;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  spendDate!: string | null;

  @ApiProperty({ description: 'What was approved.' })
  amountMinor!: number;

  @ApiProperty({ description: 'What is left without its expense.' })
  committedMinor!: number;
}

class MonthConsumptionDto {
  @ApiProperty({ example: '2027-01', description: 'Month of the expense, not of its approval.' })
  month!: string;

  @ApiProperty()
  consumedMinor!: number;
}

class CategoryConsumptionDto {
  @ApiProperty()
  category!: RefDto;

  @ApiProperty()
  consumedMinor!: number;
}

export class BudgetBreakdownDto {
  @ApiProperty({ type: [MonthConsumptionDto], description: 'Only months with expenses, in order.' })
  byMonth!: MonthConsumptionDto[];

  @ApiProperty({ type: [CategoryConsumptionDto], description: 'The highest first.' })
  byCategory!: CategoryConsumptionDto[];
}
