import { GAMES, type GameId } from "./games";

export type Player = {
  username: string;
  you: boolean;
  games: Partial<Record<GameId, { total: number; played: number }>>;
};

export type Mode = "total" | "average";

export type Cell = { value: number | null; place: 1 | 2 | null };

export type Row = {
  username: string;
  you: boolean;
  rank: number;
  overall: number;
  cells: Record<GameId, Cell>;
};

/** Turns each player's totals into a ranked table, marking the best and second best in every game */
export function rankPlayers(players: Player[], mode: Mode): Row[] {
  const valueOf = (player: Player, game: GameId) => {
    const tally = player.games[game];
    if (!tally) return null;
    // Average divides by the days you played that game, so missing a day doesn't hurt
    return mode === "average" ? Math.round(tally.total / tally.played) : tally.total;
  };

  const scored = players.map((player) => {
    const values = GAMES.map(({ id }) => [id, valueOf(player, id)] as const);
    return { player, values, overall: values.reduce((sum, [, value]) => sum + (value ?? 0), 0) };
  });
  scored.sort((a, b) => b.overall - a.overall || a.player.username.localeCompare(b.player.username));

  // The two highest different numbers in each game's column
  const best = Object.fromEntries(
    GAMES.map(({ id }, i) => {
      const column = scored.map((row) => row.values[i][1]).filter((v) => v !== null);
      return [id, [...new Set(column)].sort((a, b) => b - a).slice(0, 2)];
    }),
  ) as Record<GameId, number[]>;

  let rank = 0;
  return scored.map(({ player, values, overall }, i) => {
    // Equal scores share a rank
    if (i === 0 || overall !== scored[i - 1].overall) rank = i + 1;
    const cells = Object.fromEntries(
      values.map(([id, value]) => {
        const place = value === null ? null : value === best[id][0] ? 1 : value === best[id][1] ? 2 : null;
        return [id, { value, place }];
      }),
    ) as Record<GameId, Cell>;
    return { username: player.username, you: player.you, rank, overall, cells };
  });
}

export type TodayEntry = {
  username: string;
  you: boolean;
  game: GameId;
  puzzle: number;
  score: number;
  solved?: boolean;
  hardMode?: boolean;
};

/** Today's standings for one game: only the newest puzzle, best first */
export function ladder(entries: TodayEntry[], game: GameId) {
  const ofGame = entries.filter((entry) => entry.game === game);
  if (ofGame.length === 0) return { puzzle: null, rows: [] };

  const puzzle = Math.max(...ofGame.map((entry) => entry.puzzle));
  const higherIsBetter = game === "krillion";
  const sorted = ofGame
    .filter((entry) => entry.puzzle === puzzle)
    .sort((a, b) => (higherIsBetter ? b.score - a.score : a.score - b.score));

  let rank = 0;
  const rows = sorted.map((entry, i) => {
    if (i === 0 || entry.score !== sorted[i - 1].score) rank = i + 1;
    return { ...entry, rank };
  });
  return { puzzle, rows };
}
