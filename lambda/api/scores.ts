import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
    const { Items = [] } = await db.send(new QueryCommand({
        TableName: process.env.SCORES_TABLE,
        KeyConditionExpression: 'player = :player',
        // From the token, so you can only ever read your own
        ExpressionAttributeValues: { ':player': String(event.requestContext.authorizer.jwt.claims.sub) },
    }));

    const scores = Items.map(({ game, puzzle, score, solved, hardMode, grid, sentAt }) =>
        ({ game, puzzle, score, solved, hardMode, grid, sentAt }));

    return {
        statusCode: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scores }),
    };
};