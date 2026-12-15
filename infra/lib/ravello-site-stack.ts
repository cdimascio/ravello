import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';

export class RavelloSiteStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const owner = 'cdimascio';
    const repository = 'ravello';
    const ownerId = '4706618';
    const repositoryId = '1495780568';
    const branch = 'main';
    const trustSubject = `repo:${owner}@${ownerId}/${repository}@${repositoryId}:ref:refs/heads/${branch}`;

    const siteBucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: false,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // Optional: serve the Stringline tuner (separate repo/bucket) at /tuner/*.
    // Deploy with: cdk deploy -c tunerBucketName=<tuner bucket>
    // The tuner stack must grant this distribution read access to its bucket
    // (see guitar-tuner-web infra README / ravelloDistributionArn context).
    const tunerBucketName = this.node.tryGetContext('tunerBucketName') as string | undefined;
    const tunerRewrite = tunerBucketName ? new cloudfront.Function(this, 'TunerRewrite', {
      code: cloudfront.FunctionCode.fromInline(`
        function handler(event) {
          var request = event.request;
          var uri = request.uri;
          if (uri === '/tuner' || uri === '/tuner/') {
            request.uri = '/index.html';
          } else if (uri.indexOf('/tuner/') === 0) {
            var rest = uri.slice('/tuner'.length);
            // SPA fallback: extensionless paths are client routes.
            request.uri = rest.indexOf('.') === -1 ? '/index.html' : rest;
          }
          return request;
        }
      `),
    }) : undefined;

    const distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
      },
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: cdk.Duration.minutes(5) },
        { httpStatus: 404, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: cdk.Duration.minutes(5) },
      ],
      comment: 'Ravello static artist site',
      additionalBehaviors: tunerBucketName ? {
        '/tuner': {
          origin: origins.S3BucketOrigin.withOriginAccessControl(
            s3.Bucket.fromBucketName(this, 'TunerBucket', tunerBucketName)),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          compress: true,
          functionAssociations: [{
            function: tunerRewrite!,
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          }],
        },
        '/tuner/*': {
          origin: origins.S3BucketOrigin.withOriginAccessControl(
            s3.Bucket.fromBucketName(this, 'TunerBucketWildcard', tunerBucketName)),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          compress: true,
          functionAssociations: [{
            function: tunerRewrite!,
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          }],
        },
      } : undefined,
    });

    const oidcArn = this.node.tryGetContext('githubOidcProviderArn') as string | undefined;
    const provider = oidcArn
      ? iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(this, 'GitHubOidcProvider', oidcArn)
      : new iam.OpenIdConnectProvider(this, 'GitHubOidcProvider', {
        url: 'https://token.actions.githubusercontent.com',
        clientIds: ['sts.amazonaws.com'],
      });

    const deployRole = new iam.Role(this, 'GitHubDeployRole', {
      roleName: 'RavelloGitHubDeployRole',
      description: 'GitHub Actions can publish Ravello assets from the main branch only',
      assumedBy: new iam.WebIdentityPrincipal(provider.openIdConnectProviderArn, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          'token.actions.githubusercontent.com:sub': trustSubject,
        },
      }),
    });

    deployRole.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:ListBucket', 's3:GetBucketLocation'],
      resources: [siteBucket.bucketArn],
    }));
    deployRole.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:PutObject', 's3:DeleteObject'],
      resources: [siteBucket.arnForObjects('*')],
    }));
    deployRole.addToPolicy(new iam.PolicyStatement({
      actions: ['cloudfront:CreateInvalidation'],
      resources: [`arn:${cdk.Aws.PARTITION}:cloudfront::${cdk.Aws.ACCOUNT_ID}:distribution/${distribution.distributionId}`],
    }));

    new cdk.CfnOutput(this, 'AwsRegion', { value: cdk.Aws.REGION });
    new cdk.CfnOutput(this, 'SiteBucketName', { value: siteBucket.bucketName });
    new cdk.CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new cdk.CfnOutput(this, 'DistributionDomainName', { value: distribution.distributionDomainName });
    new cdk.CfnOutput(this, 'GitHubDeployRoleArn', { value: deployRole.roleArn });
    new cdk.CfnOutput(this, 'DistributionArn', {
      value: `arn:${cdk.Aws.PARTITION}:cloudfront::${cdk.Aws.ACCOUNT_ID}:distribution/${distribution.distributionId}`,
    });
  }
}
