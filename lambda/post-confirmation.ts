import type { PostConfirmationTriggerHandler } from 'aws-lambda';
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export const handler: PostConfirmationTriggerHandler = async(event) => {
    //This also runs after a password reset, which we ignore
    if (event.triggerSource !== 'PostConfirmation_ConfirmSignUp') return event;

    try {
        await db.send(new PutCommand({
            TableName: process.env.TABLE_NAME,
            Item: {
                userId: event.request.userAttributes.sub,
                name: event.request.userAttributes.name,
                createdAt: new Date().toISOString(),
            },
            ConditionExpression: 'attribute_not_exists(userId)',
        }));
    } catch (err) {
        if (!(err instanceof ConditionalCheckFailedException)) throw err;
    }

    return event;
};