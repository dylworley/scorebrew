import type { SQSHandler, SQSBatchItemFailure } from 'aws-lambda';
import { isGameMessage, parseMessage } from './games';
import { getSecret } from '../secrets';
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { linkCodeFrom } from '../link-message';
import { linkPhone } from './link';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

async function markRead(messageId: string) {
    const res = await fetch(`https://graph.facebook.com/v27.0/${process.env.PHONE_NUMBER_ID}/messages`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${await getSecret('/scoretrack/whatsapp-token')}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            messaging_product: 'whatsapp',
            status: 'read',
            message_id: messageId,
        }),
    });
    if (!res.ok) throw new Error(`Failed to mark message as read: ${res.status} ${await res.text()}`);
}

async function findUserId(phone: string) {
    const { Items } = await db.send(new QueryCommand
        ({
            TableName: process.env.USERS_TABLE,
            IndexName: 'phone-index',
            KeyConditionExpression: 'phone = :phone',
            ExpressionAttributeValues: {
                ':phone': phone
            },
        })
    );
    return Items?.[0]?.userId as string | undefined;
}

export const handler: SQSHandler = async (event) => {
    const failures: SQSBatchItemFailure[] = [];

    for (const record of event.Records) {
        try {
            const message = JSON.parse(record.body); // { id, from, text, timestamp }
            const code = linkCodeFrom(message.text);
            if (code) {
                // Blue ticks tell the user it worked
                if (await linkPhone(code, message.from)) {
                    await markRead(message.id).catch((err) => console.error('could not mark message as read', err));
                }
                continue;
            }

            // ordinary chat is not an error, so it never reaches the dead letter queue
            if (!isGameMessage(message.text)) {
                console.log('ignored a message that is not a score');
                continue;
            }

            const userId = await findUserId(message.from);
            if (!userId) {
                console.log('ignored unregistered sender');
                continue;
            }

            // the typed text itself is never stored, only the checked values taken from it
            const { raw, ...result } = parseMessage(message.text);

            try {
                await db.send(new PutCommand({
                    TableName: process.env.TABLE_NAME,
                    Item: {
                        player: userId,
                        gameKey: `${result.game}#${result.puzzle}`,
                        ...result,
                        sentAt: Number(message.timestamp),
                    },
                    ConditionExpression: 'attribute_not_exists(player)',
                }));
                console.log('saved', { game: result.game, puzzle: result.puzzle, score: result.score });
                try {
                    await markRead(message.id);
                } catch (err) {
                    console.error('could not mark message as read', err);
                }
            } catch (err) {
                if (err instanceof ConditionalCheckFailedException) {
                    console.log('duplicate ignored', { game: result.game, puzzle: result.puzzle });
                } else {
                    throw err;
                }
            }
        } catch (err) {
            console.error('could not process message', (err as Error).message);
            failures.push({ itemIdentifier: record.messageId });
        }
    }
    return { batchItemFailures: failures };
}