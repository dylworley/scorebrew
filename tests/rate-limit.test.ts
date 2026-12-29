import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_PER_HOUR, withinLimit } from '../lambda/rate-limit';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send }) },
    UpdateCommand: class { constructor(public input: any) {} },
}));

beforeEach(() => {
    send.mockReset();
    vi.useFakeTimers({ now: new Date('2026-01-01T10:30:00Z') });
    vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

const hour = () => Math.floor(Date.now() / 3_600_000);

describe('withinLimit', () => {
    it('counts against this number and hour, with a cap and an expiry', async () => {
        expect(await withinLimit('447000000001')).toBe(true);

        expect(send.mock.calls[0][0].input).toMatchObject({
            Key: { id: `447000000001#${hour()}` },
            ConditionExpression: 'attribute_not_exists(hits) OR hits < :max',
            ExpressionAttributeValues: { ':one': 1, ':max': MAX_PER_HOUR, ':expires': (hour() + 2) * 3600 },
        });
    });

    it('starts a fresh count the next hour', async () => {
        await withinLimit('447000000001');
        vi.advanceTimersByTime(3_600_000);
        await withinLimit('447000000001');

        expect(send.mock.calls[0][0].input.Key).not.toEqual(send.mock.calls[1][0].input.Key);
    });

    it('refuses once the cap is reached', async () => {
        send.mockRejectedValue(new ConditionalCheckFailedException({ message: 'full', $metadata: {} }));

        expect(await withinLimit('447000000001')).toBe(false);
    });

    it('lets the message through if the counter breaks', async () => {
        send.mockRejectedValue(new Error('DynamoDB is down'));

        expect(await withinLimit('447000000001')).toBe(true);
    });
});
