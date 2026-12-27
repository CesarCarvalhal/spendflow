import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  GRANTABLE_PERMISSIONS,
  type GrantablePermission,
  ROLES,
  type Role,
} from '@spendflow/shared';
import { ArrayUnique, IsArray, IsEmail, IsIn, IsOptional, MaxLength } from 'class-validator';
import { CanBeMissing, IsName, IsSearch, LowerCase, RefDto } from '../../common/dto.js';
import { PageQuery } from '../../common/pagination.js';
import { MembershipStatus } from '../../generated/prisma/enums.js';

export class UsersQuery extends PageQuery {
  @ApiPropertyOptional({ description: 'Part of the name or the email.' })
  @IsOptional()
  @IsSearch()
  search?: string;

  @ApiPropertyOptional({ enum: ROLES, enumName: 'Role' })
  @IsOptional()
  @IsIn(ROLES)
  role?: Role;

  @ApiPropertyOptional({ enum: MembershipStatus, enumName: 'MembershipStatus' })
  @IsOptional()
  @IsIn(Object.values(MembershipStatus))
  status?: MembershipStatus;
}

export class InviteUserDto {
  @ApiProperty()
  @IsName()
  name!: string;

  @ApiProperty({ format: 'email' })
  @LowerCase()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
  @IsIn(ROLES)
  role!: Role;
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @CanBeMissing()
  @IsName()
  name?: string;

  @ApiPropertyOptional({ enum: ROLES, enumName: 'Role' })
  @CanBeMissing()
  @IsIn(ROLES)
  role?: Role;
}

export class SetPermissionsDto {
  @ApiProperty({
    enum: GRANTABLE_PERMISSIONS,
    enumName: 'GrantablePermission',
    isArray: true,
    description: 'Replaces the permissions granted so far.',
  })
  @IsArray()
  @ArrayUnique()
  @IsIn(GRANTABLE_PERMISSIONS, { each: true })
  permissions!: GrantablePermission[];
}

export class UserDto extends RefDto {
  @ApiProperty()
  email!: string;

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
  role!: Role;

  @ApiProperty({ enum: MembershipStatus, enumName: 'MembershipStatus' })
  status!: MembershipStatus;

  @ApiProperty({
    enum: GRANTABLE_PERMISSIONS,
    enumName: 'GrantablePermission',
    isArray: true,
    description: 'Granted to the person on top of their role.',
  })
  grantedPermissions!: GrantablePermission[];

  @ApiProperty({ type: [RefDto] })
  teams!: RefDto[];
}

export class CredentialLinkDto {
  @ApiProperty({ description: 'Shown only once. Send it to the person yourself.' })
  link!: string;
}

export class InvitedUserDto extends CredentialLinkDto {
  @ApiProperty()
  user!: UserDto;
}
