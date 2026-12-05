// Web push for the RAGMap app and site. One record per browser endpoint in
// push_subscriptions/{sha256(endpoint)} (Firestore, server-only), with the topics chosen.
// RAGMap has no accounts, so a record holds no user id. Endpoints the push service says are
// gone (404/410) are deleted on the spot.
import { createHash } from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import webpush from 'web-push';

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

export function parseSubscription(v: unknown): Subscription | null {
  const s = v as Partial<Subscription> | null;
  if (!s || typeof s.endpoint !== 'string' || !/^https:\/\/\S{10,1000}$/.test(s.endpoint)) return null;
  if (!s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string') return null;
  if (s.keys.p256dh.length > 200 || s.keys.auth.length > 100) return null;
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
}

export const parseTopics = (v: unknown): Topic[] => (Array.isArray(v) ? TOPICS.filter((t) => v.includes(t)) : []);

export async function save(sub: Subscription, topics: Topic[]) {
  const ref = col().doc(idFor(sub.endpoint));
  if (!topics.length) return ref.delete();
  const now = Date.now();
  const prev = await ref.get();
  await ref.set({ ...sub, topics, createdAt: prev.exists ? prev.get('createdAt') : now, updatedAt: now });
}

export async function remove(endpoint: string) {
  await col().doc(idFor(endpoint)).delete();
}

export async function topicsOf(endpoint: string): Promise<Topic[]> {
  const snap = await col().doc(idFor(endpoint)).get();
  return snap.exists ? parseTopics(snap.get('topics')) : [];
}

export async function sendTopic(topic: Topic, payload: Payload) {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return { sent: 0, removed: 0, failed: 0 };
  webpush.setVapidDetails('https://ragmap.xyz/support', publicKey, privateKey);
  const docs = (await col().where('topics', 'array-contains', topic).get()).docs;
  let sent = 0, removed = 0, failed = 0;
  await Promise.all(
    docs.map(async (d) => {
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
  return { sent, removed, failed };
}

// One push to one browser, for the end-to-end test workflow. Returns false when it isn't subscribed.
export async function sendOne(endpoint: string, payload: Payload) {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails('https://ragmap.xyz/support', publicKey, privateKey);
  const snap = await col().doc(idFor(endpoint)).get();
  if (!snap.exists) return false;
  await webpush.sendNotification({ endpoint: snap.get('endpoint'), keys: snap.get('keys') }, JSON.stringify(payload), { TTL: 600 });
  return true;
}

export function readJson(body: unknown): any {
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch { return {}; }
  }
  return body ?? {};
}
