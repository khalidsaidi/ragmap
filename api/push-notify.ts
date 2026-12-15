// POST /api/push-notify, called by the daily GitHub job once the new list is live:
// {added: [{name, knowledge}]} -> one "new servers" push to everyone subscribed.
// Protected by the PUSH_NOTIFY_SECRET bearer token.
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { apnsKey, parseApnsToken, readJson, sendOne, sendTopic } from './_push.js';

function authorized(req: IncomingMessage) {
  const secret = process.env.PUSH_NOTIFY_SECRET ?? '';
  const got = Buffer.from(String(req.headers.authorization ?? ''));
  const want = Buffer.from(`Bearer ${secret}`);
  return secret.length > 0 && got.length === want.length && timingSafeEqual(got, want);
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST' || !authorized(req)) {
    res.statusCode = req.method === 'POST' ? 401 : 405;
    return res.end(JSON.stringify({ error: 'not allowed' }));
  }
  const body = readJson(req.body);
  // Test mode: one notification to one subscribed browser ({endpoint}) or iOS device ({apns: {token}}), nobody else.
  const apnsToken = parseApnsToken(body.apns);
  const one = typeof body.endpoint === 'string' ? body.endpoint : apnsToken ? apnsKey(apnsToken) : null;
  if (body.test === true && one) {
    const sent = await sendOne(one, { title: 'RAGMap test notification', body: 'Push works. Tap to open the new servers view.', url: '/?view=new', tag: 'test' });
    return res.end(JSON.stringify({ sent: sent ? 1 : 0 }));
  }
  const added = (Array.isArray(body.added) ? body.added : [])
    .filter((s: any) => s && typeof s.name === 'string')
    .slice(0, 500);
  if (!added.length) return res.end(JSON.stringify({ sent: 0, reason: 'nothing new' }));
  const n = added.length;
  const first = added.slice(0, 2).map((s: any) => String(s.knowledge || s.name).slice(0, 60)).join('; ');
  const result = await sendTopic('new-servers', {
    title: n === 1 ? '1 new knowledge server on RAGMap' : `${n} new knowledge servers on RAGMap`,
    body: n > 2 ? `${first}, and ${n - 2} more` : first,
    url: '/?view=new',
    tag: 'new-servers'
  });
  res.end(JSON.stringify(result));
}
