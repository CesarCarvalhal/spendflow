import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { ToBoolean } from '../../common/dto.js';
import { PageQuery } from '../../common/pagination.js';
import { NotificationType } from '../../generated/prisma/enums.js';

export class NotificationsQuery extends PageQuery {
  @ApiPropertyOptional({ description: 'Only the ones without reading.' })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  unread?: boolean;
}

/** The minimum needed to show it. */
class NotificationDataDto {
  @ApiProperty({ description: 'Title of the request, or team of the budget.' })
  title!: string;

  @ApiPropertyOptional({ description: 'Percentage reached, in budget alerts.' })
  threshold?: number;
}

export class NotificationDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: NotificationType, enumName: 'NotificationType' })
  type!: NotificationType;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  requestId!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  budgetId!: string | null;

  @ApiProperty({ type: NotificationDataDto })
  data!: NotificationDataDto;

  @ApiProperty()
  isRead!: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class UnreadCountDto {
  @ApiProperty()
  count!: number;
}
