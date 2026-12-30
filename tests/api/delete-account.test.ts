import { CodeMismatchException, ExpiredCodeException } from '@aws-sdk/client-cognito-identity-provider';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../../lambda/api/delete-account';

const { db, cognito } = vi.hoisted(() => ({ db: vi.fn(), cognito: vi.fn() }));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send: db }) },
    BatchWriteCommand: class { constructor(public input: any) {} },
    DeleteCommand: class { constructor(public input: any) {} },
    GetCommand: class { constructor(public input: any) {} },
    QueryCommand: class { constructor(public input: any) {} },
}));
// keep the real exceptions, fake only the client and commands
vi.mock('@aws-sdk/client-cognito-identity-provider', async (original) => ({
    ...(await original<typeof import('@aws-sdk/client-cognito-identity-provider')>()),
    CognitoIdentityProviderClient: class { send = cognito; },
    AdminDeleteUserCommand: class { constructor(public input: any) {} },
    VerifyUserAttributeCommand: class { constructor(public input: any) {} },
}));

process.env.SCORES_TABLE = 'scores';

const run = async (body: string) => {
    const event = {
        body,
        headers: { authorization: 'Bearer token-1' },
        requestContext: { authorizer: { jwt: { claims: { sub: 'user-1', username: 'testuser' } } } },
    };
    return await handler(event as any, {} as any, () => {}) as { statusCode: number; body: string };
};
const body = (code: unknown = '123456') => JSON.stringify({ code });

const sent = (mock: typeof db, name: string) =>
    mock.mock.calls.map(([command]) => command).filter((command) => command.constructor.name === name);

const scores = (player: string, count: number) =>
    Array.from({ length: count }, (_, i) => ({ player, gameKey: `wordle#${i}` }));

beforeEach(() => {
    cognito.mockReset().mockResolvedValue({});
    db.mockReset().mockImplementation(async (command) => {
        if (command.constructor.name === 'GetCommand') return { Item: { userId: 'user-1', phone: '447000000001' } };
        if (command.constructor.name === 'QueryCommand') {
            const player = command.input.ExpressionAttributeValues[':player'];
            return { Items: scores(player, player === 'user-1' ? 30 : 2) };
        }
        return {};
    });
});

describe('DELETE /account', () => {
    it('checks the code against the caller, then removes everything', async () => {
        expect((await run(body())).statusCode).toBe(200);

        expect(sent(cognito, 'VerifyUserAttributeCommand')[0].input).toEqual({
            AccessToken: 'token-1',
            AttributeName: 'email',
            Code: '123456',
        });
        // 30 of their own in two batches, and the 2 filed under the phone number
        const batches = sent(db, 'BatchWriteCommand').map((c) => c.input.RequestItems.scores.length);
        expect(batches).toEqual([25, 5, 2]);
        expect(sent(db, 'DeleteCommand')[0].input.Key).toEqual({ userId: 'user-1' });
        expect(sent(cognito, 'AdminDeleteUserCommand')[0].input.Username).toBe('testuser');
    });

    it('retries deletes that DynamoDB hands back', async () => {
        const rest = [{ DeleteRequest: { Key: { player: 'user-1', gameKey: 'wordle#0' } } }];
        let first = true;
        db.mockImplementation(async (command) => {
            if (command.constructor.name === 'QueryCommand') return { Items: scores('user-1', 1) };
            if (command.constructor.name === 'BatchWriteCommand' && first) {
                first = false;
                return { UnprocessedItems: { scores: rest } };
            }
            return {};
        });

        await run(body());

        expect(sent(db, 'BatchWriteCommand')).toHaveLength(2);
    });

    it.each([
        new CodeMismatchException({ message: 'no', $metadata: {} }),
        new ExpiredCodeException({ message: 'old', $metadata: {} }),
    ])('deletes nothing when Cognito says $name', async (error) => {
        cognito.mockRejectedValue(error);

        expect((await run(body())).statusCode).toBe(400);
        expect(db).not.toHaveBeenCalled();
        expect(sent(cognito, 'AdminDeleteUserCommand')).toHaveLength(0);
    });

    it.each(['', '12345', 'abcdef', 123456, null])('refuses %s as a code', async (code) => {
        expect((await run(body(code))).statusCode).toBe(400);
        expect(cognito).not.toHaveBeenCalled();
        expect(db).not.toHaveBeenCalled();
    });

    it('refuses a body that is not JSON', async () => {
        expect((await run('nope')).statusCode).toBe(400);
    });

    it('keeps the login if deleting data fails, so it can be retried', async () => {
        db.mockRejectedValue(new Error('DynamoDB is down'));

        await expect(run(body())).rejects.toThrow('DynamoDB is down');
        expect(sent(cognito, 'AdminDeleteUserCommand')).toHaveLength(0);
    });
});
