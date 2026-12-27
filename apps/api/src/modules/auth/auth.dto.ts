import { ApiProperty } from '@nestjs/swagger';
import { PERMISSIONS, type Permission, ROLES, type Role } from '@spendflow/shared';
import { IsEmail, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { LowerCase, RefDto } from '../../common/dto.js';
import { CredentialTokenPurpose } from '../../generated/prisma/enums.js';

const PASSWORD = { minLength: 12, maxLength: 128 };

export class LoginDto {
  @ApiProperty({ format: 'email' })
  @LowerCase()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(PASSWORD.maxLength)
  password!: string;
}

export class SwitchOrganizationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  organizationId!: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MaxLength(PASSWORD.maxLength)
  currentPassword!: string;

  @ApiProperty(PASSWORD)
  @IsString()
  @Length(PASSWORD.minLength, PASSWORD.maxLength)
  newPassword!: string;
}

export class VerifyTokenDto {
  @ApiProperty()
  @IsString()
  @MaxLength(100)
  token!: string;
}

export class AcceptTokenDto extends VerifyTokenDto {
  @ApiProperty({
    ...PASSWORD,
    description: 'The new password or, when `hasPassword` is true, the current one.',
  })
  @IsString()
  @Length(PASSWORD.minLength, PASSWORD.maxLength)
  password!: string;
}

export class CredentialTokenDto {
  @ApiProperty({ enum: CredentialTokenPurpose, enumName: 'CredentialTokenPurpose' })
  purpose!: CredentialTokenPurpose;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  organizationName!: string;

  @ApiProperty({ description: 'The person must enter the password they already use.' })
  hasPassword!: boolean;
}

class SessionUserDto extends RefDto {
  @ApiProperty()
  email!: string;
}

class SessionOrganizationDto extends RefDto {
  @ApiProperty({ example: 'EUR' })
  currency!: string;
}

class SessionTeamDto extends RefDto {
  @ApiProperty()
  isManager!: boolean;
}

export class SessionDto {
  @ApiProperty()
  user!: SessionUserDto;

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
  role!: Role;

  @ApiProperty({ enum: PERMISSIONS, enumName: 'Permission', isArray: true })
  permissions!: Permission[];

  @ApiProperty()
  organization!: SessionOrganizationDto;

  @ApiProperty({ type: [RefDto], description: 'Companies the person can switch to.' })
  organizations!: RefDto[];

  @ApiProperty({ type: [SessionTeamDto] })
  teams!: SessionTeamDto[];
}
