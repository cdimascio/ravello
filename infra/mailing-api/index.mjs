import { renderNewsletter } from './newsletter-template.mjs';
import { DynamoDBClient, PutItemCommand, DeleteItemCommand, ScanCommand, GetItemCommand, QueryCommand, TransactWriteItemsCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
import { randomBytes } from 'node:crypto';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { SESv2Client, GetAccountCommand, GetEmailIdentityCommand, SendEmailCommand } from '@aws-sdk/client-sesv2';
const sqs = new SQSClient({}), ses = new SESv2Client({});
async function sendingReady() {
  try {
    const [account, identity] = await Promise.all([
      ses.send(new GetAccountCommand({})),
      ses.send(new GetEmailIdentityCommand({ EmailIdentity: 'ravello.rocks' })),
    ]);
    return !!(account.ProductionAccessEnabled && account.SendingEnabled && identity.VerifiedForSendingStatus &&
      identity.MailFromAttributes?.MailFromDomainStatus === 'SUCCESS');
  } catch { return false; }
}
const db = new DynamoDBClient({});
const table = process.env.TABLE_NAME;
const reply = (statusCode, data) => ({ statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(data) });
const emailOf = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const valid = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export async function handler(event) {
  try {
    const route = event.routeKey;
    let body = {};
    if (event.body) {
      if (event.body.length > 32768 || event.isBase64Encoded) return reply(400, { error: 'Invalid request' });
      try { body = JSON.parse(event.body); } catch { return reply(400, { error: 'Invalid request' }); }
      if (!body || typeof body !== 'object') return reply(400, { error: 'Invalid request' });
    }
    const email = emailOf(body.email);
    if (route === 'POST /subscribe' || route === 'POST /subscribers') {
      if (!valid(email) || body.consent !== true) return reply(400, { error: 'A valid email and consent are required.' });
      if (body.website) return reply(200, { ok: true });
      const item = { email: { S: email }, subscribedAt: { S: new Date().toISOString() },
        source: { S: route === 'POST /subscribe' ? 'website' : 'admin' },
        token: { S: randomBytes(32).toString('hex') } };
      try {
        await db.send(new PutItemCommand({ TableName: table, Item: item, ConditionExpression: 'attribute_not_exists(email)' }));
      } catch (error) { if (error.name !== 'ConditionalCheckFailedException') throw error; }
      return reply(200, { ok: true });
    }
    if (route === 'POST /unsubscribe') {
      if (!valid(email) || typeof body.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token)) return reply(400, { error: 'Invalid unsubscribe link' });
      try {
        await db.send(new DeleteItemCommand({ TableName: table, Key: { email: { S: email } },
          ConditionExpression: '#token = :token', ExpressionAttributeNames: { '#token': 'token' },
          ExpressionAttributeValues: { ':token': { S: body.token } } }));
      } catch (error) { if (error.name !== 'ConditionalCheckFailedException') throw error; }
      return reply(200, { ok: true });
    }
    if (route === 'GET /subscribers') {
      let start;
      if (event.queryStringParameters?.cursor) {
        try { start = JSON.parse(Buffer.from(event.queryStringParameters.cursor, 'base64url').toString()); }
        catch { return reply(400, { error: 'Invalid cursor' }); }
        if (!start?.email?.S || !valid(start.email.S)) return reply(400, { error: 'Invalid cursor' });
        start = { email: { S: start.email.S } };
      }
      const result = await db.send(new ScanCommand({ TableName: table, Limit: 100, ExclusiveStartKey: start }));
      return reply(200, { subscribers: (result.Items || []).map(item => ({
        email: item.email.S, subscribedAt: item.subscribedAt.S, source: item.source.S, token: item.token.S, suppressed: item.suppressed?.S || null
      })), cursor: result.LastEvaluatedKey ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url') : null });
    }
    if (route === 'GET /drafts') {
      const result = await db.send(new QueryCommand({ TableName: process.env.CAMPAIGN_TABLE, IndexName: 'by-kind-date',
        KeyConditionExpression: 'kind = :kind', ExpressionAttributeValues: { ':kind': { S: 'draft' } }, ScanIndexForward: false, Limit: 20 }));
      return reply(200, { drafts: (result.Items || []).map(x => ({ id: x.id.S.slice(6), updatedAt: x.createdAt.S,
        subject: x.subject?.S || '', body: x.body?.S || '', address: x.address?.S || '' })) });
    }
    if (route === 'POST /drafts') {
      const id = body.id;
      if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id) ||
        !['subject','body','address'].every(k => typeof body[k] === 'string') ||
        body.subject.length > 160 || body.body.length > 20000 || body.address.length > 300)
        return reply(400, { error: 'Invalid draft.' });
      await db.send(new PutItemCommand({ TableName: process.env.CAMPAIGN_TABLE, Item: {
        id: { S: 'draft#' + id }, kind: { S: body.archived === true ? 'archived-draft' : 'draft' }, createdAt: { S: new Date().toISOString() },
        subject: { S: body.subject }, body: { S: body.body }, address: { S: body.address } } }));
      return reply(200, { ok: true });
    }
    if (route === 'POST /test-email') {
      if (!await sendingReady()) return reply(409, { error: 'SES is not ready for production sending.' });
      const { id, subject, body: content, address } = body;
      if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
        typeof subject !== 'string' || !subject.trim() || subject.length > 160 || /[\r\n]/.test(subject) ||
        typeof content !== 'string' || !content.trim() || content.length > 20000 ||
        typeof address !== 'string' || address.trim().length < 8 || address.length > 300)
        return reply(400, { error: 'Enter a subject, message and postal address.' });
      const now = new Date().toISOString(), recipient = 'ravello.rocks@gmail.com';
      const record = { id: { S: 'campaign#' + id }, kind: { S: 'campaign' }, createdAt: { S: now },
        subject: { S: subject }, body: { S: content }, address: { S: address }, mode: { S: 'test' }, status: { S: 'sending' } };
      try {
        await db.send(new PutItemCommand({ TableName: process.env.CAMPAIGN_TABLE, Item: record, ConditionExpression: 'attribute_not_exists(id)' }));
      } catch (error) {
        if (error.name === 'ConditionalCheckFailedException') return reply(409, { error: 'This test was already attempted. Check campaign history before retrying.' });
        throw error;
      }
      const deliveryId = { id: { S: 'delivery#' + id + '#test' } };
      await db.send(new PutItemCommand({ TableName: process.env.CAMPAIGN_TABLE, Item: { ...deliveryId,
        kind: { S: 'delivery#' + id }, createdAt: { S: now }, email: { S: recipient }, status: { S: 'sending' } } }));
      try {
        const sent = await ses.send(new SendEmailCommand({ FromEmailAddress: 'Ravello <newsletter@ravello.rocks>',
          ReplyToAddresses: ['ravello.rocks@gmail.com'], Destination: { ToAddresses: [recipient] }, ConfigurationSetName: process.env.CONFIG_SET,
          Content: { Simple: { Subject: { Data: subject, Charset: 'UTF-8' }, Body: {
            Text: { Data: content + '\n\n' + address + '\nTest email', Charset: 'UTF-8' },
            Html: { Data: renderNewsletter({ subject, body: content, address, test: true }), Charset: 'UTF-8' } } } } }));
        await db.send(new UpdateItemCommand({ TableName: process.env.CAMPAIGN_TABLE, Key: deliveryId,
          UpdateExpression: 'SET #s = :s, messageId = :m', ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':s': { S: 'accepted' }, ':m': { S: sent.MessageId || '' } } }));
        await db.send(new UpdateItemCommand({ TableName: process.env.CAMPAIGN_TABLE, Key: { id: record.id },
          UpdateExpression: 'SET #s = :s, acceptedCount = :n', ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':s': { S: 'accepted' }, ':n': { N: '1' } } }));
      } catch (error) {
        await db.send(new UpdateItemCommand({ TableName: process.env.CAMPAIGN_TABLE, Key: { id: record.id },
          UpdateExpression: 'SET #s = :s', ExpressionAttributeNames: { '#s': 'status' }, ExpressionAttributeValues: { ':s': { S: 'review' } } }));
        throw error;
      }
      return reply(202, { ok: true });
    }
    if (route === 'GET /campaigns/{id}/recipients') {
      const id = event.pathParameters?.id;
      if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return reply(400, { error: 'Invalid campaign.' });
      let start;
      if (event.queryStringParameters?.cursor) {
        try { start = JSON.parse(Buffer.from(event.queryStringParameters.cursor, 'base64url').toString()); }
        catch { return reply(400, { error: 'Invalid cursor.' }); }
      }
      const result = await db.send(new QueryCommand({ TableName: process.env.CAMPAIGN_TABLE, IndexName: 'by-kind-date',
        KeyConditionExpression: 'kind = :kind', ExpressionAttributeValues: { ':kind': { S: 'delivery#' + id } },
        ExclusiveStartKey: start, Limit: 100 }));
      return reply(200, { recipients: (result.Items || []).map(x => ({ email: x.email?.S, status: x.status?.S })),
        cursor: result.LastEvaluatedKey ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url') : null });
    }
    if (route === 'GET /campaigns') {
      const result = await db.send(new QueryCommand({ TableName: process.env.CAMPAIGN_TABLE, IndexName: 'by-kind-date',
        KeyConditionExpression: 'kind = :kind', ExpressionAttributeValues: { ':kind': { S: 'campaign' } },
        ScanIndexForward: false, Limit: 20 }));
      return reply(200, { ready: await sendingReady(), campaigns: (result.Items || []).map(item => ({
        id: item.id.S.slice('campaign#'.length), subject: item.subject.S, createdAt: item.createdAt.S,
        status: item.status.S, mode: item.mode?.S || 'broadcast', accepted: Number(item.acceptedCount?.N || 0), review: Number(item.reviewCount?.N || 0)
      })) });
    }
    if (route === 'POST /campaigns') {
      if (!await sendingReady()) return reply(409, { error: 'SES is not ready for production sending.' });
      const id = body.id, subject = typeof body.subject === 'string' ? body.subject.trim() : '',
        content = typeof body.body === 'string' ? body.body.trim() : '',
        address = typeof body.address === 'string' ? body.address.trim() : '';
      if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
        !subject || subject.length > 160 || /[\r\n]/.test(subject) || !content || content.length > 20000 ||
        address.length < 8 || address.length > 300) return reply(400, { error: 'Enter a subject, message and postal address.' });
      const item = { id: { S: 'campaign#' + id }, kind: { S: 'campaign' }, createdAt: { S: new Date().toISOString() },
        subject: { S: subject }, body: { S: content }, address: { S: address }, mode: { S: 'broadcast' }, status: { S: 'queued' } };
      try {
        await db.send(new PutItemCommand({ TableName: process.env.CAMPAIGN_TABLE, Item: item, ConditionExpression: 'attribute_not_exists(id)' }));
      } catch (error) {
        if (error.name !== 'ConditionalCheckFailedException') throw error;
        const existing = await db.send(new GetItemCommand({ TableName: process.env.CAMPAIGN_TABLE, Key: { id: item.id }, ConsistentRead: true }));
        if (!existing.Item || existing.Item.subject.S !== subject || existing.Item.body.S !== content || existing.Item.address.S !== address)
          return reply(409, { error: 'Campaign ID already used.' });
      }
      await sqs.send(new SendMessageCommand({ QueueUrl: process.env.QUEUE_URL, MessageBody: JSON.stringify({ type: 'fanout', id }) }));
      return reply(202, { id, status: 'queued' });
    }
    if (route === 'PUT /subscribers') {
      const oldEmail = emailOf(body.oldEmail);
      if (!valid(oldEmail) || !valid(email)) return reply(400, { error: 'Enter a valid email.' });
      if (oldEmail === email) return reply(200, { ok: true });
      const existing = await db.send(new GetItemCommand({ TableName: table, Key: { email: { S: oldEmail } }, ConsistentRead: true }));
      if (!existing.Item) return reply(404, { error: 'Subscriber not found.' });
      const replacement = { ...existing.Item, email: { S: email }, token: { S: randomBytes(32).toString('hex') } };
      try {
        await db.send(new TransactWriteItemsCommand({ TransactItems: [
          { Put: { TableName: table, Item: replacement, ConditionExpression: 'attribute_not_exists(email)' } },
          { Delete: { TableName: table, Key: { email: { S: oldEmail } }, ConditionExpression: '#t = :t',
            ExpressionAttributeNames: { '#t': 'token' }, ExpressionAttributeValues: { ':t': existing.Item.token } } }
        ] }));
      } catch (error) {
        if (error.name === 'TransactionCanceledException') return reply(409, { error: 'Email already exists or subscriber changed. Refresh and try again.' });
        throw error;
      }
      return reply(200, { ok: true });
    }
    if (route === 'DELETE /subscribers') {
      if (!valid(email)) return reply(400, { error: 'Invalid email' });
      await db.send(new DeleteItemCommand({ TableName: table, Key: { email: { S: email } } }));
      return reply(200, { ok: true });
    }
    return reply(404, { error: 'Not found' });
  } catch (error) {
    console.error('Mailing API failure:', error.name);
    return reply(500, { error: 'Please try again later.' });
  }
}
