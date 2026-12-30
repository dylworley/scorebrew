"use client";

import { useState } from "react";
import { Action } from "@/components/action";
import { ResultGrid } from "@/components/grids";
import { LoadState } from "@/components/load-state";
import type { Score } from "@/lib/api";
import { dayOf, longDay } from "@/lib/dates";
import { describeResult, GAMES } from "@/lib/games";
import { useScores } from "@/lib/queries";

const PAGE = 14; // days shown at a time

export default function MyScores() {
  const scores = useScores();
  const [shown, setShown] = useState(PAGE);

  if (!scores.data) return <LoadState error={scores.error} retry={scores.refetch} />;

  const days = new Map<string, Score[]>();
  for (const score of [...scores.data.scores].sort((a, b) => b.sentAt - a.sentAt)) {
    const day = dayOf(score.sentAt);
    days.set(day, [...(days.get(day) ?? []), score]);
  }

  return (
    <>
      <h1 className="text-[26px] leading-tight font-extrabold md:text-4xl">My scores</h1>
      {days.size === 0 && <p className="text-soft">No scores yet. Share a result to Scorebrew on WhatsApp.</p>}
      <div>
        {[...days].slice(0, shown).map(([day, results]) => (
          <section
            key={day}
            className="grid grid-cols-3 items-start gap-2 border-b border-line py-3.5 md:grid-cols-[200px_repeat(3,minmax(0,1fr))] md:gap-5 md:py-5.5"
          >
            <h2 className="col-span-full text-sm font-semibold md:col-span-1 md:text-base">{longDay(day)}</h2>
            {GAMES.map((game) => {
              const ofGame = results.filter((score) => score.game === game.id).reverse();
              return (
                <div key={game.id} className="flex min-w-0 flex-col items-start gap-2">
                  <h3 className="text-xs text-soft">{game.name}</h3>
                  {ofGame.length === 0 && <p className="text-[13px] text-soft">– not played</p>}
                  {ofGame.map((score) => {
                    const result = describeResult(game.id, score);
                    return (
                      <div key={score.puzzle} className="flex flex-col items-start gap-2">
                        <p className="flex flex-wrap items-baseline gap-1.5">
                          <span className="text-2xl font-extrabold">{result.value}</span>
                          <span className="text-[13px] text-soft">{result.unit}</span>
                        </p>
                        {score.grid && <ResultGrid game={game.id} grid={score.grid} size="size-2.5 md:size-3" />}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>
        ))}
      </div>
      {days.size > shown && (
        <Action variant="outline" className="self-center" onClick={() => setShown(shown + PAGE)}>
          Show older scores
        </Action>
      )}
    </>
  );
}
