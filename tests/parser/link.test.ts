import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { linkPhone } from '../../lambda/parser/link';

const { db, cognito } = vi.hoisted(() => ({ db: vi.fn(), cognito: vi.fn() }));

// fake DynamoDB and Cognito, so no test touches AWS
vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send: db }) },
    DeleteCommand: class { constructor(public input: any) {} },
    UpdateCommand: class { constructor(public input: any) {} },
}));
vi.mock('@aws-sdk/client-cognito-identity-provider', () => ({
    CognitoIdentityProviderClient: class { send = cognito; },
    AdminUpdateUserAttributesCommand: class { constructor(public input: any) {} },
}));

beforeEach(() => {
    db.mockReset().mockResolvedValue({ Attributes: { userId: 'user-1', username: 'testuser' } });
    cognito.mockReset().mockResolvedValue({});
});

describe('linkPhone', () => {
    it('uses up the code, verifies the number and saves it', async () => {
        expect(await linkPhone('K7MQ2XRT', '447000000001')).toBe(true);

        expect(db.mock.calls[0][0].input).toMatchObject({
            Key: { code: 'K7MQ2XRT' },
            ConditionExpression: 'expiresAt > :now',
        });
        expect(cognito.mock.calls[0][0].input).toMatchObject({
            Username: 'testuser',
            UserAttributes: [
                { Name: 'phone_number', Value: '+447000000001' },
                { Name: 'phone_number_verified', Value: 'true' },
            ],
        });
        expect(db.mock.calls[1][0].input).toMatchObject({
            Key: { userId: 'user-1' },
            ExpressionAttributeValues: { ':phone': '447000000001' },
        });
    });

    it('does nothing for a wrong, used or expired code', async () => {
        db.mockRejectedValue(new ConditionalCheckFailedException({ message: 'no', $metadata: {} }));

        expect(await linkPhone('K7MQ2XRT', '447000000001')).toBe(false);
        expect(cognito).not.toHaveBeenCalled();
    });

    it('does not save the number when Cognito refuses it', async () => {
        cognito.mockRejectedValue(new Error('AliasExistsException'));

        await expect(linkPhone('K7MQ2XRT', '447000000001')).rejects.toThrow('AliasExistsException');
        expect(db).toHaveBeenCalledOnce();
    });
});
