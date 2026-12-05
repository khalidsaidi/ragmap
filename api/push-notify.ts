// POST /api/push-notify, called by the daily GitHub job once the new list is live:
// {added: [{name, knowledge}]} -> one "new servers" push to everyone subscribed.
// Protected by the PUSH_NOTIFY_SECRET bearer token.
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJson, sendTopic } from './_push.js';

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
  const added = (Array.isArray(readJson(req.body).added) ? readJson(req.body).added : [])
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
