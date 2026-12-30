import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchGetCommand, DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

// Everyone's day starts and ends on the same clock, so the board looks the same to all players
const TIME_ZONE = 'Europe/London';

type GameId = 'wordle' | 'connections' | 'krillion';

// Each game is worth up to 100 points a day
const POINTS: Record<GameId, (score: number) => number> = {
    wordle: (guesses) => [100, 90, 75, 60, 45, 30, 10][guesses - 1] ?? 0, // 7 means not solved
    connections: (mistakes) => [100, 80, 60, 40, 10][mistakes] ?? 0,
    krillion: (score) => Math.round(score / 7),
};

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }); // en-CA writes YYYY-MM-DD
const dayOf = (unixSeconds: number) => dayFormat.format(new Date(unixSeconds * 1000));

// The first day each period counts from. Weeks start on Monday
const PERIODS: Record<string, (today: string) => string> = {
    today: (today) => today,
    week: (today) => {
        const date = new Date(`${today}T00:00:00Z`);
        date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
        return date.toISOString().slice(0, 10);
    },
    month: (today) => `${today.slice(0, 7)}-01`,
    all: () => '',
};

type ScoreRow = {
    player: string;
    game: GameId;
    puzzle: number;
    score: number;
    solved?: boolean;
    hardMode?: boolean;
    sentAt: number;
};

const reply = (statusCode: number, body: object) => ({
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
});

// Reads the whole table. Fine while it is small; a date index is the next step if it grows
async function allScores() {
    const rows: ScoreRow[] = [];
    let start: Record<string, unknown> | undefined;
    do {
        const page = await db.send(new ScanCommand({ TableName: process.env.SCORES_TABLE, ExclusiveStartKey: start }));
        rows.push(...((page.Items ?? []) as ScoreRow[]));
        start = page.LastEvaluatedKey;
    } while (start);
    return rows;
}

async function usernames(ids: string[]) {
    const table = process.env.USERS_TABLE!;
    const names = new Map<string, string>();
    // DynamoDB takes at most 100 keys at a time, and may hand some back to retry
    for (let i = 0; i < ids.length; i += 100) {
        let keys: Record<string, unknown>[] | undefined = ids.slice(i, i + 100).map((userId) => ({ userId }));
        while (keys?.length) {
            const page: { Responses?: Record<string, Record<string, any>[]>; UnprocessedKeys?: Record<string, any> } =
                await db.send(new BatchGetCommand({ RequestItems: { [table]: { Keys: keys } } }));
            for (const user of page.Responses?.[table] ?? []) names.set(user.userId, user.displayName ?? 'anonymous');
            keys = page.UnprocessedKeys?.[table]?.Keys;
        }
    }
    return names;
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
    const period = event.queryStringParameters?.period ?? 'week';
    if (!Object.hasOwn(PERIODS, period)) return reply(400, { message: 'Unknown period' });

    const me = String(event.requestContext.authorizer.jwt.claims.sub);
    const today = dayOf(Date.now() / 1000);
    const from = PERIODS[period](today);

    // Only the first score a player sends for each game on each day counts,
    // so sending a pile of old puzzles doesn't earn extra points
    const firstOfDay = new Map<string, ScoreRow>();
    for (const row of (await allScores()).sort((a, b) => a.sentAt - b.sentAt)) {
        if (!Object.hasOwn(POINTS, row.game)) continue;
        const key = `${row.player}#${row.game}#${dayOf(row.sentAt)}`;
        if (!firstOfDay.has(key)) firstOfDay.set(key, row);
    }
    const counted = [...firstOfDay.values()];
    const inPeriod = counted.filter((row) => dayOf(row.sentAt) >= from);
    const sentToday = counted.filter((row) => dayOf(row.sentAt) === today);

    // Old test scores have no account, so they're left out
    const names = await usernames([...new Set([...inPeriod, ...sentToday].map((row) => row.player))]);
    const known = (row: ScoreRow) => names.has(row.player);

    const players = new Map<string, {
        username: string;
        you: boolean;
        games: Partial<Record<GameId, { total: number; played: number }>>;
    }>();
    for (const row of inPeriod.filter(known)) {
        const player = players.get(row.player)
            ?? { username: names.get(row.player)!, you: row.player === me, games: {} };
        const tally = player.games[row.game] ??= { total: 0, played: 0 };
        tally.total += POINTS[row.game](row.score);
        tally.played += 1;
        players.set(row.player, player);
    }

    return reply(200, {
        players: [...players.values()],
        today: sentToday.filter(known).map(({ player, game, puzzle, score, solved, hardMode }) =>
            ({ username: names.get(player)!, you: player === me, game, puzzle, score, solved, hardMode })),
    });
};
