import { DynamoDBClient, PutItemCommand, DeleteItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb';
import { randomBytes } from 'node:crypto';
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
      if (event.body.length > 4096 || event.isBase64Encoded) return reply(400, { error: 'Invalid request' });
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
        email: item.email.S, subscribedAt: item.subscribedAt.S, source: item.source.S, token: item.token.S
      })), cursor: result.LastEvaluatedKey ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url') : null });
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
