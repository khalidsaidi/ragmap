// Web push for the RAGMap app and site. One record per browser endpoint in
// push_subscriptions/{sha256(endpoint)} (Firestore, server-only), with the topics chosen.
// RAGMap has no accounts, so a record holds no user id. Endpoints the push service says are
// gone (404/410) are deleted on the spot.
// The iOS app has no web push: it registers its APNs device token instead, kept in the same
// collection as push_subscriptions/{sha256('apns:' + token)} = {apns: {token, bundleId, environment}, ...}
// and deleted when Apple says the token is gone.
import { createHash } from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import webpush from 'web-push';
import { apnsConfigured, isApnsToken, sendApns, type ApnsDevice } from './_apns.js';

export const TOPICS = ['new-servers'] as const;
export type Topic = (typeof TOPICS)[number];
export type Payload = { title: string; body: string; url: string; tag?: string };
type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };

function db() {
  if (!getApps().length) {
    const sa = JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON ?? '{}');
    initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key }) });
  }
  return getFirestore();
}
const col = () => db().collection('push_subscriptions');
const idFor = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex');

export const APNS_BUNDLE_ID = 'com.ragmap.app';
// What remove(), topicsOf() and sendOne() take for an iOS device in place of a web endpoint.
export const apnsKey = (token: string) => `apns:${token.toLowerCase()}`;

export function parseApns(v: unknown): ApnsDevice | null {
  const a = v as Partial<ApnsDevice> | null;
  if (!a || !isApnsToken(a.token) || a.bundleId !== APNS_BUNDLE_ID) return null;
  if (a.environment !== 'production' && a.environment !== 'development') return null;
  return { token: a.token.toLowerCase(), bundleId: a.bundleId, environment: a.environment };
}

export const parseApnsToken = (v: unknown): string | null => {
  const token = (v as { token?: unknown } | null)?.token;
  return isApnsToken(token) ? token : null;
};

export function parseSubscription(v: unknown): Subscription | null {
  const s = v as Partial<Subscription> | null;
  if (!s || typeof s.endpoint !== 'string' || !/^https:\/\/\S{10,1000}$/.test(s.endpoint)) return null;
  if (!s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string') return null;
  if (s.keys.p256dh.length > 200 || s.keys.auth.length > 100) return null;
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
}

export const parseTopics = (v: unknown): Topic[] => (Array.isArray(v) ? TOPICS.filter((t) => v.includes(t)) : []);

async function put(key: string, record: Subscription | { apns: ApnsDevice }, topics: Topic[]) {
  const ref = col().doc(idFor(key));
  if (!topics.length) return ref.delete();
  const now = Date.now();
  const prev = await ref.get();
  await ref.set({ ...record, topics, createdAt: prev.exists ? prev.get('createdAt') : now, updatedAt: now });
}

export const save = (sub: Subscription, topics: Topic[]) => put(sub.endpoint, sub, topics);
export const saveApns = (device: ApnsDevice, topics: Topic[]) => put(apnsKey(device.token), { apns: device }, topics);

export async function remove(endpoint: string) {
  await col().doc(idFor(endpoint)).delete();
}

export async function topicsOf(endpoint: string): Promise<Topic[]> {
  const snap = await col().doc(idFor(endpoint)).get();
  return snap.exists ? parseTopics(snap.get('topics')) : [];
}

function vapidReady() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails('https://ragmap.xyz/support', publicKey, privateKey);
  return true;
}

export async function sendTopic(topic: Topic, payload: Payload) {
  const web = vapidReady();
  const ios = apnsConfigured();
  if (!web && !ios) return { sent: 0, removed: 0, failed: 0 };
  const docs = (await col().where('topics', 'array-contains', topic).get()).docs;
  let sent = 0, removed = 0, failed = 0;
  const devices = docs.filter((d) => d.get('apns'));
  await Promise.all(
    docs.filter((d) => !d.get('apns')).map(async (d) => {
      if (!web) return void failed++;
      try {
        await webpush.sendNotification({ endpoint: d.get('endpoint'), keys: d.get('keys') }, JSON.stringify(payload), { TTL: 86400 });
        sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          await d.ref.delete();
          removed++;
        } else failed++;
      }
    })
  );
  // iOS devices, a few at a time: each send is its own connection to Apple.
  for (let i = 0; i < devices.length; i += 20) {
    await Promise.all(
      devices.slice(i, i + 20).map(async (d) => {
        if (!ios) return void failed++;
        const result = await sendApns(d.get('apns'), payload);
        if (result.ok) sent++;
        else if (result.gone) {
          await d.ref.delete();
          removed++;
        } else failed++;
      })
    );
  }
  return { sent, removed, failed };
}

// One push to one browser (its endpoint) or one iOS device (apnsKey(token)), for the end-to-end test
// workflow. Returns false when it isn't subscribed.
export async function sendOne(endpoint: string, payload: Payload) {
  const snap = await col().doc(idFor(endpoint)).get();
  if (!snap.exists) return false;
  if (snap.get('apns')) {
    const result = await sendApns(snap.get('apns'), payload);
    if (result.gone) await snap.ref.delete();
    if (!result.ok) throw new Error(`apns ${result.status} ${result.reason}`);
    return true;
  }
  if (!vapidReady()) return false;
  await webpush.sendNotification({ endpoint: snap.get('endpoint'), keys: snap.get('keys') }, JSON.stringify(payload), { TTL: 600 });
  return true;
}

export function readJson(body: unknown): any {
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch { return {}; }
  }
  return body ?? {};
}
