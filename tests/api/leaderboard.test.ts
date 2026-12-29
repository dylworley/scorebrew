import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../../lambda/api/leaderboard';

const { send } = vi.hoisted(() => {
    process.env.USERS_TABLE = 'users';
    return { send: vi.fn() };
});

vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send }) },
    QueryCommand: class { constructor(public input: any) {} },
    BatchGetCommand: class { constructor(public input: any) {} },
}));

const run = async (game = 'krillion', puzzle = '167') => {
    const event = { pathParameters: { game, puzzle } };
    return await handler(event as any, {} as any, () => {}) as { statusCode: number; body: string };
};

// the first call reads the scores, the second reads the users
const found = (scores: object[], users: object[]) =>
    send.mockResolvedValueOnce({ Items: scores }).mockResolvedValueOnce({ Responses: { users } });

beforeEach(() => {
    send.mockReset().mockResolvedValue({ Items: [] });
});

describe('GET /leaderboard/{game}/{puzzle}', () => {
    it.each([['krillion', false], ['wordle', true], ['connections', true]])(
        'puts the best %s score first',
        async (game, ascending) => {
            await run(game);

            expect(send.mock.calls[0][0].input).toMatchObject({
                ExpressionAttributeValues: { ':key': `${game}#167` },
                ScanIndexForward: ascending,
            });
        },
    );

    it('shows usernames and never IDs, phone numbers, real names or grids', async () => {
        found(
            [
                { player: 'user-1', score: 300, grid: 'secret' },
                { player: '447000000009', score: 200 },
                { player: 'user-2', score: 100 },
            ],
            [
                { userId: 'user-2' , name: 'Real Name' },
                { userId: 'user-1', displayName: 'test_player', phone: '447000000001', name: 'Real Name' },
            ],
        );

        // order follows the scores, and a score with no account is left out
        expect(JSON.parse((await run()).body)).toEqual({
            leaderboard: [{ username: 'test_player', score: 300 }, { username: 'anonymous', score: 100 }],
        });
    });

    it('does not look for users when nobody has played', async () => {
        expect(JSON.parse((await run()).body)).toEqual({ leaderboard: [] });
        expect(send).toHaveBeenCalledOnce();
    });

    it.each([['chess', '1'], ['wordle', 'abc'], ['wordle', '']])('returns 404 for %s "%s"', async (game, puzzle) => {
        expect((await run(game, puzzle)).statusCode).toBe(404);
        expect(send).not.toHaveBeenCalled();
    });
});
