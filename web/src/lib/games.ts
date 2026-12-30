export const GAMES = [
  { id: "wordle", name: "Wordle", url: "https://www.nytimes.com/games/wordle/index.html" },
  { id: "connections", name: "Connections", url: "https://www.nytimes.com/games/connections" },
  { id: "krillion", name: "Krillion", url: "https://krillion.io/" },
] as const;

export type GameId = (typeof GAMES)[number]["id"];

export type Result = {
  score: number;
  solved?: boolean;
  hardMode?: boolean;
  grid?: string;
};

export type Tone = "blue" | "peach" | "lilac" | "rose" | "mist" | "flat" | "empty";

/** The big number on a result, its unit and its tile colour */
export function describeResult(game: GameId, { score }: Result): { value: string; unit: string; tone: Tone } {
  if (game === "wordle") {
    if (score > 6) return { value: "X", unit: "not solved", tone: "mist" };
    return { value: String(score), unit: score === 1 ? "guess" : "guesses", tone: score <= 3 ? "blue" : "peach" };
  }
  if (game === "connections") {
    const tone = score === 0 ? "blue" : score <= 2 ? "peach" : "mist";
    return { value: String(score), unit: score === 1 ? "mistake" : "mistakes", tone };
  }
  return { value: String(score), unit: "points", tone: score >= 400 ? "blue" : score >= 200 ? "peach" : "mist" };
}

// What each Krillion emoji is worth
const KRILLION_POINTS: Record<string, number> = { "🫧": 10, "🐟": 30, "🦑": 60, "🏮": 85, "🌟": 100, "⬛": 0 };

export const krillionDepths = (grid: string) =>
  Array.from(grid.replace(/\uFE0F/g, ""), (emoji) => KRILLION_POINTS[emoji] ?? 0);

/** What a screen reader says instead of seeing the coloured squares */
export function describeGrid(game: GameId, grid: string): string {
  if (game === "krillion") return `Points for each answer: ${krillionDepths(grid).join(", ")}`;

  return grid
    .split("/")
    .map((row, i) => {
      if (game === "wordle") {
        const count = (letter: string) => [...row].filter((c) => c === letter).length;
        return `Guess ${i + 1}: ${count("G")} correct, ${count("Y")} in the wrong place`;
      }
      return `Row ${i + 1}: ${new Set(row).size === 1 ? "a group" : "a mistake"}`;
    })
    .join(". ");
}
