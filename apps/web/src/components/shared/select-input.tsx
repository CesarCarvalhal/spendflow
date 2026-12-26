import type { Ref } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { describeField } from './form-field';

/** The list does not admit an empty value. No id nor key looks like this. */
const EMPTY = '-';

export interface SelectOption {
  id: string;
  name: string;
}

/** A closed list. With `emptyLabel`, choosing nothing is one more option and gives `''`. */
export function SelectInput({
  id,
  ref,
  value,
  options,
  onChange,
  onBlur,
  error,
  emptyLabel,
  placeholder = 'Elige una opción',
  label,
  disabled,
}: {
  id: string;
  ref?: Ref<HTMLButtonElement>;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  emptyLabel?: string;
  placeholder?: string;
  /** Only when there is no visible label. */
  label?: string;
  disabled?: boolean;
}) {
  // Something that is no longer in the list shows the placeholder instead of nothing.
  const listed = options.some((option) => option.id === value) ? value : '';
  return (
    <Select
      value={!value && emptyLabel ? EMPTY : listed}
      onValueChange={(next) => onChange(next === EMPTY ? '' : next)}
      // Opening the list moves the focus away: validate when it closes instead.
      onOpenChange={(open) => !open && onBlur?.()}
      disabled={disabled}
    >
      <SelectTrigger
        ref={ref}
        {...describeField(id, error)}
        aria-label={label}
        className="w-full min-w-0"
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        {emptyLabel && <SelectItem value={EMPTY}>{emptyLabel}</SelectItem>}
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id}>
            {option.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
