import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from 'aws-lambda';
import { AdminUpdateUserAttributesCommand, AliasExistsException, CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { isOffensive, VALID_USERNAME } from '../username-rules';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const cognito = new CognitoIdentityProviderClient({});

const reply = (statusCode: number, body: object) => ({
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
});

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
    const claims = event.requestContext.authorizer.jwt.claims;

    let username: unknown;
    try {
        const raw = event.isBase64Encoded
            ? Buffer.from(event.body ?? '', 'base64').toString()
            : event.body ?? '{}';
        username = JSON.parse(raw)?.username;
    } catch {
        return reply(400, { message: 'Body must be JSON' });
    }
    if (typeof username !== 'string' || !VALID_USERNAME.test(username)) {
        return reply(400, { message: 'Use 3 to 20 letters, numbers or underscores' });
    }
    if (isOffensive(username)) {
        return reply(400, { message: 'Please choose a different username' });
    }
    // Cognito first, because it enforces that names are unique
    try {
        await cognito.send(new AdminUpdateUserAttributesCommand({
            UserPoolId: process.env.USER_POOL_ID,
            Username: String(claims.username),
            UserAttributes: [{ Name: 'preferred_username', Value: username }],
        }));
    } catch (err) {
        if (err instanceof AliasExistsException) return reply(409, { message: 'That username is taken' });
        throw err;
    }

    await db.send(new UpdateCommand({
        TableName: process.env.TABLE_NAME,
        Key: { userId: String(claims.sub) },
        UpdateExpression: 'SET displayName = :name',
        ConditionExpression: 'attribute_exists(userId)',
        ExpressionAttributeValues: { ':name': username },
    }));

    return reply(200, { username });
};