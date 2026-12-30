import { describe, expect, it } from "vitest";
import { dayOf, longDay } from "../src/lib/dates";
import { describeGrid, describeResult, krillionDepths } from "../src/lib/games";
import { normaliseIdentifier } from "../src/lib/identifier";

describe("results", () => {
  it("words each game's score", () => {
    expect(describeResult("wordle", { score: 7 })).toEqual({ value: "X", unit: "not solved", tone: "mist" });
    expect(describeResult("wordle", { score: 3 }).tone).toBe("blue");
    expect(describeResult("connections", { score: 1 })).toEqual({ value: "1", unit: "mistake", tone: "peach" });
    expect(describeResult("krillion", { score: 520 }).tone).toBe("blue");
  });

  it("reads Krillion emoji as points", () => {
    expect(krillionDepths("🫧🐟🦑🏮🌟⬛⬛️")).toEqual([10, 30, 60, 85, 100, 0, 0]);
  });

  it("describes a grid in words for screen readers", () => {
    expect(describeGrid("wordle", "BYBBB/GGGGG")).toBe("Guess 1: 0 correct, 1 in the wrong place. Guess 2: 5 correct, 0 in the wrong place");
    expect(describeGrid("connections", "YYYY/YGBP")).toBe("Row 1: a group. Row 2: a mistake");
  });
});

describe("days", () => {
  it("uses UK time, including summer time", () => {
    expect(dayOf(Date.parse("2026-07-01T23:30:00Z") / 1000)).toBe("2026-07-02");
    expect(dayOf(Date.parse("2026-12-01T23:30:00Z") / 1000)).toBe("2026-12-01");
  });

  it("writes a day out in full", () => {
    expect(longDay("2026-12-27")).toBe("Sunday 27 December");
  });
});

describe("normaliseIdentifier", () => {
  it("tidies phone numbers and leaves names and emails alone", () => {
    expect(normaliseIdentifier(" +44 (0)7700 900123 ")).toBe("+447700900123");
    expect(normaliseIdentifier(" test_player ")).toBe("test_player");
    expect(normaliseIdentifier("a b@example.com")).toBe("a b@example.com");
  });
});
