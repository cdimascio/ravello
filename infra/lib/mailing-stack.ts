import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as api from 'aws-cdk-lib/aws-apigatewayv2';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as authorizers from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import * as path from 'path';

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
      environment: { TABLE_NAME: table.tableName },
      timeout: cdk.Duration.seconds(10),
      memorySize: 256,
    });
    table.grantReadWriteData(fn);
    const http = new api.HttpApi(this, 'Api', {
      corsPreflight: {
        allowOrigins: ['https://ravello.rocks'],
        allowMethods: [api.CorsHttpMethod.GET, api.CorsHttpMethod.POST, api.CorsHttpMethod.DELETE, api.CorsHttpMethod.OPTIONS],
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
    http.addRoutes({ path: '/subscribers', methods: [api.HttpMethod.GET, api.HttpMethod.POST, api.HttpMethod.DELETE], integration, authorizer: auth });
    const stage = http.defaultStage?.node.defaultChild as api.CfnStage | undefined;
    if (stage) stage.addPropertyOverride('DefaultRouteSettings', { ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 });
    new cdk.CfnOutput(this, 'ApiUrl', { value: http.apiEndpoint });
    new cdk.CfnOutput(this, 'ClientId', { value: client.userPoolClientId });
    new cdk.CfnOutput(this, 'AuthDomain', { value: domain.baseUrl() });
    new cdk.CfnOutput(this, 'UserPoolId', { value: pool.userPoolId });
  }
}
