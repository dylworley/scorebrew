import { randomInt } from 'node:crypto';
import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

// No 0/O or 1/I, so it's hard to mistype
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
    const claims = event.requestContext.authorizer.jwt.claims;
    const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

    await db.send(new PutCommand({
        TableName: process.env.TABLE_NAME,
        Item: {
            code,
            userId: String(claims.sub),
            username: String(claims.username),
            expiresAt: Math.floor(Date.now() / 1000) + 10 * 60,
        },
        ConditionExpression: 'attribute_not_exists(code)',
    }));

    return {
        statusCode: 201,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: `LINK ${code}` }),
    };
};