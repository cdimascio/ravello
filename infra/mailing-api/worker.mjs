import { renderNewsletter } from './newsletter-template.mjs';
import { DynamoDBClient, GetItemCommand, PutItemCommand, UpdateItemCommand, DeleteItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb';
import { SQSClient, SendMessageCommand, SendMessageBatchCommand } from '@aws-sdk/client-sqs';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { createHash } from 'node:crypto';
const db = new DynamoDBClient({}), sqs = new SQSClient({}), ses = new SESv2Client({});
const table = process.env.TABLE_NAME, campaigns = process.env.CAMPAIGN_TABLE, queue = process.env.QUEUE_URL;
const key = id => ({ id: { S: id } });
const enqueue = message => sqs.send(new SendMessageCommand({ QueueUrl: queue, MessageBody: JSON.stringify(message) }));
async function increment(id, field) {
  await db.send(new UpdateItemCommand({ TableName: campaigns, Key: key('campaign#' + id),
    UpdateExpression: 'ADD #field :one', ExpressionAttributeNames: { '#field': field }, ExpressionAttributeValues: { ':one': { N: '1' } } }));
}
async function processMessage(message) {
  const { id } = message;
  const result = await db.send(new GetItemCommand({ TableName: campaigns, Key: key('campaign#' + id), ConsistentRead: true }));
  if (!result.Item) throw Error('Campaign missing');
  if (message.type === 'fanout') {
    const page = await db.send(new ScanCommand({ TableName: table, Limit: 25, ExclusiveStartKey: message.cursor,
      FilterExpression: 'attribute_not_exists(suppressed)' }));
    const entries = (page.Items || []).map((item, i) => ({ Id: String(i),
      MessageBody: JSON.stringify({ type: 'deliver', id, email: item.email.S }) }));
    for (let i = 0; i < entries.length; i += 10) {
      const batch = await sqs.send(new SendMessageBatchCommand({ QueueUrl: queue, Entries: entries.slice(i, i + 10) }));
      if (batch.Failed?.length) throw Error('Queue batch failed');
    }
    if (page.LastEvaluatedKey) await enqueue({ type: 'fanout', id, cursor: page.LastEvaluatedKey });
    else await db.send(new UpdateItemCommand({ TableName: campaigns, Key: key('campaign#' + id),
      UpdateExpression: 'SET #s = :s', ExpressionAttributeNames: { '#s': 'status' }, ExpressionAttributeValues: { ':s': { S: 'dispatched' } } }));
    return;
  }
  if (message.type !== 'deliver') throw Error('Unknown message');
  const email = message.email;
  const subscriber = await db.send(new GetItemCommand({ TableName: table, Key: { email: { S: email } }, ConsistentRead: true }));
  if (!subscriber.Item || subscriber.Item.suppressed || !subscriber.Item.token) return;
  const deliveryId = 'delivery#' + id + '#' + createHash('sha256').update(email).digest('hex');
  try {
    await db.send(new PutItemCommand({ TableName: campaigns, Item: { ...key(deliveryId), kind: { S: 'delivery#' + id }, createdAt: { S: new Date().toISOString() }, email: { S: email }, status: { S: 'sending' } },
      ConditionExpression: 'attribute_not_exists(id)' }));
  } catch (error) { if (error.name === 'ConditionalCheckFailedException') return; throw error; }
  const campaign = result.Item;
  const unsubscribe = 'https://ravello.rocks/unsubscribe.html#' + new URLSearchParams({ email, token: subscriber.Item.token.S });
  try {
    const sent = await ses.send(new SendEmailCommand({
      FromEmailAddress: 'Ravello <newsletter@ravello.rocks>', ReplyToAddresses: ['ravello.rocks@gmail.com'],
      Destination: { ToAddresses: [email] }, ConfigurationSetName: process.env.CONFIG_SET,
      Content: { Simple: { Subject: { Data: campaign.subject.S, Charset: 'UTF-8' },
        Body: { Text: { Data: campaign.body.S + '\n\n' + campaign.address.S + '\nUnsubscribe: ' + unsubscribe, Charset: 'UTF-8' },
          Html: { Data: renderNewsletter({ subject: campaign.subject.S, body: campaign.body.S, address: campaign.address.S, unsubscribe }), Charset: 'UTF-8' } } } },
    }));
    await db.send(new UpdateItemCommand({ TableName: campaigns, Key: key(deliveryId),
      UpdateExpression: 'SET #s = :s, messageId = :m', ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':s': { S: 'accepted' }, ':m': { S: sent.MessageId || '' } } }));
    await increment(id, 'acceptedCount');
  } catch (error) {
    if (error.name === 'TooManyRequestsException' || error.name === 'ThrottlingException') {
      await db.send(new DeleteItemCommand({ TableName: campaigns, Key: key(deliveryId) }));
      throw error;
    }
    // An ambiguous network failure might have been accepted by SES. Never retry automatically.
    await db.send(new UpdateItemCommand({ TableName: campaigns, Key: key(deliveryId),
      UpdateExpression: 'SET #s = :s, errorName = :e', ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':s': { S: 'review' }, ':e': { S: error.name || 'UnknownError' } } }));
    await increment(id, 'reviewCount');
  }
  await new Promise(resolve => setTimeout(resolve, 1100));
}
export async function handler(event) {
  for (const record of event.Records || []) await processMessage(JSON.parse(record.body));
}
