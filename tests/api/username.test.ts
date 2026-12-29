import { AliasExistsException } from '@aws-sdk/client-cognito-identity-provider';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../../lambda/api/username';

const { db, cognito } = vi.hoisted(() => ({ db: vi.fn(), cognito: vi.fn() }));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send: db }) },
    UpdateCommand: class { constructor(public input: any) {} },
}));
// keep the real AliasExistsException, fake only the client and command
vi.mock('@aws-sdk/client-cognito-identity-provider', async (original) => ({
    ...(await original<typeof import('@aws-sdk/client-cognito-identity-provider')>()),
    CognitoIdentityProviderClient: class { send = cognito; },
    AdminUpdateUserAttributesCommand: class { constructor(public input: any) {} },
}));

const run = async (body: string, isBase64Encoded = false) => {
    const event = { body, isBase64Encoded, requestContext: { authorizer: { jwt: { claims: { sub: 'user-1', username: 'testuser' } } } } };
    return await handler(event as any, {} as any, () => {}) as { statusCode: number; body: string };
};
const body = (username: unknown) => JSON.stringify({ username });

beforeEach(() => {
    db.mockReset();
    cognito.mockReset();
});

describe('PUT /username', () => {
    it('claims the name in Cognito and saves it', async () => {
        expect((await run(body('test_player'))).statusCode).toBe(200);
        expect(cognito.mock.calls[0][0].input).toMatchObject({
            Username: 'testuser',
            UserAttributes: [{ Name: 'preferred_username', Value: 'test_player' }],
        });
        expect(db.mock.calls[0][0].input).toMatchObject({
            Key: { userId: 'user-1' },
            ExpressionAttributeValues: { ':name': 'test_player' },
        });
    });

    it('reads a base64 body', async () => {
        const encoded = Buffer.from(body('test_player')).toString('base64');

        expect((await run(encoded, true)).statusCode).toBe(200);
    });

    it.each(['ab', 'a'.repeat(21), 'a b', 'me@example.com', '+447000000001', 123, undefined])(
        'refuses %s as a username',
        async (name) => {
            expect((await run(body(name))).statusCode).toBe(400);
            expect(cognito).not.toHaveBeenCalled();
            expect(db).not.toHaveBeenCalled();
        },
    );

    it.each(['fuck', 'Sh1t', 'fuuuck', 'f_u_c_k', 'xx_shit_xx', 'the_wanker'])('refuses the offensive name %s', async (name) => {
        expect((await run(body(name))).statusCode).toBe(400);
        expect(cognito).not.toHaveBeenCalled();
        expect(db).not.toHaveBeenCalled();
    });

    // innocent names that a careless filter would block
    it.each(['Scunthorpe', 'assassin', 'class_act', 'push_it', 'mass_hit'])('allows %s', async (name) => {
        expect((await run(body(name))).statusCode).toBe(200);
    });

    it('refuses a body that is not JSON', async () => {
        expect((await run('nope')).statusCode).toBe(400);
    });

    it('returns 409 for a taken name and saves nothing', async () => {
        cognito.mockRejectedValue(new AliasExistsException({ message: 'taken', $metadata: {} }));

        expect((await run(body('test_player'))).statusCode).toBe(409);
        expect(db).not.toHaveBeenCalled();
    });

    it('fails on any other Cognito error', async () => {
        cognito.mockRejectedValue(new Error('Cognito is down'));

        await expect(run(body('test_player'))).rejects.toThrow('Cognito is down');
        expect(db).not.toHaveBeenCalled();
    });
});
