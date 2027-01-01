import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../lambda/post-confirmation';

const { send, sendEmail } = vi.hoisted(() => ({ send: vi.fn(), sendEmail: vi.fn() }));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send }) },
    PutCommand: class { constructor(public input: any) {} },
}));

vi.mock('@aws-sdk/client-sesv2', () => ({
    SESv2Client: class { send = sendEmail; },
    SendEmailCommand: class { constructor(public input: any) {} },
}));

const event = (triggerSource = 'PostConfirmation_ConfirmSignUp') => ({
    triggerSource,
    request: { userAttributes: { sub: 'user-1', name: 'Test User', email: 'test@example.com', phone_number: '+447000000001' } },
}) as any;

const run = (input: any) => handler(input, {} as any, () => {});

beforeEach(() => {
    send.mockReset();
    sendEmail.mockReset();
    vi.stubEnv('MAIL_FROM', 'Scorebrew <no-reply@example.com>');
    vi.stubEnv('SITE_URL', 'https://example.com');
});

afterEach(() => {
    vi.unstubAllEnvs();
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
        expect(sendEmail).not.toHaveBeenCalled();
    });

    it('sends a welcome email, with the name made safe', async () => {
        const input = event();
        input.request.userAttributes.name = '<a href="x">Ann</a>';
        await run(input);

        const { Destination, Content } = sendEmail.mock.calls[0][0].input;
        expect(Destination.ToAddresses).toEqual(['test@example.com']);
        expect(Content.Simple.Body.Html.Data).not.toContain('<a href="x">');
        expect(Content.Simple.Body.Html.Data).toContain('https://example.com');
    });

    it('still signs the user up if the email fails', async () => {
        sendEmail.mockRejectedValue(new Error('SES is down'));
        const input = event();

        expect(await run(input)).toBe(input);
    });

    it('sends nothing when email is not set up', async () => {
        vi.stubEnv('MAIL_FROM', '');
        await run(event());

        expect(sendEmail).not.toHaveBeenCalled();
    });

    it('fails if the save fails', async () => {
        send.mockRejectedValue(new Error('DynamoDB is down'));

        await expect(run(event())).rejects.toThrow('DynamoDB is down');
    });
});
