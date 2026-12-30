import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export const handler:
    APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
        //From the verified token, never from anything the caller just typed
        const userId = String(event.requestContext.authorizer.jwt.claims.sub);

        const { Item } = await db.send(new GetCommand({
            TableName: process.env.TABLE_NAME,
            Key: { userId },
        }));

        if (!Item) return { statusCode: 404, body: JSON.stringify({ message: 'User not found'})};

        return {
            statusCode: 200,
            headers: {'content-type': 'application/json' },
            // Whether a phone is linked, but never the number itself
            body: JSON.stringify({ name: Item.name, username: Item.displayName, createdAt: Item.createdAt, phoneLinked: Boolean(Item.phone) }),
        };
    };