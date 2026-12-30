import {
    AdminDeleteUserAttributesCommand,
    AdminUpdateUserAttributesCommand,
    CognitoIdentityProviderClient,
    UserNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const cognito = new CognitoIdentityProviderClient({});

// A number belongs to one account. Sending the code proves who holds the phone now,
// so any account that had it before gives it up
async function releaseNumber(phone: string, newOwner: string) {
    try {
        // Cognito finds whoever holds the number by the number itself
        await cognito.send(new AdminDeleteUserAttributesCommand({
            UserPoolId: process.env.USER_POOL_ID,
            Username: `+${phone}`,
            UserAttributeNames: ['phone_number'],
        }));
    } catch (err) {
        if (!(err instanceof UserNotFoundException)) throw err; // nobody had it
    }

    const { Items = [] } = await db.send(new QueryCommand({
        TableName: process.env.USERS_TABLE,
        IndexName: 'phone-index',
        KeyConditionExpression: 'phone = :phone',
        ExpressionAttributeValues: { ':phone': phone },
    }));
    for (const { userId } of Items) {
        if (userId === newOwner) continue;
        await db.send(new UpdateCommand({
            TableName: process.env.USERS_TABLE,
            Key: { userId },
            UpdateExpression: 'REMOVE phone',
        }));
    }
}

export async function linkPhone(code: string, phone: string) {
    let link;
    try {
        // Deleting and reading in one step means a code only works once
        const result = await db.send(new DeleteCommand({
            TableName: process.env.LINK_CODES_TABLE,
            Key: { code },
            ConditionExpression: 'expiresAt > :now',
            ExpressionAttributeValues: { ':now': Math.floor(Date.now() / 1000) },
            ReturnValues: 'ALL_OLD',
        }));
        link = result.Attributes!;
    } catch (err) {
        if (err instanceof ConditionalCheckFailedException) return false; // wrong, used or expired
        throw err;
    }

    await releaseNumber(phone, link.userId);

    // Cognito first: it refuses a number already verified on another account
    await cognito.send(new AdminUpdateUserAttributesCommand({
        UserPoolId: process.env.USER_POOL_ID,
        Username: link.username,
        UserAttributes: [
            { Name: 'phone_number', Value: `+${phone}` },
            { Name: 'phone_number_verified', Value: 'true' },
        ],
    }));

    await db.send(new UpdateCommand({
        TableName: process.env.USERS_TABLE,
        Key: { userId: link.userId },
        UpdateExpression: 'SET phone = :phone',
        ConditionExpression: 'attribute_exists(userId)',
        ExpressionAttributeValues: { ':phone': phone },
    }));
    return true;
}