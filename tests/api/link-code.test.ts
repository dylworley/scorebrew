import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linkCodeFrom } from '../../lambda/link-message';
import { handler } from '../../lambda/api/link-code';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send }) },
    PutCommand: class { constructor(public input: any) {} },
}));

const run = async () => {
    const event = { requestContext: { authorizer: { jwt: { claims: { sub: 'user-1', username: 'testuser' } } } } };
    return await handler(event as any, {} as any, () => {}) as { statusCode: number; body: string };
};

beforeEach(() => {
    send.mockReset();
    vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
});
afterEach(() => vi.useRealTimers());

describe('POST /link-code', () => {
    it('saves a code for this user that expires in ten minutes', async () => {
        await run();
        const { Item, ConditionExpression } = send.mock.calls[0][0].input;

        expect(Item).toMatchObject({ userId: 'user-1', username: 'testuser', expiresAt: Date.now() / 1000 + 600 });
        expect(ConditionExpression).toBe('attribute_not_exists(code)');
    });

    it('returns a message the bot will accept', async () => {
        const res = await run();

        expect(res.statusCode).toBe(201);
        expect(linkCodeFrom(JSON.parse(res.body).message)).toBe(send.mock.calls[0][0].input.Item.code);
    });

    it('makes a different code each time', async () => {
        await run();
        await run();

        expect(send.mock.calls[0][0].input.Item.code).not.toBe(send.mock.calls[1][0].input.Item.code);
    });
});
