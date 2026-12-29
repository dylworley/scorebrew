import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export const MAX_PER_HOUR = 20;

// Counts a message against this number, and says whether it is within the limit
export async function withinLimit(phone: string) {
    const hour = Math.floor(Date.now() / 3_600_000);

    try {
        // one row per number per hour; checking and counting happen in one step
        await db.send(new UpdateCommand({
            TableName: process.env.RATE_TABLE,
            Key: { id: `${phone}#${hour}` },
            UpdateExpression: 'ADD hits :one SET expiresAt = :expires',
            ConditionExpression: 'attribute_not_exists(hits) OR hits < :max',
            ExpressionAttributeValues: { ':one': 1, ':max': MAX_PER_HOUR, ':expires': (hour + 2) * 3600 },
        }));
    } catch (err) {
        if (err instanceof ConditionalCheckFailedException) return false;
        // if the counter itself breaks, let the message through rather than lose a real score
        console.error('rate limit check failed', (err as Error).message);
    }
    return true;
}
