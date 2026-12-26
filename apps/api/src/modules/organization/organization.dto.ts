import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsInt, Max, Min } from 'class-validator';
import { CanBeMissing, IsName, RefDto } from '../../common/dto.js';

export class OrganizationDto extends RefDto {
  @ApiProperty({ example: 'EUR' })
  currency!: string;

  @ApiProperty({ type: [Number], example: [70, 85, 100] })
  budgetAlertThresholds!: number[];
}

export class UpdateOrganizationDto {
  @ApiPropertyOptional()
  @CanBeMissing()
  @IsName()
  name?: string;

  @ApiPropertyOptional({
    type: [Number],
    description: 'Percentages of a budget that trigger an alert.',
  })
  @CanBeMissing()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(100, { each: true })
  budgetAlertThresholds?: number[];
}
