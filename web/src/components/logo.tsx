import { TileWord } from "./tile-word";
import type { Tone } from "@/lib/games";

const SCORE: Tone[] = ["rose", "mist", "peach", "mist", "peach"];
const BREW: Tone[] = ["blue"];

/** One line, for the top bar */
export function Logo() {
  const tile = "size-5.5 rounded-[5px] text-xs sm:size-6.5 sm:rounded-md sm:text-sm";
  return (
    <span role="img" aria-label="Scorebrew" className="flex gap-2">
      <TileWord word="SCORE" tones={SCORE} className="gap-0.5" tileClassName={tile} />
      <TileWord word="BREW" tones={BREW} className="gap-0.5" tileClassName={tile} />
    </span>
  );
}

/** Stacked and centred, so each BREW tile sits under a gap in SCORE */
export function LogoStacked() {
  const tile = "size-13.5 rounded-xl text-3xl lg:size-21 lg:rounded-[18px] lg:text-5xl";
  return (
    <h1 aria-label="Scorebrew" className="flex flex-col items-center gap-3">
      <TileWord word="SCORE" tones={SCORE} className="gap-2" tileClassName={tile} flipFrom={0} />
      <TileWord word="BREW" tones={BREW} className="gap-2" tileClassName={tile} flipFrom={5} />
    </h1>
  );
}
