import { AdminUpdateUserAttributesCommand, CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const cognito = new CognitoIdentityProviderClient({});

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