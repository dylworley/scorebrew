import * as cdk from 'aws-cdk-lib';
import { FunctionUrlAuthType, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Construct } from 'constructs';
import { Queue } from 'aws-cdk-lib/aws-sqs';
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import { AttributeType, BillingMode, ProjectionType, Table } from 'aws-cdk-lib/aws-dynamodb';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';
import { Alarm, ComparisonOperator, TreatMissingData } from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import { Topic } from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { AccountRecovery, FeaturePlan, Mfa, UserPool, UserPoolOperation } from 'aws-cdk-lib/aws-cognito'
import { HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';

export class InfraStack extends cdk.Stack {
    constructor(scope: Construct, id: string) {
        super(scope, id);
        for (const name of ['PHONE_NUMBER_ID', 'ALERT_EMAIL']) {
            if (!process.env[name]) throw new Error(`${name} is missing from .env`);
        }

        const appSecret = StringParameter.fromSecureStringParameterAttributes(this, 'AppSecretParam', { parameterName: '/scoretrack/app-secret' });
        const verifyToken = StringParameter.fromSecureStringParameterAttributes(this, 'VerifyTokenParam', { parameterName: '/scoretrack/verify-token' });
        const whatsappToken = StringParameter.fromSecureStringParameterAttributes(this, 'WhatsappTokenParam', { parameterName: '/scoretrack/whatsapp-token' });

        // Counts messages per phone number; rows expire by themselves
        const rateLimitTable = new Table(this, 'RateLimitTable', {
            partitionKey: { name: 'id', type: AttributeType.STRING },
            billingMode: BillingMode.PAY_PER_REQUEST,
            timeToLiveAttribute: 'expiresAt',
            removalPolicy: cdk.RemovalPolicy.DESTROY,
        });

        // Create a Lambda Function
        const webhook = new NodejsFunction(this, 'WebhookFunction', {
            entry: 'lambda/webhook.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(10),
            environment: { RATE_TABLE: rateLimitTable.tableName },
            logGroup: new LogGroup(this, 'WebhookLogs', { retention: RetentionDays.ONE_MONTH }),
        });

        //Create dead letter queue and main queue for the Lambda Function
        const deadLetterQueue = new Queue(this, 'ScoresDeadLetterQueue', { retentionPeriod: cdk.Duration.days(7), });

        const scoresQueue = new Queue(this, 'ScoresQueue', { visibilityTimeout: cdk.Duration.seconds(60), deadLetterQueue: { queue: deadLetterQueue, maxReceiveCount: 3 }, });

        const alertTopic = new Topic(this, 'AlertTopic');
        alertTopic.addSubscription(new EmailSubscription(process.env.ALERT_EMAIL!));

        const deadLetterAlarm = new Alarm(this, 'DeadLetterAlarm', {
            metric:
                deadLetterQueue.metricApproximateNumberOfMessagesVisible({ period: cdk.Duration.minutes(5) }),
            threshold: 1,
            evaluationPeriods: 1,
            comparisonOperator:
                ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
            treatMissingData: TreatMissingData.NOT_BREACHING,
        });
        deadLetterAlarm.addAlarmAction(new SnsAction(alertTopic));


        const scoresTable = new Table(this, 'ScoresTable', {
            partitionKey: { name: 'player', type: AttributeType.STRING },
            sortKey: { name: 'gameKey', type: AttributeType.STRING },
            billingMode: BillingMode.PAY_PER_REQUEST,
            removalPolicy: cdk.RemovalPolicy.RETAIN, // Retain the table when the stack is deleted
            pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
        });

        scoresTable.addGlobalSecondaryIndex({
            indexName: 'game-index',
            partitionKey: { name: 'gameKey', type: AttributeType.STRING },
            sortKey: { name: 'score', type: AttributeType.NUMBER },
            projectionType: ProjectionType.INCLUDE,
            nonKeyAttributes: ['solved', 'hardMode', 'grid', 'sentAt'],
        });

        const usersTable = new Table(this, 'UsersTable', {
            partitionKey: { name: 'userId', type: AttributeType.STRING },
            billingMode: BillingMode.PAY_PER_REQUEST,
            removalPolicy: cdk.RemovalPolicy.RETAIN,
            pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
        });

        usersTable.addGlobalSecondaryIndex({
            indexName: 'phone-index',
            partitionKey: { name: 'phone', type: AttributeType.STRING },
        });

        const userPool = new UserPool(this, 'UserPool', {
            featurePlan: FeaturePlan.LITE,
            selfSignUpEnabled: true,
            signInAliases: { username: true, preferredUsername: true, email: true, phone: true },
            signInCaseSensitive: false,
            standardAttributes: {
                email: { required: true, mutable: true },
                fullname: { required: true, mutable: true }
            },
            autoVerify: { email: true },
            keepOriginal: { email: true },
            passwordPolicy: { minLength: 10 },
            mfa: Mfa.OPTIONAL,
            mfaSecondFactor: { sms: false, otp: true },
            enableSmsRole: false,
            accountRecovery: AccountRecovery.EMAIL_ONLY,
            removalPolicy: cdk.RemovalPolicy.RETAIN,
        });

        const webClient = userPool.addClient('WebClient', {
            authFlows: { userSrp: true, adminUserPassword: true },
            preventUserExistenceErrors: true,
            refreshTokenValidity: cdk.Duration.days(30),
        });

        const postConfirmation = new NodejsFunction(this, 'PostConfirmationFunction', {
            entry: 'lambda/post-confirmation.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(5),
            environment: { TABLE_NAME: usersTable.tableName },
            logGroup: new LogGroup(this, 'PostConfirmationLogs', { retention: RetentionDays.ONE_MONTH }),
        });

        usersTable.grantWriteData(postConfirmation);
        userPool.addTrigger(UserPoolOperation.POST_CONFIRMATION, postConfirmation);

        const me = new NodejsFunction(this, 'MeFunction', {
            entry: 'lambda/api/me.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(5),
            environment: { TABLE_NAME: usersTable.tableName },
            logGroup: new LogGroup(this, 'MeLogs', { retention: RetentionDays.ONE_MONTH }),
        });
        usersTable.grantReadData(me);

        const api = new HttpApi(this, 'Api', {
            createDefaultStage: false
        });
        const stage = api.addStage('DefaultStage', {
            stageName: '$default',
            autoDeploy: true,
            throttle: { rateLimit: 10, burstLimit: 20 },
        });

        const authorizer = new HttpUserPoolAuthorizer('Authorizer',
            userPool, {
            userPoolClients: [webClient]
        });
        api.addRoutes({
            path: '/me',
            methods: [HttpMethod.GET],
            integration: new HttpLambdaIntegration('MeIntegration', me),
            authorizer,
        });

        const linkCodesTable = new Table(this, 'LinkCodesTable', {
            partitionKey: { name: 'code', type: AttributeType.STRING },
            billingMode: BillingMode.PAY_PER_REQUEST,
            timeToLiveAttribute: 'expiresAt',
            removalPolicy: cdk.RemovalPolicy.DESTROY,
        });

        const linkCode = new NodejsFunction(this, 'LinkCodeFunction', {
            entry: 'lambda/api/link-code.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(5),
            environment: { TABLE_NAME: linkCodesTable.tableName },
            logGroup: new LogGroup(this, 'LinkCodeLogs', { retention: RetentionDays.ONE_MONTH }),
        });
        linkCodesTable.grantWriteData(linkCode);
        api.addRoutes({
            path: '/link-code',
            methods: [HttpMethod.POST],
            integration: new HttpLambdaIntegration('LinkCodeIntegration', linkCode),
            authorizer,
        });

        const setUsername = new NodejsFunction(this, 'UsernameFunction',
            {
                entry: 'lambda/api/username.ts',
                runtime: Runtime.NODEJS_24_X,
                timeout: cdk.Duration.seconds(5),
                environment: { TABLE_NAME: usersTable.tableName, USER_POOL_ID: userPool.userPoolId },
                logGroup: new LogGroup(this, 'UsernameLogs', { retention: RetentionDays.ONE_MONTH }),
            }
        );
        usersTable.grantWriteData(setUsername);
        userPool.grant(setUsername, 'cognito-idp:AdminUpdateUserAttributes');

        api.addRoutes({
            path: '/username',
            methods: [HttpMethod.PUT],
            integration: new HttpLambdaIntegration('UsernameIntegration', setUsername),
            authorizer,
        });

        const myScores = new NodejsFunction(this, 'ScoresFunction', {
            entry: 'lambda/api/scores.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(5),
            environment: { SCORES_TABLE: scoresTable.tableName },
            logGroup: new LogGroup(this, 'ScoresLogs', { retention: RetentionDays.ONE_MONTH }),
        });
        scoresTable.grantReadData(myScores);

        const leaderboard = new NodejsFunction(this, 'LeaderboardFunction', {
            entry: 'lambda/api/leaderboard.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(5),
            environment: { SCORES_TABLE: scoresTable.tableName, USERS_TABLE: usersTable.tableName },
            logGroup: new LogGroup(this, 'LeaderboardLogs', { retention: RetentionDays.ONE_MONTH }),
        });
        scoresTable.grantReadData(leaderboard);
        usersTable.grantReadData(leaderboard);

        api.addRoutes({
            path: '/scores',
            methods: [HttpMethod.GET],
            integration: new HttpLambdaIntegration('ScoresIntegration', myScores),
            authorizer,
        });
        api.addRoutes({
            path: '/leaderboard/{game}/{puzzle}',
            methods: [HttpMethod.GET],
            integration: new HttpLambdaIntegration('LeaderboardIntegration', leaderboard),
            authorizer,
        });

        const parser = new NodejsFunction(this, 'ParserFunction', {
            entry: 'lambda/parser/handler.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(30),
            environment: {
                TABLE_NAME: scoresTable.tableName,
                PHONE_NUMBER_ID: process.env.PHONE_NUMBER_ID!,
                LINK_CODES_TABLE: linkCodesTable.tableName,
                USERS_TABLE: usersTable.tableName,
                USER_POOL_ID: userPool.userPoolId,
            },
            logGroup: new LogGroup(this, 'ParserLogs', { retention: RetentionDays.ONE_MONTH }),
        });

        scoresTable.grantWriteData(parser);
        linkCodesTable.grantReadWriteData(parser);
        usersTable.grantWriteData(parser);
        usersTable.grantReadData(parser);
        userPool.grant(parser, 'cognito-idp:AdminUpdateUserAttributes');
        appSecret.grantRead(webhook);
        verifyToken.grantRead(webhook);
        whatsappToken.grantRead(parser);

        parser.addEventSource(new SqsEventSource(scoresQueue, {
            batchSize: 10,
            maxConcurrency: 2, // leaves the rest of the account's 10 Lambdas for the website
            reportBatchItemFailures: true,
        }));

        // Create web addresses for the Lambda Function
        const url = webhook.addFunctionUrl({
            authType: FunctionUrlAuthType.NONE
        });

        rateLimitTable.grant(webhook, 'dynamodb:UpdateItem');
        scoresQueue.grantSendMessages(webhook);
        webhook.addEnvironment('QUEUE_URL', scoresQueue.queueUrl);

        // Print the address after deploying
        new cdk.CfnOutput(this, 'WebhookUrl', {
            value: url.url,
        })
        new cdk.CfnOutput(this, 'UserPoolId', {
            value: userPool.userPoolId
        });
        new cdk.CfnOutput(this, 'UserPoolClientId', {
            value: webClient.userPoolClientId
        });
        new cdk.CfnOutput(this, 'ApiUrl', { value: stage.url });
    }
}