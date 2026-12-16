import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as api from 'aws-cdk-lib/aws-apigatewayv2';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as authorizers from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import * as path from 'path';
import * as ses from 'aws-cdk-lib/aws-ses';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as sources from 'aws-cdk-lib/aws-lambda-event-sources';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as iam from 'aws-cdk-lib/aws-iam';

export class MailingStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);
    const table = new dynamodb.Table(this, 'Subscribers', {
      partitionKey: { name: 'email', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    const zone = route53.HostedZone.fromHostedZoneAttributes(this, 'MailZone', {
      hostedZoneId: this.node.tryGetContext('hostedZoneId'), zoneName: 'ravello.rocks',
    });
    const sender = new ses.EmailIdentity(this, 'Sender', { identity: ses.Identity.publicHostedZone(zone), mailFromDomain: 'bounce.ravello.rocks', feedbackForwarding: false });
    new route53.TxtRecord(this, 'Dmarc', { zone, recordName: '_dmarc', values: ['v=DMARC1; p=none'] });
    const feedbackTopic = new sns.Topic(this, 'Feedback');
    const configSet = new ses.ConfigurationSet(this, 'NewsletterConfig', { configurationSetName: 'ravello-newsletters' });
    configSet.addEventDestination('FeedbackEvents', {
      destination: ses.EventDestination.snsTopic(feedbackTopic),
      events: [ses.EmailSendingEvent.BOUNCE, ses.EmailSendingEvent.COMPLAINT],
    });
    const campaigns = new dynamodb.Table(this, 'Campaigns', {
      partitionKey: { name: 'id', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    campaigns.addGlobalSecondaryIndex({ indexName: 'by-kind-date', partitionKey: { name: 'kind', type: dynamodb.AttributeType.STRING }, sortKey: { name: 'createdAt', type: dynamodb.AttributeType.STRING } });
    const dead = new sqs.Queue(this, 'DeliveryDeadLetter', { retentionPeriod: cdk.Duration.days(14) });
    const queue = new sqs.Queue(this, 'DeliveryQueue', {
      visibilityTimeout: cdk.Duration.minutes(6),
      deadLetterQueue: { queue: dead, maxReceiveCount: 5 },
    });
    const worker = new lambda.Function(this, 'DeliveryWorker', {
      runtime: lambda.Runtime.NODEJS_22_X, handler: 'worker.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../mailing-api')),
      environment: { TABLE_NAME: table.tableName, CAMPAIGN_TABLE: campaigns.tableName,
        QUEUE_URL: queue.queueUrl, CONFIG_SET: configSet.configurationSetName },
      timeout: cdk.Duration.seconds(60), memorySize: 256, reservedConcurrentExecutions: 1,
    });
    worker.addEventSource(new sources.SqsEventSource(queue, { batchSize: 1 }));
    table.grantReadData(worker);
    campaigns.grantReadWriteData(worker);
    queue.grantSendMessages(worker);
    sender.grantSendEmail(worker);
    const configurationSetArn = cdk.Stack.of(this).formatArn({
      service: 'ses', resource: 'configuration-set', resourceName: configSet.configurationSetName,
      arnFormat: cdk.ArnFormat.SLASH_RESOURCE_NAME,
    });
    const configurationSetSend = new iam.PolicyStatement({ actions: ['ses:SendEmail'], resources: [configurationSetArn] });
    worker.addToRolePolicy(configurationSetSend);
    const feedback = new lambda.Function(this, 'FeedbackHandler', {
      runtime: lambda.Runtime.NODEJS_22_X, handler: 'feedback.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../mailing-api')),
      environment: { TABLE_NAME: table.tableName }, timeout: cdk.Duration.seconds(15),
    });
    table.grantWriteData(feedback);
    feedbackTopic.addSubscription(new subscriptions.LambdaSubscription(feedback));
    const pool = new cognito.UserPool(this, 'Admins', {
      selfSignUpEnabled: false,
      signInAliases: { username: true },
      passwordPolicy: { minLength: 12, requireDigits: true, requireLowercase: true, requireUppercase: true, requireSymbols: true },
      accountRecovery: cognito.AccountRecovery.NONE,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    const domain = pool.addDomain('Domain', { cognitoDomain: { domainPrefix: 'ravello-mail-' + cdk.Aws.ACCOUNT_ID } });
    const client = pool.addClient('Web', {
      generateSecret: false,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID],
        callbackUrls: ['https://ravello.rocks/cmd-mailing.html'],
        logoutUrls: ['https://ravello.rocks/cmd-mailing.html'],
      },
      preventUserExistenceErrors: true,
    });
    const fn = new lambda.Function(this, 'Handler', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../mailing-api')),
      environment: { TABLE_NAME: table.tableName, CAMPAIGN_TABLE: campaigns.tableName, QUEUE_URL: queue.queueUrl, CONFIG_SET: configSet.configurationSetName },
      timeout: cdk.Duration.seconds(10),
      memorySize: 256,
    });
    sender.grantSendEmail(fn);
    fn.addToRolePolicy(configurationSetSend);
    fn.addToRolePolicy(new iam.PolicyStatement({ actions: ['ses:GetAccount'], resources: ['*'] }));
    fn.addToRolePolicy(new iam.PolicyStatement({ actions: ['ses:GetEmailIdentity'], resources: [sender.emailIdentityArn] }));
    table.grantReadWriteData(fn);
    campaigns.grantReadWriteData(fn);
    queue.grantSendMessages(fn);
    const http = new api.HttpApi(this, 'Api', {
      corsPreflight: {
        allowOrigins: ['https://ravello.rocks'],
        allowMethods: [api.CorsHttpMethod.GET, api.CorsHttpMethod.POST, api.CorsHttpMethod.PUT, api.CorsHttpMethod.DELETE, api.CorsHttpMethod.OPTIONS],
        allowHeaders: ['authorization', 'content-type'],
      },
    });
    const auth = new authorizers.HttpJwtAuthorizer('AdminJwt', 'https://cognito-idp.' + cdk.Aws.REGION + '.amazonaws.com/' + pool.userPoolId, {
      jwtAudience: [client.userPoolClientId],
    });
    const integration = new integrations.HttpLambdaIntegration('MailApi', fn);
    for (const route of ['subscribe', 'unsubscribe']) {
      http.addRoutes({ path: '/' + route, methods: [api.HttpMethod.POST], integration });
    }
    http.addRoutes({ path: '/subscribers', methods: [api.HttpMethod.GET, api.HttpMethod.POST, api.HttpMethod.PUT, api.HttpMethod.DELETE], integration, authorizer: auth });
    http.addRoutes({ path: '/campaigns', methods: [api.HttpMethod.GET, api.HttpMethod.POST], integration, authorizer: auth });
    http.addRoutes({ path: '/drafts', methods: [api.HttpMethod.GET, api.HttpMethod.POST], integration, authorizer: auth });
    http.addRoutes({ path: '/test-email', methods: [api.HttpMethod.POST], integration, authorizer: auth });
    http.addRoutes({ path: '/campaigns/{id}/recipients', methods: [api.HttpMethod.GET], integration, authorizer: auth });
    const stage = http.defaultStage?.node.defaultChild as api.CfnStage | undefined;
    if (stage) stage.addPropertyOverride('DefaultRouteSettings', { ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 });
    new cdk.CfnOutput(this, 'ApiUrl', { value: http.apiEndpoint });
    new cdk.CfnOutput(this, 'ClientId', { value: client.userPoolClientId });
    new cdk.CfnOutput(this, 'AuthDomain', { value: domain.baseUrl() });
    new cdk.CfnOutput(this, 'UserPoolId', { value: pool.userPoolId });
  }
}
