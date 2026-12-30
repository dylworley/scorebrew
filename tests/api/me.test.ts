import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../../lambda/api/me';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

// fake DynamoDB, so no test touches AWS
vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send }) },
    GetCommand: class { constructor(public input: any) {} },
}));

const run = async () => {
    const event = { requestContext: { authorizer: { jwt: { claims: { sub: 'user-1' } } } } };
    return await handler(event as any, {} as any, () => {}) as { statusCode: number; body: string };
};

beforeEach(() => {
    send.mockReset();
});

describe('GET /me', () => {
    it('reads the row for the user in the token', async () => {
        send.mockResolvedValue({ Item: { userId: 'user-1' } });
        await run();

        expect(send.mock.calls[0][0].input.Key).toEqual({ userId: 'user-1' });
    });

    it('returns the profile and never the phone number', async () => {
        send.mockResolvedValue({
            Item: { userId: 'user-1', name: 'Test User', displayName: 'test_player', createdAt: 'then', phone: '447000000001' },
        });
        const res = await run();

        expect(res.statusCode).toBe(200);
        expect(JSON.parse(res.body)).toEqual({ name: 'Test User', username: 'test_player', createdAt: 'then', phoneLinked: true });
    });

    it('says when no phone is linked yet', async () => {
        send.mockResolvedValue({ Item: { userId: 'user-1' } });

        expect(JSON.parse((await run()).body).phoneLinked).toBe(false);
    });

    it('returns 404 when there is no row', async () => {
        send.mockResolvedValue({});

        expect((await run()).statusCode).toBe(404);
    });
});
