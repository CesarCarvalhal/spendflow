import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length, Matches, MaxLength, ValidateIf } from 'class-validator';

export class RefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;
}

export const toRef = ({ id, name }: RefDto): RefDto => ({ id, name });

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** PostgreSQL rejects null characters, and the rest have no place in a single line. */
const NO_CONTROL_CHARACTERS = /^\P{Cc}*$/u;

/** The field may be missing. Unlike `IsOptional`, it does not let `null` through. */
export const CanBeMissing = () => ValidateIf((_, value) => value !== undefined);

/** A visible name: trimmed, not empty and short enough for the interface. */
export const IsName = () =>
  applyDecorators(Transform(trim), IsString(), Length(1, 80), Matches(NO_CONTROL_CHARACTERS));

export const IsSearch = () =>
  applyDecorators(Transform(trim), IsString(), MaxLength(120), Matches(NO_CONTROL_CHARACTERS));

export const LowerCase = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );

/** Query strings are text: "true" and "false" become booleans, the rest fails validation. */
export const ToBoolean = () =>
  Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  );
