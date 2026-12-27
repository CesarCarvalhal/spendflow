import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ROLES, type Role } from '@spendflow/shared';
import { IsBoolean, IsOptional } from 'class-validator';
import { IsName, RefDto, ToBoolean } from '../../common/dto.js';
import { PageQuery } from '../../common/pagination.js';

export class TeamsQuery extends PageQuery {
  @ApiPropertyOptional({ description: 'Only has effect with `org.manage`.' })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  includeArchived?: boolean;
}

export class TeamNameDto {
  @ApiProperty()
  @IsName()
  name!: string;
}

export class SetTeamMemberDto {
  @ApiProperty()
  @IsBoolean()
  isManager!: boolean;
}

export class TeamMemberDto extends RefDto {
  @ApiProperty()
  email!: string;

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
  role!: Role;

  @ApiProperty()
  isManager!: boolean;
}

export class TeamDto extends RefDto {
  @ApiProperty()
  isArchived!: boolean;

  @ApiProperty({ type: [TeamMemberDto], description: 'Without disabled people.' })
  members!: TeamMemberDto[];
}
