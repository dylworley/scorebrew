import { UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { linkPhone } from '../../lambda/parser/link';

const { db, cognito } = vi.hoisted(() => ({ db: vi.fn(), cognito: vi.fn() }));

// fake DynamoDB and Cognito, so no test touches AWS
vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send: db }) },
    DeleteCommand: class { constructor(public input: any) {} },
    QueryCommand: class { constructor(public input: any) {} },
    UpdateCommand: class { constructor(public input: any) {} },
}));
// keep the real UserNotFoundException, fake only the client and commands
vi.mock('@aws-sdk/client-cognito-identity-provider', async (original) => ({
    ...(await original<typeof import('@aws-sdk/client-cognito-identity-provider')>()),
    CognitoIdentityProviderClient: class { send = cognito; },
    AdminDeleteUserAttributesCommand: class { constructor(public input: any) {} },
    AdminUpdateUserAttributesCommand: class { constructor(public input: any) {} },
}));

// what was asked of DynamoDB and Cognito, by command name
const sent = (mock: typeof db, name: string) =>
    mock.mock.calls.map(([command]) => command).filter((command) => command.constructor.name === name);

let holders: { userId: string }[];

beforeEach(() => {
    holders = [];
    db.mockReset().mockImplementation(async (command) => {
        if (command.constructor.name === 'QueryCommand') return { Items: holders };
        return { Attributes: { userId: 'user-1', username: 'testuser' } };
    });
    cognito.mockReset().mockResolvedValue({});
});

describe('linkPhone', () => {
    it('uses up the code, verifies the number and saves it', async () => {
        expect(await linkPhone('K7MQ2XRT', '447000000001')).toBe(true);

        expect(sent(db, 'DeleteCommand')[0].input).toMatchObject({
            Key: { code: 'K7MQ2XRT' },
            ConditionExpression: 'expiresAt > :now',
        });
        expect(sent(cognito, 'AdminUpdateUserAttributesCommand')[0].input).toMatchObject({
            Username: 'testuser',
            UserAttributes: [
                { Name: 'phone_number', Value: '+447000000001' },
                { Name: 'phone_number_verified', Value: 'true' },
            ],
        });
        expect(sent(db, 'UpdateCommand')[0].input).toMatchObject({
            Key: { userId: 'user-1' },
            ExpressionAttributeValues: { ':phone': '447000000001' },
        });
    });

    it('takes the number off any account that had it before', async () => {
        holders = [{ userId: 'old-user' }, { userId: 'user-1' }];

        await linkPhone('K7MQ2XRT', '447000000001');

        expect(sent(cognito, 'AdminDeleteUserAttributesCommand')[0].input).toMatchObject({
            Username: '+447000000001',
            UserAttributeNames: ['phone_number'],
        });
        const removals = sent(db, 'UpdateCommand').filter((c) => c.input.UpdateExpression === 'REMOVE phone');
        expect(removals.map((c) => c.input.Key)).toEqual([{ userId: 'old-user' }]);
    });

    it('links a number Cognito has never seen', async () => {
        cognito.mockRejectedValueOnce(new UserNotFoundException({ message: 'no', $metadata: {} }));

        expect(await linkPhone('K7MQ2XRT', '447000000001')).toBe(true);
        expect(sent(cognito, 'AdminUpdateUserAttributesCommand')).toHaveLength(1);
    });

    it('does nothing for a wrong, used or expired code', async () => {
        db.mockRejectedValue(new ConditionalCheckFailedException({ message: 'no', $metadata: {} }));

        expect(await linkPhone('K7MQ2XRT', '447000000001')).toBe(false);
        expect(cognito).not.toHaveBeenCalled();
    });

    it('does not save the number when Cognito refuses it', async () => {
        cognito.mockRejectedValue(new Error('Cognito is down'));

        await expect(linkPhone('K7MQ2XRT', '447000000001')).rejects.toThrow('Cognito is down');
        expect(sent(db, 'UpdateCommand')).toHaveLength(0);
    });
});
