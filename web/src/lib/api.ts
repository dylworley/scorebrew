import { z } from "zod";
import { accessToken } from "./auth";
import { config } from "./config";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const gameId = z.enum(["wordle", "connections", "krillion"]);
const tally = z.object({ total: z.number(), played: z.number() });

// The shape of every answer is checked, so a backend change fails loudly instead of drawing nonsense
const schemas = {
  me: z.object({
    name: z.string(),
    username: z.string().optional(),
    createdAt: z.string(),
    phoneLinked: z.boolean(),
  }),
  scores: z.object({
    scores: z.array(
      z.object({
        game: gameId,
        puzzle: z.number(),
        score: z.number(),
        solved: z.boolean().optional(),
        hardMode: z.boolean().optional(),
        grid: z.string().optional(),
        sentAt: z.number(),
      }),
    ),
  }),
  board: z.object({
    players: z.array(
      z.object({
        username: z.string(),
        you: z.boolean(),
        games: z.object({ wordle: tally.optional(), connections: tally.optional(), krillion: tally.optional() }),
      }),
    ),
    today: z.array(
      z.object({
        username: z.string(),
        you: z.boolean(),
        game: gameId,
        puzzle: z.number(),
        score: z.number(),
        solved: z.boolean().optional(),
        hardMode: z.boolean().optional(),
      }),
    ),
  }),
  linkCode: z.object({ message: z.string() }),
  username: z.object({ username: z.string() }),
  deleted: z.object({ deleted: z.literal(true) }),
};

export type Me = z.infer<typeof schemas.me>;
export type Score = z.infer<typeof schemas.scores>["scores"][number];
export type Board = z.infer<typeof schemas.board>;
export type Period = "today" | "week" | "month" | "all";

async function request<T>(schema: z.ZodType<T>, method: string, path: string, body?: object): Promise<T> {
  if (config.demo) {
    const { demoRequest } = await import("./demo");
    return schema.parse(demoRequest(method, path, body));
  }

  const response = await fetch(`${config.apiUrl}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await accessToken()}`,
      ...(body && { "content-type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, json.message ?? "Something went wrong. Try again.");
  return schema.parse(json);
}

export const api = {
  me: () => request(schemas.me, "GET", "/me"),
  scores: () => request(schemas.scores, "GET", "/scores"),
  board: (period: Period) => request(schemas.board, "GET", `/board?period=${period}`),
  linkCode: () => request(schemas.linkCode, "POST", "/link-code"),
  setUsername: (username: string) => request(schemas.username, "PUT", "/username", { username }),
  deleteAccount: (code: string) => request(schemas.deleted, "DELETE", "/account", { code }),
};
