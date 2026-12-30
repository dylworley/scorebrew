"use client";

import Link from "next/link";
import { Action } from "@/components/action";
import { BoardTable } from "@/components/board-table";
import { ResultGrid } from "@/components/grids";
import { LoadState } from "@/components/load-state";
import { Tile } from "@/components/tile";
import type { Score } from "@/lib/api";
import { rankPlayers } from "@/lib/board";
import { dayOf, longDay, today } from "@/lib/dates";
import { describeResult, GAMES, type GameId } from "@/lib/games";
import { useBoard, useMe, useScores } from "@/lib/queries";

/** One of your three results for today, or the gap where it will go */
function TodayResult({ game, name, url, score, prompt }: { game: GameId; name: string; url: string; score?: Score; prompt: boolean }) {
  const result = score ? describeResult(game, score) : { value: "–", unit: "play now", tone: "empty" as const };
  const tile = (
    <Tile tone={result.tone} className="size-27 content-center gap-0.5 rounded-[18px] md:size-37.5">
      <span className="text-5xl leading-none md:text-[68px]">{result.value}</span>
      <span className="text-[13px] font-semibold">{result.unit}</span>
    </Tile>
  );
  // The games open in a new tab, so Scorebrew is still here to come back to
  const toGame = { href: url, target: "_blank", rel: "noreferrer" };
  return (
    <div className="flex min-w-0 flex-col items-center gap-3.5 text-center">
      {score ? (
        tile
      ) : (
        <a {...toGame} aria-label={`Play ${name}`} className="rounded-[18px]">
          {tile}
        </a>
      )}
      <h2 className="text-base font-extrabold">
        <a {...toGame} className="inline-block py-1 underline underline-offset-4">
          {name}
        </a>
      </h2>
      {score?.grid && <ResultGrid game={game} grid={score.grid} size="size-3 md:size-4" />}
      {!score && prompt && (
        <p className="max-w-45 text-sm leading-snug text-soft">Share your result to Scorebrew on WhatsApp.</p>
      )}
    </div>
  );
}

export default function Today() {
  const me = useMe();
  const scores = useScores();
  const board = useBoard("today");

  if (!scores.data) return <LoadState error={scores.error} retry={scores.refetch} />;

  // The first result sent for each game today is the one that counts
  const mine = new Map<GameId, Score>();
  for (const score of [...scores.data.scores].sort((a, b) => a.sentAt - b.sentAt)) {
    if (dayOf(score.sentAt) === today() && !mine.has(score.game)) mine.set(score.game, score);
  }
  const isNew = me.data?.phoneLinked === false && scores.data.scores.length === 0;

  return (
    <>
      <h1 className="text-[26px] leading-tight font-extrabold md:text-4xl">{longDay(today())}</h1>

      <section aria-label="Your games" className="grid grid-cols-3 gap-2.5 md:gap-6">
        {GAMES.map((game) => (
          <TodayResult key={game.id} game={game.id} name={game.name} url={game.url} score={mine.get(game.id)} prompt={!isNew} />
        ))}
      </section>

      {isNew ? (
        <section className="flex flex-col items-center gap-3.5 border-t-[1.5px] border-line pt-7 text-center">
          <h2 className="text-[22px] font-extrabold">Link your phone to start</h2>
          <p className="max-w-[32ch] text-soft">Then share a result to Scorebrew on WhatsApp and it shows up here.</p>
          <Action asChild>
            <Link href="/link/">Link phone</Link>
          </Action>
        </section>
      ) : (
        <section className="flex flex-col gap-3.5">
          <h2 className="text-[22px] font-extrabold">Today&apos;s board</h2>
          {!board.data ? (
            <LoadState error={board.error} retry={board.refetch} />
          ) : board.data.players.length === 0 ? (
            <p className="text-soft">Nobody has sent a score yet today.</p>
          ) : (
            <BoardTable rows={rankPlayers(board.data.players, "total")} caption="Today's points" total="Points" />
          )}
        </section>
      )}
    </>
  );
}
