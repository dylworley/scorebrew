import { Tile } from "./tile";
import { cn } from "@/lib/utils";

/** Six letter tiles with one real input laid over them, so pasting and autofill still work */
export function CodeInput({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (code: string) => void;
  label: string;
}) {
  return (
    <label className="group relative flex justify-center gap-2">
      <span className="sr-only">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        className="absolute inset-0 z-10 w-full cursor-text opacity-0"
      />
      {Array.from({ length: 6 }, (_, i) => (
        <Tile
          key={i}
          aria-hidden="true"
          tone={value[i] ? "lilac" : "empty"}
          className={cn(
            "h-14 w-11.5 rounded-xl text-2xl md:h-17 md:w-15 md:text-3xl",
            // Shows which box is next, since the real input can't be seen
            i === value.length && "group-focus-within:outline-3 group-focus-within:outline-ring",
          )}
        >
          {value[i]}
        </Tile>
      ))}
    </label>
  );
}
