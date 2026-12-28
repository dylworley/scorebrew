import * as cdk from 'aws-cdk-lib';
import { FunctionUrlAuthType, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Construct } from 'constructs';
import { Queue } from 'aws-cdk-lib/aws-sqs';
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';

export class InfraStack extends cdk.Stack {
    constructor(scope: Construct, id: string) {
        super(scope, id);

        const appSecret = StringParameter.fromSecureStringParameterAttributes(this, 'AppSecretParam', { parameterName: '/scoretrack/app-secret' });
        const verifyToken = StringParameter.fromSecureStringParameterAttributes(this, 'VerifyTokenParam', { parameterName: '/scoretrack/verify-token' });
        const whatsappToken = StringParameter.fromSecureStringParameterAttributes(this, 'WhatsappTokenParam', { parameterName: '/scoretrack/whatsapp-token' });

        // Create a Lambda Function
        const webhook = new NodejsFunction(this, 'WebhookFunction', {
            entry: 'lambda/webhook.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(10),
            environment: { ALLOWED_NUMBERS: process.env.ALLOWED_NUMBERS! },
        });

        //Create dead letter queue and main queue for the Lambda Function
        const deadLetterQueue = new Queue(this, 'ScoresDeadLetterQueue', { retentionPeriod: cdk.Duration.days(7), });

        const scoresQueue = new Queue(this, 'ScoresQueue', { visibilityTimeout: cdk.Duration.seconds(60), deadLetterQueue: { queue: deadLetterQueue, maxReceiveCount: 3 }, });

        const scoresTable = new Table(this, 'ScoresTable', {
            partitionKey: { name: 'player', type: AttributeType.STRING },
            sortKey: { name: 'gameKey', type: AttributeType.STRING },
            billingMode: BillingMode.PAY_PER_REQUEST,
            removalPolicy: cdk.RemovalPolicy.RETAIN, // Retain the table when the stack is deleted
        });

        const parser = new NodejsFunction(this, 'ParserFunction', {
            entry: 'lambda/parser/handler.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(30),
            environment: { TABLE_NAME: scoresTable.tableName, PHONE_NUMBER_ID: process.env.PHONE_NUMBER_ID! },
        });

        scoresTable.grantWriteData(parser);
        appSecret.grantRead(webhook);
        verifyToken.grantRead(webhook);
        whatsappToken.grantRead(parser);

        parser.addEventSource(new SqsEventSource(scoresQueue, {
            batchSize: 10,
            reportBatchItemFailures: true,
        }));

        // Create web addresses for the Lambda Function
        const url = webhook.addFunctionUrl({
            authType: FunctionUrlAuthType.NONE
        });

        scoresQueue.grantSendMessages(webhook);
        webhook.addEnvironment('QUEUE_URL', scoresQueue.queueUrl);

        // Print the address after deploying
        new cdk.CfnOutput(this, 'WebhookUrl', {
            value: url.url,
        })
    }
}