import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../../lambda/api/scores';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send }) },
    QueryCommand: class { constructor(public input: any) {} },
}));

const run = async () => {
    const event = { requestContext: { authorizer: { jwt: { claims: { sub: 'user-1' } } } } };
    return await handler(event as any, {} as any, () => {}) as { statusCode: number; body: string };
};

beforeEach(() => {
    send.mockReset().mockResolvedValue({});
});

describe('GET /scores', () => {
    it('asks only for the scores of the user in the token', async () => {
        await run();

        expect(send.mock.calls[0][0].input.ExpressionAttributeValues).toEqual({ ':player': 'user-1' });
    });

    it('leaves out the player ID and raw message', async () => {
        const score = { game: 'wordle', puzzle: 1, score: 3, solved: true, hardMode: false, grid: 'GGGGG', sentAt: 100 };
        send.mockResolvedValue({ Items: [{ ...score, player: 'user-1', gameKey: 'wordle#1', raw: 'message' }] });

        expect(JSON.parse((await run()).body)).toEqual({ scores: [score] });
    });

    it('returns an empty list for a new user', async () => {
        expect(JSON.parse((await run()).body)).toEqual({ scores: [] });
    });
});
