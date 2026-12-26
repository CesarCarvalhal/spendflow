import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';
import { RefDto } from '../../common/dto.js';
import { PageQuery } from '../../common/pagination.js';

export class BudgetsQuery extends PageQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  teamId?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Budgets whose period includes this day.' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  on?: string;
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

  @ApiProperty({ enum: BUDGET_STATUSES, enumName: 'BudgetStatus' })
  status!: (typeof BUDGET_STATUSES)[number];
}

export class BudgetDto extends RefDto {
  @ApiProperty()
  team!: RefDto;

  @ApiProperty({ format: 'date' })
  startsOn!: string;

  @ApiProperty({ format: 'date', description: 'Included.' })
  endsOn!: string;

  @ApiProperty()
  amountMinor!: number;

  @ApiProperty({ description: 'Approved purchases without their expense yet.' })
  committedMinor!: number;

  @ApiProperty()
  consumedMinor!: number;

  @ApiProperty({ description: 'Negative when finance authorized an overrun.' })
  availableMinor!: number;

  @ApiProperty({ description: 'Rounded down. 0 when the budget has no amount.' })
  consumedPercent!: number;
}
