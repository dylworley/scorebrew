import { Tile } from "./tile";
import type { Tone } from "@/lib/games";
import { cn } from "@/lib/utils";

/** A word spelled in letter tiles. The words themselves are read out by the parent's label */
export function TileWord({
  word,
  tones,
  className,
  tileClassName,
  flipFrom,
}: {
  word: string;
  tones: Tone[];
  className?: string;
  tileClassName: string;
  /** Set this to flip the letters in one by one, starting at that position */
  flipFrom?: number;
}) {
  return (
    <span aria-hidden="true" className={cn("flex", className)}>
      {[...word].map((letter, i) => (
        <Tile
          key={i}
          tone={tones[i % tones.length]}
          className={cn(tileClassName, flipFrom !== undefined && "animate-flip")}
          style={flipFrom === undefined ? undefined : { animationDelay: `${(flipFrom + i) * 70}ms` }}
        >
          {letter}
        </Tile>
      ))}
    </span>
  );
}
