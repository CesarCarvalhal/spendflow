import { ApiProperty } from '@nestjs/swagger';
import {
  CONDITION_OPERATORS,
  type ConditionOperator,
  FIELD_TYPES,
  type FieldType,
  type FieldValue,
  type FormField,
} from '@spendflow/shared';

const fieldValue = {
  oneOf: [
    { type: 'string' },
    { type: 'number' },
    { type: 'boolean' },
    { type: 'array', items: { type: 'string' } },
  ],
};
const limit = { required: false, oneOf: [{ type: 'number' }, { type: 'string' }] };

class FieldOptionDto {
  @ApiProperty()
  key!: string;

  @ApiProperty()
  label!: string;
}

class FieldValidationDto {
  @ApiProperty(limit)
  min?: number | string;

  @ApiProperty(limit)
  max?: number | string;
}

class FieldConditionDto {
  @ApiProperty({ description: 'Key of an earlier field.' })
  field!: string;

  @ApiProperty({ enum: CONDITION_OPERATORS, enumName: 'ConditionOperator' })
  operator!: ConditionOperator;

  @ApiProperty(fieldValue)
  value!: FieldValue;
}

export class FormFieldDto implements FormField {
  @ApiProperty({ example: 'f_8kd2' })
  key!: string;

  @ApiProperty({ enum: FIELD_TYPES, enumName: 'FieldType' })
  type!: FieldType;

  @ApiProperty()
  label!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty()
  required!: boolean;

  @ApiProperty({ ...fieldValue, nullable: true })
  defaultValue!: FieldValue | null;

  @ApiProperty({ type: [FieldOptionDto], nullable: true })
  options!: FieldOptionDto[] | null;

  @ApiProperty({ type: FieldValidationDto, nullable: true })
  validation!: FieldValidationDto | null;

  @ApiProperty({ type: FieldConditionDto, nullable: true })
  visibleWhen!: FieldConditionDto | null;
}
