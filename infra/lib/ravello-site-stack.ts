import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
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
    const hostedZoneId = this.node.tryGetContext('hostedZoneId') as string | undefined;
    const tunerBucketName = this.node.tryGetContext('tunerBucketName') as string | undefined;
    if (!hostedZoneId || !tunerBucketName) {
      throw new Error('Set hostedZoneId and tunerBucketName CDK context values before deploying.');
    }
    const hostedZone = route53.HostedZone.fromHostedZoneAttributes(this, 'RavelloHostedZone', {
      hostedZoneId,
      zoneName: 'ravello.rocks',
    });
    const certificate = new acm.Certificate(this, 'RavelloCertificate', {
      domainName: 'ravello.rocks',
      subjectAlternativeNames: ['www.ravello.rocks'],
      validation: acm.CertificateValidation.fromDns(hostedZone),
    });

    const siteBucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: false,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    const tunerBucket = s3.Bucket.fromBucketName(this, 'TunerBucket', tunerBucketName);
    const tunerOrigin = origins.S3BucketOrigin.withOriginAccessControl(tunerBucket);
    const tunerRewrite = new cloudfront.Function(this, 'TunerRewrite', {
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
    });

    const techBlogRewrite = new cloudfront.Function(this, 'TechBlogRewrite', {
      code: cloudfront.FunctionCode.fromInline(`
        function handler(event) {
          var request = event.request;
          var uri = request.uri;
          if (uri === '/tech-blog' || uri.indexOf('/tech-blog/') === 0) {
            var destination = '/tech' + uri.slice('/tech-blog'.length);
            var query = Object.keys(request.querystring).map(function(key) {
              var item = request.querystring[key];
              return (item.multiValue || [item]).map(function(v) { return encodeURIComponent(key) + '=' + encodeURIComponent(v.value); }).join('&');
            }).join('&');
            return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: destination + (query ? '?' + query : '') } } };
          }
          if (uri === '/tech' || (uri.indexOf('/tech/') === 0 && uri.slice(-1) !== '/' && uri.split('/').pop().indexOf('.') === -1)) {
            return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: uri + '/' } } };
          }
          if (uri === '/shows' || (uri.indexOf('/shows/') === 0 && uri.slice(-1) !== '/' && uri.split('/').pop().indexOf('.') === -1)) {
            return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: uri + '/' } } };
          }
          if (uri.indexOf('/shows/') === 0 && uri.slice(-1) === '/') {
            request.uri = uri + 'index.html';
          }
          if (uri.indexOf('/tech/') === 0 && uri.slice(-1) === '/') {
            request.uri = uri + 'index.html';
          }
          return request;
        }
      `),
    });

    const distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
      domainNames: ['ravello.rocks', 'www.ravello.rocks'],
      certificate,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
        functionAssociations: [{
          function: techBlogRewrite,
          eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
        }],
      },
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: cdk.Duration.minutes(5) },
        { httpStatus: 404, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: cdk.Duration.minutes(5) },
      ],
      comment: 'Ravello static artist site',
      additionalBehaviors: {
        '/tuner': {
          origin: tunerOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          compress: true,
          functionAssociations: [{
            function: tunerRewrite,
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          }],
        },
        '/tuner/*': {
          origin: tunerOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          compress: true,
          functionAssociations: [{
            function: tunerRewrite,
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          }],
        },
      },
    });

    new route53.TxtRecord(this, 'GoogleSiteVerification', {
      zone: hostedZone,
      values: ['google-site-verification=-f_C18pDTz3A4qdbQvYIw3pPBjXvmX7_G-5bfKFd2ZA'],
    });

    new route53.ARecord(this, 'RavelloARecord', {
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution)),
      deleteExisting: true,
    });
    new route53.AaaaRecord(this, 'RavelloAaaaRecord', {
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution)),
      deleteExisting: true,
    });
    new route53.CnameRecord(this, 'RavelloWwwRecord', {
      zone: hostedZone,
      recordName: 'www',
      domainName: distribution.distributionDomainName,
      deleteExisting: true,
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

    const techBlogRole = new iam.Role(this, 'TechBlogGitHubDeployRole', {
      roleName: 'TechBlogGitHubDeployRole',
      description: 'Publish only the tech blog prefix from the tech-blog main branch',
      assumedBy: new iam.WebIdentityPrincipal(provider.openIdConnectProviderArn, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          'token.actions.githubusercontent.com:sub': [
            'repo:cdimascio/tech-blog:ref:refs/heads/main',
            'repo:cdimascio@4706618/tech-blog@1498604587:ref:refs/heads/main',
          ],
        },
      }),
    });
    techBlogRole.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:GetBucketLocation'],
      resources: [siteBucket.bucketArn],
    }));
    techBlogRole.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:ListBucket'],
      resources: [siteBucket.bucketArn],
      conditions: { StringLike: { 's3:prefix': ['tech', 'tech/*', 'tech-blog', 'tech-blog/*'] } },
    }));
    techBlogRole.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:PutObject', 's3:DeleteObject'],
      resources: [siteBucket.arnForObjects('tech/*'), siteBucket.arnForObjects('tech-blog/*')],
    }));
    techBlogRole.addToPolicy(new iam.PolicyStatement({
      actions: ['cloudfront:CreateInvalidation'],
      resources: [`arn:${cdk.Aws.PARTITION}:cloudfront::${cdk.Aws.ACCOUNT_ID}:distribution/${distribution.distributionId}`],
    }));
    new cdk.CfnOutput(this, 'TechBlogGitHubDeployRoleArn', { value: techBlogRole.roleArn });

    new cdk.CfnOutput(this, 'AwsRegion', { value: cdk.Aws.REGION });
    new cdk.CfnOutput(this, 'SiteBucketName', { value: siteBucket.bucketName });
    new cdk.CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new cdk.CfnOutput(this, 'DistributionDomainName', { value: distribution.distributionDomainName });
    new cdk.CfnOutput(this, 'WebsiteUrl', { value: 'https://ravello.rocks' });
    new cdk.CfnOutput(this, 'TunerOriginBucketName', { value: tunerBucketName });
    new cdk.CfnOutput(this, 'GitHubDeployRoleArn', { value: deployRole.roleArn });
    new cdk.CfnOutput(this, 'DistributionArn', {
      value: `arn:${cdk.Aws.PARTITION}:cloudfront::${cdk.Aws.ACCOUNT_ID}:distribution/${distribution.distributionId}`,
    });
  }
}
