import { createHmac, timingSafeEqual } from 'crypto';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { getSecret } from './secrets';
import { withinLimit } from './rate-limit';
import type { LambdaFunctionURLEvent } from 'aws-lambda';

const sqs = new SQSClient({});

export const handler = async (event: LambdaFunctionURLEvent) => {

  const query = event.queryStringParameters ?? {};

  //meta checking url is ours
  if (event.requestContext.http.method === 'GET') {
    if (query['hub.verify_token'] === await getSecret('/scoretrack/verify-token')) {
      return { statusCode: 200, body: query['hub.challenge'] };
    }
    return { statusCode: 403, body: 'Wrong token' };
  }

  //get the message exactly as it was sent to us, and check the signature
  const body = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '';

  const expected = 'sha256=' + createHmac('sha256', await getSecret('/scoretrack/app-secret')).update(body).digest('hex');
  const received = event.headers['x-hub-signature-256'] ?? '';

  const genuine = received.length === expected.length && timingSafeEqual(Buffer.from(received),Buffer.from(expected));

  if (!genuine) return { statusCode: 401, body: 'invalid signature' };

  const data = JSON.parse(body);

  //Meta can batch messages, so loop through all of them
  for (const entry of data.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const message of change.value?.messages ?? []) {
        //ignore strangers and anything that isnt text
        if (message.type !== 'text') continue;

        //drop floods; still answer 200, or Meta would send them again
        if (!(await withinLimit(message.from))) {
          console.log('rate limit reached, message dropped');
          continue;
        }

        await sqs.send(new SendMessageCommand({
          QueueUrl: process.env.QUEUE_URL,
          MessageBody: JSON.stringify({
            id: message.id,
            from: message.from,
            text: message.text?.body,
            timestamp: message.timestamp,
          }),
        }));
      }
    }
  }
  return { statusCode: 200, body: 'Ok' };
};