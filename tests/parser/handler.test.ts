import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../../lambda/parser/handler';

// one fake per thing the handler asks for: who is this, save a score, link a phone
const { findUser, save, linkPhone } = vi.hoisted(() => ({ findUser: vi.fn(), save: vi.fn(), linkPhone: vi.fn() }));

// fake DynamoDB and Parameter Store; fetch (the call to Meta) is faked below
vi.mock('@aws-sdk/lib-dynamodb', () => ({
    DynamoDBDocumentClient: {
        from: () => ({ send: (command: any) => (command.kind === 'query' ? findUser : save)(command.input) }),
    },
    PutCommand: class { kind = 'put'; constructor(public input: any) {} },
    QueryCommand: class { kind = 'query'; constructor(public input: any) {} },
}));
vi.mock('../../lambda/parser/link', () => ({ linkPhone }));
vi.mock('../../lambda/secrets', () => ({ getSecret: async () => 'test-token' }));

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
    findUser.mockReset().mockResolvedValue({ Items: [{ userId: 'user-1' }] });
    save.mockReset();
    linkPhone.mockReset().mockResolvedValue(true);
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
        expect(save.mock.calls[0][0]).toMatchObject({
            Item: { player: 'user-1', gameKey: 'wordle#2006', score: 1, sentAt: 100 },
            ConditionExpression: 'attribute_not_exists(player)',
        });
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('drops a duplicate quietly, with no read receipt', async () => {
        save.mockRejectedValue(duplicate());

        expect(await run(SCORE)).toEqual({ batchItemFailures: [] });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('retries when the save fails', async () => {
        save.mockRejectedValue(new Error('DynamoDB is down'));

        expect(await run(SCORE)).toEqual({ batchItemFailures: [{ itemIdentifier: 'sqs-0' }] });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('keeps a saved score when the read receipt fails', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 401, text: async () => 'expired' });

        expect(await run(SCORE)).toEqual({ batchItemFailures: [] });
    });

    it('ignores ordinary chat without failing it', async () => {
        expect(await run('Merry Christmas', 'x'.repeat(5000))).toEqual({ batchItemFailures: [] });
        expect(findUser).not.toHaveBeenCalled();
        expect(save).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('never stores the typed text', async () => {
        await run('Wordle 2,006 1/6 <script>alert(1)</script>\n\n🟩🟩🟩🟩🟩');

        const { Item } = save.mock.calls[0][0];
        expect(Item).not.toHaveProperty('raw');
        expect(JSON.stringify(Item)).not.toContain('script');
    });

    it('fails only the bad message in a batch', async () => {
        expect(await run(SCORE, 'Wordle 2,007 4/6')).toEqual({ batchItemFailures: [{ itemIdentifier: 'sqs-1' }] });
        expect(save).toHaveBeenCalledOnce();
    });

    it('looks the sender up by phone number', async () => {
        await run(SCORE);

        expect(findUser.mock.calls[0][0]).toMatchObject({
            IndexName: 'phone-index',
            ExpressionAttributeValues: { ':phone': '447000000001' },
        });
    });

    it('ignores an unregistered sender without failing the message', async () => {
        findUser.mockResolvedValue({ Items: [] });

        expect(await run(SCORE, 'Merry Christmas')).toEqual({ batchItemFailures: [] });
        expect(save).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('retries when the user lookup fails', async () => {
        findUser.mockRejectedValue(new Error('DynamoDB is down'));

        expect(await run(SCORE)).toEqual({ batchItemFailures: [{ itemIdentifier: 'sqs-0' }] });
        expect(save).not.toHaveBeenCalled();
    });

    it('links a phone before checking it is registered', async () => {
        expect(await run('LINK K7MQ2XRT')).toEqual({ batchItemFailures: [] });
        expect(linkPhone).toHaveBeenCalledWith('K7MQ2XRT', '447000000001');
        expect(findUser).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('sends no read receipt for a code that does not work', async () => {
        linkPhone.mockResolvedValue(false);

        expect(await run('LINK K7MQ2XRT')).toEqual({ batchItemFailures: [] });
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
