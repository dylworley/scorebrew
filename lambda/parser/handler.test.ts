import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from './handler';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

// fake DynamoDB and Parameter Store; fetch (the call to Meta) is faked below
vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: { from: () => ({ send }) },
    PutCommand: class { constructor(public input: any) {} },
}));
vi.mock('../secrets', () => ({ getSecret: async () => 'test-token' }));

const SCORE = 'Wordle 2,006 1/6\n\n🟩🟩🟩🟩🟩';
const fetchMock = vi.fn();

const run = (...texts: string[]) => {
    const Records = texts.map((text, i) => ({
        messageId: `sqs-${i}`,
        body: JSON.stringify({ id: `wamid.${i}`, from: '447000000001', text, timestamp: '100' }),
    }));
    return handler({ Records } as any, {} as any, () => {});
};

const duplicate = () => new ConditionalCheckFailedException({ message: 'exists', $metadata: {} });

beforeEach(() => {
    send.mockReset();
    fetchMock.mockReset().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    // keep the handler's logging out of the test output
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('parser handler', () => {
    it('saves a score once per player and puzzle, then marks it read', async () => {
        expect(await run(SCORE)).toEqual({ batchItemFailures: [] });
        expect(send.mock.calls[0][0].input).toMatchObject({
            Item: { player: '447000000001', gameKey: 'wordle#2006', score: 1, sentAt: 100 },
            ConditionExpression: 'attribute_not_exists(player)',
        });
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('drops a duplicate quietly, with no read receipt', async () => {
        send.mockRejectedValue(duplicate());

        expect(await run(SCORE)).toEqual({ batchItemFailures: [] });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('retries when the save fails', async () => {
        send.mockRejectedValue(new Error('DynamoDB is down'));

        expect(await run(SCORE)).toEqual({ batchItemFailures: [{ itemIdentifier: 'sqs-0' }] });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('keeps a saved score when the read receipt fails', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 401, text: async () => 'expired' });

        expect(await run(SCORE)).toEqual({ batchItemFailures: [] });
    });

    it('fails only the bad message in a batch', async () => {
        expect(await run(SCORE, 'Merry Christmas')).toEqual({ batchItemFailures: [{ itemIdentifier: 'sqs-1' }] });
        expect(send).toHaveBeenCalledOnce();
    });
});
