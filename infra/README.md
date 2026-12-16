# AWS hosting setup

The site is a static React build served from a private S3 bucket through CloudFront. The deployment role is restricted to GitHub Actions from the immutable `cdimascio/ravello` repository identity on `main`. The show calendar and `/api/shows.json` feed do not need a database or always-running server.

## Local AWS profile

List configured profiles, then verify the actual AWS account for the profile you intend to use. Profile names are local labels, so check the returned account number:

```sh
aws configure list-profiles
aws sts get-caller-identity --profile cdimascio-aws
```

Use the profile that returns account `128514618271`. If its IAM Identity Center session has expired, run `aws sso login --profile cdimascio-aws` and verify again.

## First-time stack deployment

From this directory:

```sh
npm ci
AWS_PROFILE=cdimascio-aws npx cdk bootstrap aws://128514618271/us-east-1
AWS_PROFILE=cdimascio-aws npx cdk deploy -c githubOidcProviderArn=arn:aws:iam::128514618271:oidc-provider/token.actions.githubusercontent.com
```

The tuner stack already created the GitHub OIDC provider in the same AWS account, so pass its provider ARN to reuse it. If you deploy to a different account, omit the context option and this stack will create a provider.

Copy the stack outputs into GitHub **Settings → Secrets and variables → Actions → Variables**:

| Repository variable | CDK output |
| --- | --- |
| `AWS_REGION` | `AwsRegion` |
| `AWS_ROLE_ARN` | `GitHubDeployRoleArn` |
| `SITE_BUCKET_NAME` | `SiteBucketName` |
| `CLOUDFRONT_DISTRIBUTION_ID` | `DistributionId` |

The `DistributionDomainName` output is the initial site URL. Add `ravello.rocks` only after the new site is reviewed; keep Bandzoogle DNS unchanged until then.

## Serving the tuner at /tuner/

The Stringline tuner lives in `cdimascio/guitar-tuner-web` with its own bucket.
To serve it at `ravello.rocks/tuner/` from this distribution:

1. Deploy this stack with the tuner bucket name:
   `AWS_PROFILE=cdimascio-aws npx cdk deploy -c githubOidcProviderArn=<arn> -c tunerBucketName=<tuner SiteBucketName output>`
2. Copy this stack's `DistributionArn` output and deploy the tuner stack with
   `-c ravelloDistributionArn=<DistributionArn>` so its bucket policy grants
   this distribution (OAC) read access.
3. The tuner must be built with Vite `base: '/tuner/'` so asset URLs resolve
   under the path. A CloudFront Function strips the `/tuner` prefix before
   hitting the tuner bucket and falls back to its `index.html` for
   extensionless (client-route) paths.
