# AWS hosting setup

The artist site and guitar tuner use one CloudFront distribution with two private S3 origins. `ravello.rocks` serves the artist site, and `/tuner` routes to the tuner bucket. Each GitHub repository has its own OIDC deployment role and bucket permissions. The show calendar and `/api/shows.json` feed do not need a database or always-running server.

## Local AWS profile

List configured profiles, then verify the actual AWS account for the profile you intend to use. Profile names are local labels, so check the returned account number:

```sh
aws configure list-profiles
aws sts get-caller-identity --profile cdimascio-aws
```

Use the profile that returns account `128514618271`. If its IAM Identity Center session has expired, run `aws sso login --profile cdimascio-aws` and verify again.

## DNS and deployment

The `ravello.rocks` registration is in AWS. Its Route 53 hosted zone is `Z01626543JBTWN6K1D0EL`, and the registrar now delegates to the four Route 53 nameservers. Before delegation, the zone was seeded with the old Bandzoogle apex IPv4/IPv6 and `www` alias. CDK creates and validates the us-east-1 ACM certificate, then points the apex and `www` to CloudFront.

From this directory, pass the hosted zone ID and existing tuner bucket name:

```sh
npm ci
AWS_PROFILE=cdimascio-aws npx cdk bootstrap aws://128514618271/us-east-1
AWS_PROFILE=cdimascio-aws npx cdk deploy \
  -c githubOidcProviderArn=arn:aws:iam::128514618271:oidc-provider/token.actions.githubusercontent.com \
  -c hostedZoneId=Z01626543JBTWN6K1D0EL \
  -c tunerBucketName=stringlinesitestack-sitebucket397a1860-b9pqlnkpa5jg
```

The tuner stack already created the GitHub OIDC provider in the same AWS account, so pass its provider ARN to reuse it. If you deploy to a different account, omit the context option and this stack will create a provider.

Copy the stack outputs into GitHub **Settings → Secrets and variables → Actions → Variables**:

| Repository variable | CDK output |
| --- | --- |
| `AWS_REGION` | `AwsRegion` |
| `AWS_ROLE_ARN` | `GitHubDeployRoleArn` |
| `SITE_BUCKET_NAME` | `SiteBucketName` |
| `CLOUDFRONT_DISTRIBUTION_ID` | `DistributionId` |

The public site is `https://ravello.rocks`; the tuner is `https://ravello.rocks/tuner`. The Ravello workflow publishes the artist site to its bucket. The tuner workflow publishes to its own bucket and invalidates the shared distribution.

## Serving the tuner at /tuner/

The Stringline tuner lives in `cdimascio/guitar-tuner-web` and has its own private bucket. Set `tunerBucketName` to that bucket's `SiteBucketName` output when deploying this stack. The distribution routes both `/tuner` and `/tuner/*` to that bucket. The tuner workflow publishes under the `tuner/` prefix in that bucket. The viewer request function in `infra/tuner-request.js` redirects known tuner page aliases to canonical trailing slashes and rewrites each page to its own prefixed `index.html` key. Unknown guides return 404 immediately. Missing static assets use the shared distribution's 403/404 mapping to `/404.html`. When adding a tuner route, update the function's guide list and deploy `RavelloSiteStack` before publishing links in the tuner. The site workflow publishes `robots.txt` separately and does not deploy CDK.

The tuner repository's stack grants the Ravello distribution read access to the bucket and cache invalidation permission to the tuner deployment role. Its Vite base path is `/tuner/`, so scripts, styles, and the favicon load beneath the URL prefix.

## Mailing list

`RavelloMailingStack` provisions the private subscriber table, Lambda, HTTP API and Cognito user pool. Deploy it separately using the same context values as the site stack:

```sh
AWS_PROFILE=cdimascio-aws npx cdk deploy RavelloMailingStack \
  -c hostedZoneId=Z01626543JBTWN6K1D0EL \
  -c tunerBucketName=stringlinesitestack-sitebucket397a1860-b9pqlnkpa5jg \
  -c githubOidcProviderArn=arn:aws:iam::128514618271:oidc-provider/token.actions.githubusercontent.com
```

Set `public/mailing-config.json` to the stack outputs `ApiUrl`, `ClientId`, and `AuthDomain` after a new deployment. The configuration contains public identifiers only. Create administrator users in Cognito. The pool disallows public self-registration. Subscriber signups use single opt-in and exports contain private unsubscribe links.
