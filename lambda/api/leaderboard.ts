import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchGetCommand, DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { connections } from '../parser/games/connections';
import { krillion } from '../parser/games/krillion';
import { wordle } from '../parser/games/wordle';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const games = [wordle, connections, krillion];

const reply = (statusCode: number, body: object) => ({
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
});

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
    const { game: gameId, puzzle } = event.pathParameters ?? {};
    const game = games.find((g) => g.id === gameId);
    if (!game || !/^\d+$/.test(puzzle ?? '')) return reply(404, { message: 'No such puzzle' });

    const { Items = [] } = await db.send(new QueryCommand({
        TableName: process.env.SCORES_TABLE,
        IndexName: 'game-index',
        KeyConditionExpression: 'gameKey = :key',
        ExpressionAttributeValues: { ':key': `${game.id}#${Number(puzzle)}` },
        ScanIndexForward: game.better === 'lower', // best score first
        Limit: 50,
    }));
    if (Items.length === 0) return reply(200, { leaderboard: [] });

    // Swap each user ID for a username
    const table = process.env.USERS_TABLE!;
    const { Responses } = await db.send(new BatchGetCommand({
        RequestItems: { [table]: { Keys: Items.map((item) => ({ userId: item.player })) } },
    }));
    const users = new Map(Responses?.[table]?.map((user) => [user.userId, user]));

    // Old test scores have no account, so they're left out
    const leaderboard = Items.filter((item) => users.has(item.player)).map((item) => ({
        username: users.get(item.player)?.displayName ?? 'anonymous',
        score: item.score,
        solved: item.solved,
        hardMode: item.hardMode,
    }));

    return reply(200, { leaderboard });
};