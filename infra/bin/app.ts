#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { RavelloSiteStack } from '../lib/ravello-site-stack';
import { MailingStack } from '../lib/mailing-stack';

const app = new cdk.App();
new RavelloSiteStack(app, 'RavelloSiteStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
  },
  description: 'Ravello website and guitar tuner on one CloudFront distribution with restricted GitHub Actions deployment roles',
});

new MailingStack(app, 'RavelloMailingStack', { env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION || 'us-east-1' } });
