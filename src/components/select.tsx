"use client";

import { NativeSelect } from "@chakra-ui/react";

export type SelectItem = { value: string; label: string };
export type SelectGroup = { label: string; items: SelectItem[] };

/** The browser's own select: on a phone, its own full-size picker. */
export function Select({
  value,
  onChange,
  placeholder,
  items = [],
  groups = [],
}: {
  value: string;
  onChange: (value: string) => void;
  /** Shown while nothing is chosen; can't be chosen itself. */
  placeholder?: string;
  items?: SelectItem[];
  /** After the items, under their headings. */
  groups?: SelectGroup[];
}) {
  const options = (list: SelectItem[]) =>
    list.map((item) => (
      <option key={item.value} value={item.value}>
        {item.label}
      </option>
    ));
  return (
    <NativeSelect.Root size="lg">
      <NativeSelect.Field value={value} onChange={(event) => onChange(event.target.value)}>
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options(items)}
        {groups.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {options(group.items)}
          </optgroup>
        ))}
      </NativeSelect.Field>
      <NativeSelect.Indicator />
    </NativeSelect.Root>
  );
}
