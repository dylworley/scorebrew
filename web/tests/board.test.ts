import { describe, expect, it } from "vitest";
import { ladder, rankPlayers, type Player, type TodayEntry } from "../src/lib/board";

const player = (username: string, wordle?: number, connections?: number, played = 1): Player => ({
  username,
  you: false,
  games: {
    ...(wordle !== undefined && { wordle: { total: wordle, played } }),
    ...(connections !== undefined && { connections: { total: connections, played } }),
  },
});

describe("rankPlayers", () => {
  it("ranks by the sum of the games, with equal scores sharing a rank", () => {
    const rows = rankPlayers([player("c", 10), player("b", 100, 50), player("a", 90, 60)], "total");

    expect(rows.map((r) => [r.username, r.rank, r.overall])).toEqual([["a", 1, 150], ["b", 1, 150], ["c", 3, 10]]);
  });

  it("marks the best and second best in each game, and leaves unplayed games empty", () => {
    const rows = rankPlayers([player("a", 100), player("b", 100), player("c", 75), player("d", 60)], "total");

    expect(rows.map((r) => r.cells.wordle.place)).toEqual([1, 1, 2, null]);
    expect(rows[0].cells.krillion).toEqual({ value: null, place: null });
  });

  it("averages over the days each game was played", () => {
    expect(rankPlayers([player("a", 270, undefined, 3)], "average")[0].overall).toBe(90);
  });
});

describe("ladder", () => {
  const entry = (username: string, game: "wordle" | "krillion", puzzle: number, score: number): TodayEntry =>
    ({ username, you: false, game, puzzle, score });

  it("shows only the newest puzzle, best score first", () => {
    const entries = [entry("old", "wordle", 9, 1), entry("b", "wordle", 10, 5), entry("a", "wordle", 10, 2)];

    expect(ladder(entries, "wordle")).toMatchObject({ puzzle: 10, rows: [{ username: "a", rank: 1 }, { username: "b", rank: 2 }] });
  });

  it("puts the higher Krillion score first", () => {
    const rows = ladder([entry("low", "krillion", 1, 100), entry("high", "krillion", 1, 500)], "krillion").rows;

    expect(rows[0].username).toBe("high");
  });

  it("is empty when nobody has played", () => {
    expect(ladder([], "wordle")).toEqual({ puzzle: null, rows: [] });
  });
});
