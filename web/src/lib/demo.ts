// Made-up data for `pnpm demo`, so the screens can be worked on without AWS
const now = () => Math.floor(Date.now() / 1000);
const DAY = 24 * 60 * 60;

const scores = [
  { game: "wordle", puzzle: 2017, score: 3, solved: true, grid: "BYBBB/BGYBG/GGGGG", sentAt: now() - 60 },
  { game: "connections", puzzle: 1295, score: 1, solved: true, grid: "YYYY/GGBG/GGGG/BBBB/PPPP", sentAt: now() - 30 },
  { game: "wordle", puzzle: 2016, score: 4, solved: true, grid: "BBYBB/YBGBB/GGGBB/GGGGG", sentAt: now() - DAY },
  { game: "connections", puzzle: 1294, score: 0, solved: true, grid: "YYYY/GGGG/BBBB/PPPP", sentAt: now() - DAY },
  { game: "krillion", puzzle: 164, score: 390, grid: "🏮🌟🦑🐟🏮🐟⬛", sentAt: now() - DAY },
  { game: "wordle", puzzle: 2015, score: 7, solved: false, grid: "BBBBB/BYBBB/BGBBB/BGYBB/GGGBB/GGGBG", sentAt: now() - 2 * DAY },
  { game: "connections", puzzle: 1293, score: 4, solved: false, grid: "YGBP/YGBP/GGGG/YBPB/YBBP", sentAt: now() - 2 * DAY },
];

const tally = (total: number, played: number) => ({ total, played });
const board = {
  players: [
    { username: "ava", you: true, games: { wordle: tally(540, 7), connections: tally(480, 6), krillion: tally(388, 6) } },
    { username: "ben", you: false, games: { wordle: tally(495, 7), connections: tally(560, 7), krillion: tally(431, 7) } },
    { username: "chloe", you: false, games: { wordle: tally(405, 7), connections: tally(420, 6), krillion: tally(402, 6) } },
    { username: "dev", you: false, games: { wordle: tally(480, 6), connections: tally(340, 5), krillion: tally(251, 5) } },
  ],
  today: [
    { username: "ava", you: true, game: "wordle", puzzle: 2017, score: 3 },
    { username: "ben", you: false, game: "wordle", puzzle: 2017, score: 4, hardMode: true },
    { username: "chloe", you: false, game: "wordle", puzzle: 2017, score: 5 },
    { username: "dev", you: false, game: "wordle", puzzle: 2017, score: 2 },
    { username: "ava", you: true, game: "connections", puzzle: 1295, score: 1 },
    { username: "ben", you: false, game: "connections", puzzle: 1295, score: 0 },
    { username: "chloe", you: false, game: "connections", puzzle: 1295, score: 2 },
    { username: "ben", you: false, game: "krillion", puzzle: 165, score: 520 },
    { username: "chloe", you: false, game: "krillion", puzzle: 165, score: 335 },
    { username: "dev", you: false, game: "krillion", puzzle: 165, score: 190 },
  ],
};

const todayOnly = {
  today: board.today,
  players: [
    { username: "ava", you: true, games: { wordle: tally(75, 1), connections: tally(80, 1) } },
    { username: "ben", you: false, games: { wordle: tally(60, 1), connections: tally(100, 1), krillion: tally(74, 1) } },
    { username: "chloe", you: false, games: { wordle: tally(45, 1), connections: tally(60, 1), krillion: tally(48, 1) } },
    { username: "dev", you: false, games: { wordle: tally(90, 1), krillion: tally(27, 1) } },
  ],
};

let username = "ava";

export function demoRequest(method: string, path: string, body?: object): unknown {
  if (path === "/me") return { name: "Ava Example", username, createdAt: "2026-12-01T00:00:00Z", phoneLinked: true };
  if (path === "/scores") return { scores };
  if (path.startsWith("/board")) return path.endsWith("today") ? todayOnly : board;
  if (path === "/link-code") return { message: "LINK K7MQ2XRT" };
  if (method === "DELETE") return { deleted: true };
  if (method === "PUT") return { username: (username = (body as { username: string }).username) };
  throw new Error(`No demo data for ${method} ${path}`);
}
