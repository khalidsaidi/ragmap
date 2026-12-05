// POST /api/push {subscription, topics}: save the topics for this browser (empty topics = unsubscribe).
// POST /api/push {action: "status", endpoint}: which topics this browser has.
// DELETE /api/push {endpoint}: unsubscribe.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { parseSubscription, parseTopics, readJson, remove, save, topicsOf } from './_push.js';

function reply(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const body = readJson(req.body);
  try {
    if (req.method === 'DELETE') {
      if (typeof body.endpoint !== 'string') return reply(res, 400, { error: 'endpoint required' });
      await remove(body.endpoint);
      return reply(res, 200, { topics: [] });
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, DELETE');
      return reply(res, 405, { error: 'Use POST or DELETE' });
    }
    if (body.action === 'status') {
      if (typeof body.endpoint !== 'string') return reply(res, 400, { error: 'endpoint required' });
      return reply(res, 200, { topics: await topicsOf(body.endpoint) });
    }
    const sub = parseSubscription(body.subscription);
    if (!sub) return reply(res, 400, { error: 'invalid subscription' });
    const topics = parseTopics(body.topics);
    await save(sub, topics);
    return reply(res, 200, { topics });
  } catch (err) {
    console.error('push', (err as Error).message);
    return reply(res, 500, { error: 'push storage unavailable' });
  }
}
