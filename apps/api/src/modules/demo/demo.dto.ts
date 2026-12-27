import { ApiProperty } from '@nestjs/swagger';
import { ROLES, type Role } from '@spendflow/shared';
import { IsUUID } from 'class-validator';
import { RefDto } from '../../common/dto.js';
import { RequestStatus } from '../../generated/prisma/enums.js';
import { DEMO_PEOPLE, SCENARIO_KEYS } from './acme.js';

export class SwitchDemoUserDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;
}

class DemoUserDto extends RefDto {
  @ApiProperty({ enum: DEMO_PEOPLE })
  key!: (typeof DEMO_PEOPLE)[number];

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
  role!: Role;
}

class DemoScenarioDto {
  @ApiProperty({ enum: SCENARIO_KEYS })
  key!: (typeof SCENARIO_KEYS)[number];

  @ApiProperty({ format: 'uuid' })
  requestId!: string;

  @ApiProperty({ enum: RequestStatus, enumName: 'RequestStatus' })
  status!: RequestStatus;

  @ApiProperty({ description: 'In the current round.' })
  approvedSteps!: number;
}

export class DemoDto {
  @ApiProperty()
  expiresAt!: Date;

  @ApiProperty({ type: [DemoUserDto], description: 'People the visitor can act as.' })
  users!: DemoUserDto[];

  @ApiProperty({ type: [DemoScenarioDto], description: 'How far each guided story has gone.' })
  scenarios!: DemoScenarioDto[];
}
