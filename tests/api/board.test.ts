import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../../lambda/api/board';

const { send } = vi.hoisted(() => {
    process.env.USERS_TABLE = 'users';
    return { send: vi.fn() };
});

vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send }) },
    ScanCommand: class { constructor(public input: any) {} },
    BatchGetCommand: class { constructor(public input: any) {} },
}));

const at = (iso: string) => Date.parse(iso) / 1000;
const row = (player: string, game: string, score: number, iso: string, puzzle = 1) =>
    ({ player, game, score, puzzle, sentAt: at(iso) });

const run = async (period?: string, sub = 'user-1') => {
    const event = {
        queryStringParameters: period ? { period } : undefined,
        requestContext: { authorizer: { jwt: { claims: { sub } } } },
    };
    const res = await handler(event as any, {} as any, () => {}) as { statusCode: number; body: string };
    return { status: res.statusCode, body: JSON.parse(res.body) };
};

// the first call reads the scores, the second reads the users
const found = (scores: object[], users: object[] = [{ userId: 'user-1', displayName: 'test_player' }]) =>
    send.mockResolvedValueOnce({ Items: scores }).mockResolvedValueOnce({ Responses: { users } });

beforeEach(() => {
    send.mockReset().mockResolvedValue({ Items: [] });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-30T12:00:00Z')); // a Wednesday
});

afterEach(() => {
    vi.useRealTimers();
});

describe('GET /board', () => {
    it.each([
        ['wordle', 1, 100], ['wordle', 7, 10],
        ['connections', 0, 100], ['connections', 4, 10],
        ['krillion', 520, 74],
    ])('gives %s score %i its points', async (game, score, total) => {
        found([row('user-1', game, score, '2026-12-30T09:00:00Z')]);

        expect((await run('today')).body.players[0].games).toEqual({ [game]: { total, played: 1 } });
    });

    it.each([['today', 1], ['week', 2], ['month', 3], ['all', 4]])('counts the right days for %s', async (period, played) => {
        found([
            row('user-1', 'wordle', 3, '2026-12-30T09:00:00Z'),
            row('user-1', 'wordle', 3, '2026-12-28T09:00:00Z'), // Monday
            row('user-1', 'wordle', 3, '2026-12-27T09:00:00Z'), // Sunday, the week before
            row('user-1', 'wordle', 3, '2026-11-30T09:00:00Z'),
        ]);

        expect((await run(period)).body.players[0].games.wordle.played).toBe(played);
    });

    it('counts only the first score per game each day', async () => {
        found([
            row('user-1', 'wordle', 1, '2026-12-30T10:00:00Z', 2),
            row('user-1', 'wordle', 6, '2026-12-30T09:00:00Z', 1),
        ]);
        const { body } = await run('today');

        expect(body.players[0].games.wordle).toEqual({ total: 30, played: 1 });
        expect(body.today).toHaveLength(1);
    });

    it('uses UK days, so a summer score just after midnight counts for that day', async () => {
        vi.setSystemTime(new Date('2026-07-02T12:00:00Z'));
        found([row('user-1', 'wordle', 1, '2026-07-01T23:30:00Z')]);

        expect((await run('today')).body.players).toHaveLength(1);
    });

    it('marks your own row and never returns IDs, phone numbers, real names or grids', async () => {
        found(
            [
                { ...row('user-1', 'wordle', 1, '2026-12-30T09:00:00Z'), grid: 'secret' },
                row('user-2', 'wordle', 2, '2026-12-30T09:00:00Z'),
                row('447000000009', 'wordle', 2, '2026-12-30T09:00:00Z'), // old test score, no account
            ],
            [
                { userId: 'user-1', displayName: 'test_player', name: 'Real Name', phone: '447000000001' },
                { userId: 'user-2', name: 'Real Name' },
            ],
        );
        const { body } = await run('today');

        expect(body.players.map((p: any) => [p.username, p.you])).toEqual([['test_player', true], ['anonymous', false]]);
        expect(JSON.stringify(body)).not.toMatch(/user-|4470|Real Name|secret/);
    });

    it('reads every page of the table', async () => {
        send
            .mockResolvedValueOnce({ Items: [row('user-1', 'wordle', 1, '2026-12-30T09:00:00Z')], LastEvaluatedKey: { player: 'user-1' } })
            .mockResolvedValueOnce({ Items: [row('user-1', 'connections', 0, '2026-12-30T09:00:00Z')] })
            .mockResolvedValueOnce({ Responses: { users: [{ userId: 'user-1', displayName: 'test_player' }] } });

        expect(Object.keys((await run('today')).body.players[0].games)).toEqual(['wordle', 'connections']);
    });

    it('rejects an unknown period', async () => {
        expect((await run('year')).status).toBe(400);
        expect((await run('toString')).status).toBe(400);
        expect(send).not.toHaveBeenCalled();
    });

    it('does not look for users when nobody has played', async () => {
        expect((await run()).body).toEqual({ players: [], today: [] });
        expect(send).toHaveBeenCalledTimes(1);
    });
});
