import { createHmac } from 'crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../lambda/webhook';
import type { LambdaFunctionURLEvent } from 'aws-lambda';

// vi.hoisted runs before the imports, so the webhook sees these when it loads
const { send } = vi.hoisted(() => {
    process.env.QUEUE_URL = 'test-queue';
    return { send: vi.fn() };
});

// fake SQS and Parameter Store, so no test touches AWS
vi.mock('@aws-sdk/client-sqs', () => ({
    SQSClient: class { send = send; },
    SendMessageCommand: class { constructor(public input: any) { } },
}));
vi.mock('../lambda/secrets', () => ({
    getSecret: async (name: string) =>
        ({ '/scoretrack/app-secret': 'test-secret', '/scoretrack/verify-token': 'test-token' })[name],
}));

const sign = (body: string) => 'sha256=' + createHmac('sha256', 'test-secret').update(body).digest('hex');

const payload = (from = '447000000001', type = 'text') =>
    JSON.stringify({
        entry: [{ changes: [{ value: { messages: [{ id: 'wamid.1', from, type, text: { body: 'hello' }, timestamp: '100' }] } }] }],
    });

const fakeEvent = (method: 'GET' | 'POST',
    parts: Partial<LambdaFunctionURLEvent>) =>
    ({
        headers: {}, ...parts,
        requestContext: { http: { method } }
    }) as
    unknown as LambdaFunctionURLEvent;

const post = (body: string, signature = sign(body)) =>
    handler(fakeEvent('POST', { headers: { 'x-hub-signature-256': signature }, body }));

const verify = (token: string) =>
    handler(fakeEvent('GET', { queryStringParameters: { 'hub.verify_token': token, 'hub.challenge': '12345' } }));

beforeEach(() => send.mockReset());

describe('webhook verification', () => {
    it('returns the challenge for the right token', async () => {
        expect(await verify('test-token')).toEqual({ statusCode: 200, body: '12345' });
    });

    it('refuses the wrong token', async () => {
        expect(await verify('nope')).toMatchObject({ statusCode: 403 });
    });
});

describe('webhook messages', () => {
    it('queues a text message', async () => {
        expect(await post(payload())).toMatchObject({ statusCode: 200 });
        expect(send).toHaveBeenCalledOnce();
        expect(JSON.parse(send.mock.calls[0][0].input.MessageBody)).toEqual({
            id: 'wamid.1', from: '447000000001', text: 'hello', timestamp: '100',
        });
    });

    it('rejects a bad signature', async () => {
        expect(await post(payload(), 'sha256=wrong')).toMatchObject({ statusCode: 401 });
        expect(send).not.toHaveBeenCalled();
    });

    it('rejects a body changed after signing', async () => {
        expect(await post(payload('447000000002'), sign(payload()))).toMatchObject({ statusCode: 401 });
        expect(send).not.toHaveBeenCalled();
    });

    // who may save scores is decided by the parser, not here
    it('queues a text from any number', async () => {
        expect(await post(payload('447999999999'))).toMatchObject({ statusCode: 200 });
        expect(send).toHaveBeenCalledOnce();
    });

    it('ignores anything that is not text', async () => {
        await post(payload('447000000001', 'image'));
        expect(send).not.toHaveBeenCalled();
    });
});
