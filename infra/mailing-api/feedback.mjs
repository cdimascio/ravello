import { DynamoDBClient, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
const db = new DynamoDBClient({});
export async function handler(event) {
  for (const record of event.Records || []) {
    const message = JSON.parse(record.Sns.Message);
    const type = message.eventType || message.notificationType;
    const recipients = type === 'Complaint' ? message.complaint?.complainedRecipients :
      type === 'Bounce' && message.bounce?.bounceType === 'Permanent' ? message.bounce.bouncedRecipients : [];
    for (const recipient of recipients || []) {
      const email = recipient.emailAddress?.trim().toLowerCase();
      if (!email) continue;
      try {
        await db.send(new UpdateItemCommand({ TableName: process.env.TABLE_NAME, Key: { email: { S: email } },
          ConditionExpression: 'attribute_exists(email)', UpdateExpression: 'SET suppressed = :reason',
          ExpressionAttributeValues: { ':reason': { S: type === 'Complaint' ? 'complaint' : 'hard bounce' } } }));
      } catch (error) { if (error.name !== 'ConditionalCheckFailedException') throw error; }
    }
  }
}
