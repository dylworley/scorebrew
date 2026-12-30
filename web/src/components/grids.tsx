import { describeGrid, krillionDepths, type GameId } from "@/lib/games";
import { cn } from "@/lib/utils";

const SQUARES: Record<"wordle" | "connections", Record<string, string>> = {
  wordle: { G: "bg-exact", Y: "bg-near" },
  connections: { Y: "bg-near", G: "bg-(--group-pink)", B: "bg-exact", P: "bg-(--group-violet)" },
};

/** The shared result, drawn as tiny tiles. Krillion shows how deep each answer went */
export function ResultGrid({ game, grid, size = "size-2.5" }: { game: GameId; grid: string; size?: string }) {
  if (game === "krillion") {
    return (
      <div role="img" aria-label={describeGrid(game, grid)} className="flex h-12 items-start gap-0.75 border-t-2 border-exact pt-0.75">
        {krillionDepths(grid).map((points, i) => (
          <span
            key={i}
            className={cn("w-2.25 rounded-b", points ? "bg-exact" : "bg-miss")}
            style={{ height: 4 + points * 0.38 }}
          />
        ))}
      </div>
    );
  }

  return (
    <div role="img" aria-label={describeGrid(game, grid)} className="flex flex-col gap-0.5">
      {grid.split("/").map((row, i) => (
        <div key={i} className="flex gap-0.5">
          {[...row].map((letter, j) => (
            <span
              key={j}
              // A missed letter is an outline, so it differs by shape and not only colour
              className={cn(size, "rounded-[3px]", SQUARES[game][letter] ?? "shadow-[inset_0_0_0_1.5px_var(--miss)]")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
