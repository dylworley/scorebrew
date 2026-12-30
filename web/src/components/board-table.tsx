import { Tile } from "./tile";
import type { Row } from "@/lib/board";
import { GAMES } from "@/lib/games";
import { cn } from "@/lib/utils";

const WIDTHS = "[&_col.game]:w-13 md:[&_col.game]:w-24 [&_col.overall]:w-16 md:[&_col.overall]:w-30";

/** Everyone's points for each game. Blue and ¹ is the best in a game, peach and ² the runner-up */
export function BoardTable({ rows, caption, total }: { rows: Row[]; caption: string; total: string }) {
  return (
    <div>
      <table className={cn("w-full table-fixed border-separate border-spacing-y-2", WIDTHS)}>
        <caption className="sr-only">{caption}</caption>
        <colgroup>
          <col className="w-6 md:w-10" />
          <col />
          {GAMES.map((game) => (
            <col key={game.id} className="game" />
          ))}
          <col className="overall" />
        </colgroup>
        <thead>
          <tr className="align-bottom text-[11px] text-soft md:text-[13px]">
            <th scope="col">
              <span className="sr-only">Rank</span>
            </th>
            <th scope="col">
              <span className="sr-only">Player</span>
            </th>
            {GAMES.map((game) => (
              <th key={game.id} scope="col" className="font-semibold hyphens-manual">
                {game.id === "connections" ? "Connec\u00ADtions" : game.name}
              </th>
            ))}
            <th scope="col" className="font-semibold">
              {total}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.username} className={cn(row.you && "bg-you")}>
              <td className="rounded-l-lg text-center font-extrabold">{row.rank}</td>
              <th scope="row" className="truncate px-1 text-left font-semibold">
                {row.you ? "You" : row.username}
              </th>
              {GAMES.map((game) => {
                const { value, place } = row.cells[game.id];
                const tone = value === null ? "empty" : place === 1 ? "blue" : place === 2 ? "peach" : "flat";
                return (
                  <td key={game.id} className="px-0.75 pb-1 md:px-1.25">
                    <Tile tone={tone} className="h-11.5 rounded-[10px] text-base md:h-13.5 md:text-xl">
                      {value ?? "–"}
                      {place && <sup className="absolute top-2 right-1.5 text-[11px]">{place}</sup>}
                    </Tile>
                  </td>
                );
              })}
              <td className="rounded-r-lg px-0.75 pb-1 md:px-1.25">
                <Tile tone="lilac" className="h-11.5 rounded-[10px] text-base md:h-13.5 md:text-xl">
                  {row.overall}
                </Tile>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-soft">Blue and ¹ mark the best in a game, peach and ² the runner-up.</p>
    </div>
  );
}
