import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../lambda/post-confirmation';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send }) },
    PutCommand: class { constructor(public input: any) {} },
}));

const event = (triggerSource = 'PostConfirmation_ConfirmSignUp') => ({
    triggerSource,
    request: { userAttributes: { sub: 'user-1', name: 'Test User', email: 'test@example.com', phone_number: '+447000000001' } },
}) as any;

const run = (input: any) => handler(input, {} as any, () => {});

beforeEach(() => {
    send.mockReset();
});

describe('post-confirmation', () => {
    it('adds the user once, without the unverified phone number', async () => {
        const input = event();

        expect(await run(input)).toBe(input);
        const { Item, ConditionExpression } = send.mock.calls[0][0].input;
        expect(Item).toEqual({ userId: 'user-1', name: 'Test User', createdAt: expect.any(String) });
        expect(ConditionExpression).toBe('attribute_not_exists(userId)');
    });

    it('does nothing after a password reset', async () => {
        await run(event('PostConfirmation_ConfirmForgotPassword'));

        expect(send).not.toHaveBeenCalled();
    });

    it('carries on if the row already exists', async () => {
        send.mockRejectedValue(new ConditionalCheckFailedException({ message: 'exists', $metadata: {} }));
        const input = event();

        expect(await run(input)).toBe(input);
    });

    it('fails if the save fails', async () => {
        send.mockRejectedValue(new Error('DynamoDB is down'));

        await expect(run(event())).rejects.toThrow('DynamoDB is down');
    });
});
