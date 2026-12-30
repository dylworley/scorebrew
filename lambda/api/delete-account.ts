import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from 'aws-lambda';
import {
    AdminDeleteUserCommand,
    CodeMismatchException,
    CognitoIdentityProviderClient,
    ExpiredCodeException,
    LimitExceededException,
    VerifyUserAttributeCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DeleteCommand, DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const cognito = new CognitoIdentityProviderClient({});

const reply = (statusCode: number, body: object) => ({
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
});

async function deleteScores(player: string) {
    const table = process.env.SCORES_TABLE!;
    let start: Record<string, any> | undefined;
    do {
        const page: { Items?: Record<string, any>[]; LastEvaluatedKey?: Record<string, any> } =
            await db.send(new QueryCommand({
                TableName: table,
                KeyConditionExpression: 'player = :player',
                ExpressionAttributeValues: { ':player': player },
                ProjectionExpression: 'player, gameKey',
                ExclusiveStartKey: start,
            }));
        const deletes = (page.Items ?? []).map((Key) => ({ DeleteRequest: { Key } }));
        // DynamoDB takes 25 at a time, and may hand some back to retry
        for (let i = 0; i < deletes.length; i += 25) {
            let batch: any[] | undefined = deletes.slice(i, i + 25);
            while (batch?.length) {
                const result: { UnprocessedItems?: Record<string, any[]> } =
                    await db.send(new BatchWriteCommand({ RequestItems: { [table]: batch } }));
                batch = result.UnprocessedItems?.[table];
            }
        }
        start = page.LastEvaluatedKey;
    } while (start);
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
    // Whose account comes from the verified token, so you can only ever delete your own
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = String(claims.sub);

    let code: unknown;
    try {
        const raw = event.isBase64Encoded
            ? Buffer.from(event.body ?? '', 'base64').toString()
            : event.body ?? '{}';
        code = JSON.parse(raw)?.code;
    } catch {
        return reply(400, { message: 'Body must be JSON' });
    }
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
        return reply(400, { message: 'Enter the 6-digit code' });
    }

    // Cognito emailed the code, and only Cognito knows it. This has to be checked here:
    // a check in the browser could simply be skipped
    try {
        await cognito.send(new VerifyUserAttributeCommand({
            AccessToken: event.headers.authorization?.replace(/^Bearer /i, ''),
            AttributeName: 'email',
            Code: code,
        }));
    } catch (err) {
        if (err instanceof CodeMismatchException) return reply(400, { message: "That code isn't right. Check the email and try again." });
        if (err instanceof ExpiredCodeException) return reply(400, { message: 'That code has expired. Ask for a new one.' });
        if (err instanceof LimitExceededException) return reply(429, { message: 'Too many tries. Wait a few minutes, then try again.' });
        throw err;
    }

    const { Item } = await db.send(new GetCommand({ TableName: process.env.USERS_TABLE, Key: { userId } }));
    await deleteScores(userId);
    // Scores from before there were accounts are filed under the phone number
    if (Item?.phone) await deleteScores(Item.phone);
    await db.send(new DeleteCommand({ TableName: process.env.USERS_TABLE, Key: { userId } }));

    // The login goes last, so if anything above fails they can sign in and try again
    await cognito.send(new AdminDeleteUserCommand({
        UserPoolId: process.env.USER_POOL_ID,
        Username: String(claims.username),
    }));

    return reply(200, { deleted: true });
};
