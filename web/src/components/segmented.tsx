"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

/** A row of options where exactly one is chosen */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      spacing={0}
      aria-label={label}
      value={value}
      // Pressing the chosen option again would otherwise clear it
      onValueChange={(next) => next && onChange(next as T)}
      className="overflow-hidden rounded-xl border-[1.5px] border-line"
    >
      {options.map(([option, text]) => (
        <ToggleGroupItem
          key={option}
          value={option}
          className="h-11 px-3 font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground sm:px-4"
        >
          {text}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
