// POST /api/push {subscription, topics}: save the topics for this browser (empty topics = unsubscribe).
// POST /api/push {action: "status", endpoint}: which topics this browser has.
// DELETE /api/push {endpoint}: unsubscribe.
// The iOS app sends its APNs device in place of a browser subscription or endpoint:
// POST {apns: {token, bundleId, environment}, topics}, POST {action: "status", apns: {token}}, DELETE {apns: {token}}.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { apnsConfigured } from './_apns.js';
import { apnsKey, parseApns, parseApnsToken, parseSubscription, parseTopics, readJson, remove, save, saveApns, topicsOf } from './_push.js';

function reply(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// The stored record a status or unsubscribe call is about: a browser endpoint or an iOS device token.
function keyOf(body: any): string | null {
  if (typeof body.endpoint === 'string') return body.endpoint;
  const token = parseApnsToken(body.apns);
  return token ? apnsKey(token) : null;
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const body = readJson(req.body);
  try {
    if (req.method === 'DELETE') {
      const key = keyOf(body);
      if (!key) return reply(res, 400, { error: 'endpoint or apns.token required' });
      await remove(key);
      return reply(res, 200, { topics: [] });
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, DELETE');
      return reply(res, 405, { error: 'Use POST or DELETE' });
    }
    if (body.action === 'status') {
      const key = keyOf(body);
      if (!key) return reply(res, 400, { error: 'endpoint or apns.token required' });
      return reply(res, 200, { topics: await topicsOf(key) });
    }
    if (body.apns !== undefined) {
      const device = parseApns(body.apns);
      if (!device) return reply(res, 400, { error: 'invalid apns device' });
      const topics = parseTopics(body.topics);
      // Never store a device that can't be notified.
      if (topics.length && !apnsConfigured()) return reply(res, 503, { error: 'iOS notifications are not configured on the server yet' });
      await saveApns(device, topics);
      return reply(res, 200, { topics });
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
