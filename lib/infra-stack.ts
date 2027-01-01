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
import { AccountRecovery, ClientAttributes, FeaturePlan, Mfa, UserPool, UserPoolOperation, UserPoolEmail } from 'aws-cdk-lib/aws-cognito'
import { CorsHttpMethod, HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { BlockPublicAccess, Bucket } from 'aws-cdk-lib/aws-s3';
import { Distribution, Function as CloudFrontFunction, FunctionCode, FunctionEventType, FunctionRuntime, ViewerProtocolPolicy } from 'aws-cdk-lib/aws-cloudfront';
import { S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { BucketDeployment, Source } from 'aws-cdk-lib/aws-s3-deployment';
import { existsSync } from 'node:fs';
import { Certificate } from 'aws-cdk-lib/aws-certificatemanager';
import { Policy, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { EmailIdentity, Identity } from 'aws-cdk-lib/aws-ses';
import { codeEmail } from '../lambda/emails';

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

        const mailDomain = process.env.MAIL_DOMAIN;
        if (mailDomain) {
            const identity = new EmailIdentity(this, 'MailIdentity', { identity: Identity.domain(mailDomain) });

            identity.dkimRecords.forEach((record, i) => {
                new cdk.CfnOutput(this, `MailDns${i + 1}`, { value: `${record.name} CNAME ${record.value}` });
            });
        }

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
            email: mailDomain ? UserPoolEmail.withSES({
                fromEmail: `no-reply@${mailDomain}`,
                fromName: 'Scorebrew',
                sesRegion: 'eu-north-1',
                sesVerifiedDomain: mailDomain,
            })
            :undefined,
            userVerification: {
                emailSubject: 'Your Scorebrew code',
                emailBody: codeEmail,
            },
        });

        const webClient = userPool.addClient('WebClient', {
            authFlows: { userSrp: true, adminUserPassword: true },
            preventUserExistenceErrors: true,
            refreshTokenValidity: cdk.Duration.days(30),
            // The website may only change these; usernames and phones go through our own checks
            writeAttributes: new ClientAttributes().withStandardAttributes({ email: true, fullname: true }),
        });

        const postConfirmation = new NodejsFunction(this, 'PostConfirmationFunction', {
            entry: 'lambda/post-confirmation.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(5),
            memorySize: 256, // more memory also means a faster start
            environment: { TABLE_NAME: usersTable.tableName },
            logGroup: new LogGroup(this, 'PostConfirmationLogs', { retention: RetentionDays.ONE_MONTH }),
        });

        usersTable.grantWriteData(postConfirmation);
        if (mailDomain) {
            postConfirmation.addEnvironment('MAIL_FROM', `Scorebrew <no-reply@${mailDomain}>`);
            postConfirmation.addEnvironment('SITE_URL', `https://${process.env.SITE_DOMAIN ?? mailDomain}`);
            // Allowed to send from our domain, and nothing else
            postConfirmation.addToRolePolicy(new PolicyStatement({
                actions: ['ses:SendEmail'],
                resources: [this.formatArn({ service: 'ses', resource: 'identity', resourceName: mailDomain })],
            }));
        }
        userPool.addTrigger(UserPoolOperation.POST_CONFIRMATION, postConfirmation);

        // Refuses a sign up whose email or username is already in use
        const preSignUp = new NodejsFunction(this, 'PreSignUpFunction', {
            entry: 'lambda/pre-sign-up.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(5), // Cognito gives up after 5
            memorySize: 256, // more memory also means a faster start
            logGroup: new LogGroup(this, 'PreSignUpLogs', { retention: RetentionDays.ONE_MONTH }),
        });
        userPool.addTrigger(UserPoolOperation.PRE_SIGN_UP, preSignUp);
        // Not userPool.grant: the pool already depends on this function, so that would be a circle
        preSignUp.role!.attachInlinePolicy(new Policy(this, 'PreSignUpPolicy', {
            statements: [new PolicyStatement({ actions: ['cognito-idp:ListUsers'], resources: [userPool.userPoolArn] })],
        }));

        const me = new NodejsFunction(this, 'MeFunction', {
            entry: 'lambda/api/me.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(5),
            environment: { TABLE_NAME: usersTable.tableName },
            logGroup: new LogGroup(this, 'MeLogs', { retention: RetentionDays.ONE_MONTH }),
        });
        usersTable.grantReadData(me);

        const siteBucket = new Bucket(this, 'SiteBucket', {
            blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
            enforceSSL: true,
            removalPolicy: cdk.RemovalPolicy.DESTROY,
            autoDeleteObjects: true
        });

        // S3 only knows exact file names, so turn /login/ into /login/index.html
        const rewriteUrl = new CloudFrontFunction(this, 'RewriteUrl', {
            runtime: FunctionRuntime.JS_2_0,
            code: FunctionCode.fromInline(`
                function handler(event) {
                    var request = event.request;
                    var uri = request.uri;
                    if (uri.endsWith('/')) {
                        request.uri += 'index.html';
                    } else if (!uri.split('/').pop().includes('.')) {
                        return { statusCode: 301, headers: { location: { value: uri + '/' } } };
                    }
                    return request;
                }
            `),
        });

        // Your own domain, if .env has one. Without it the site keeps the CloudFront address
        const siteDomain = process.env.SITE_DOMAIN;
        const certArn = process.env.SITE_CERT_ARN;
        const customDomain = siteDomain && certArn
            ? { domainNames: [siteDomain], certificate: Certificate.fromCertificateArn(this, 'SiteCert', certArn) }
            : {};

        const distribution = new Distribution(this, 'SiteDistribution', {
            ...customDomain,
            defaultRootObject: 'index.html',
            defaultBehavior: {
                origin: S3BucketOrigin.withOriginAccessControl(siteBucket),
                viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
                functionAssociations: [
                    { function: rewriteUrl, eventType: FunctionEventType.VIEWER_REQUEST },
                ],
            },
            errorResponses: [
                {
                    httpStatus: 403, responseHttpStatus: 404, responsePagePath: '/404.html'
                },
            ],
        });

        // Uploads web/out, then tells CloudFront to drop its old copies
        if (existsSync('web/out/index.html')) {
            new BucketDeployment(this, 'SiteDeployment', {
                sources: [Source.asset('web/out')],
                destinationBucket: siteBucket,
                distribution,
                distributionPaths: ['/*'],
            });
        } else {
            cdk.Annotations.of(this).addWarningV2('site:missing', 'web/out is missing, so the website was not uploaded. Run: pnpm --filter web build');
        }

        const api = new HttpApi(this, 'Api', {
            createDefaultStage: false,
            // Browsers only let these sites call the API
            corsPreflight: {
                allowOrigins: [
                    'http://localhost:3000',
                    `https://${distribution.distributionDomainName}`,
                    ...(siteDomain ? [`https://${siteDomain}`] : []),
                ],
                allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.PUT, CorsHttpMethod.DELETE],
                allowHeaders: ['authorization', 'content-type'],
                maxAge: cdk.Duration.days(1),
            },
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

        const board = new NodejsFunction(this, 'BoardFunction', {
            entry: 'lambda/api/board.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(10),
            environment: { SCORES_TABLE: scoresTable.tableName, USERS_TABLE: usersTable.tableName },
            logGroup: new LogGroup(this, 'BoardLogs', { retention: RetentionDays.ONE_MONTH }),
        });
        scoresTable.grantReadData(board);
        usersTable.grantReadData(board);
        api.addRoutes({
            path: '/board',
            methods: [HttpMethod.GET],
            integration: new HttpLambdaIntegration('BoardIntegration', board),
            authorizer,
        });

        const deleteAccount = new NodejsFunction(this, 'DeleteAccountFunction', {
            entry: 'lambda/api/delete-account.ts',
            runtime: Runtime.NODEJS_24_X,
            timeout: cdk.Duration.seconds(15),
            environment: {
                SCORES_TABLE: scoresTable.tableName,
                USERS_TABLE: usersTable.tableName,
                USER_POOL_ID: userPool.userPoolId,
            },
            logGroup: new LogGroup(this, 'DeleteAccountLogs', { retention: RetentionDays.ONE_MONTH }),
        });
        scoresTable.grantReadWriteData(deleteAccount);
        usersTable.grantReadWriteData(deleteAccount);
        userPool.grant(deleteAccount, 'cognito-idp:AdminDeleteUser');
        api.addRoutes({
            path: '/account',
            methods: [HttpMethod.DELETE],
            integration: new HttpLambdaIntegration('DeleteAccountIntegration', deleteAccount),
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
        userPool.grant(parser, 'cognito-idp:AdminUpdateUserAttributes', 'cognito-idp:AdminDeleteUserAttributes');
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
        new cdk.CfnOutput(this, 'SiteUrl', { value: `https://${distribution.distributionDomainName}` });
    }
}