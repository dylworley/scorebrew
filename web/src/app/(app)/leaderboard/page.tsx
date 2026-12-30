"use client";

import { useState } from "react";
import { BoardTable } from "@/components/board-table";
import { LoadState } from "@/components/load-state";
import { Segmented } from "@/components/segmented";
import { Tile } from "@/components/tile";
import type { Period } from "@/lib/api";
import { ladder, rankPlayers, type Mode, type TodayEntry } from "@/lib/board";
import { describeResult, GAMES, type GameId } from "@/lib/games";
import { useBoard } from "@/lib/queries";

const PERIODS = [["today", "Today"], ["week", "Week"], ["month", "Month"], ["all", "All time"]] as const;
const MODES = [["total", "Total"], ["average", "Average"]] as const;

const note = (entry: TodayEntry) => {
  if (entry.game === "wordle") return entry.hardMode ? "Hard mode" : "";
  if (entry.game === "connections") return entry.score === 0 ? "Perfect" : "";
  return `${(entry.score * 10).toLocaleString("en-GB")} m`;
};

/** Who did best on each of today's puzzles */
function TodaysPuzzles({ entries }: { entries: TodayEntry[] }) {
  const [game, setGame] = useState<GameId>("wordle");
  const { puzzle, rows } = ladder(entries, game);
  const name = GAMES.find((g) => g.id === game)!.name;

  return (
    <>
      <Segmented label="Game" value={game} onChange={setGame} options={GAMES.map((g) => [g.id, g.name] as const)} />
      <p className="text-sm text-soft">{puzzle ? `${name} #${puzzle.toLocaleString("en-GB")}` : `No ${name} results yet today.`}</p>
      <ol>
        {rows.map((row) => {
          const result = describeResult(game, row);
          return (
            <li key={row.username} className="flex min-h-13.5 items-center gap-3 border-b border-line">
              <span className="w-5 text-center font-extrabold">{row.rank}</span>
              <span className="truncate font-semibold">{row.you ? "You" : row.username}</span>
              <span className="ml-auto text-sm whitespace-nowrap text-soft">{note(row)}</span>
              <Tile tone={result.tone} className="h-10 w-13 shrink-0 rounded-[10px] text-[17px]">
                {result.value}
              </Tile>
            </li>
          );
        })}
      </ol>
    </>
  );
}

export default function Leaderboard() {
  const [period, setPeriod] = useState<Period>("week");
  const [mode, setMode] = useState<Mode>("total");
  const board = useBoard(period);

  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-10">
      <section className="flex min-w-0 flex-col gap-3.5 lg:flex-[3]">
        <h1 className="text-[26px] leading-tight font-extrabold md:text-4xl">Leaderboard</h1>
        <div className="flex flex-wrap gap-2.5">
          <Segmented label="Period" value={period} options={PERIODS} onChange={setPeriod} />
          <Segmented label="Rank by" value={mode} options={MODES} onChange={setMode} />
        </div>
        {!board.data ? (
          <LoadState error={board.error} retry={board.refetch} />
        ) : board.data.players.length === 0 ? (
          <p className="text-soft">No scores for this period yet.</p>
        ) : (
          <BoardTable rows={rankPlayers(board.data.players, mode)} caption="Points by game" total="Overall" />
        )}
        <details className="border-t border-line pt-3">
          <summary className="cursor-pointer font-semibold">How points work</summary>
          <p className="mt-2 max-w-[65ch] text-soft">
            Each game is worth up to 100 points a day, so a perfect day is 300. Only your first result for each game each
            day counts. Average divides by the days you played each game, so missing a day doesn&apos;t hurt.
          </p>
        </details>
      </section>

      <section className="flex min-w-0 flex-col items-start gap-3.5 lg:flex-[2] [&>ol]:w-full">
        <h2 className="text-[22px] leading-11 font-extrabold">Today&apos;s puzzles</h2>
        {board.data && <TodaysPuzzles entries={board.data.today} />}
      </section>
    </div>
  );
}
