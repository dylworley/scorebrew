import type { PostConfirmationTriggerHandler } from 'aws-lambda';
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { sendWelcome } from './welcome-email';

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
        // The row is already there, so this is a repeat run: don't email twice
        return event;
    }

    // A failed email must not fail the sign up
    if (process.env.MAIL_FROM) {
        try {
            await sendWelcome(event.request.userAttributes.email, event.request.userAttributes.name);
        } catch (err) {
            console.error('could not send welcome email', (err as Error).message);
        }
    }

    return event;
};