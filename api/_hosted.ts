// Sign-in and accounts for the hosted endpoint: RAGMap is its own OAuth
// server (src/oidc.ts), people sign in with Firebase, everything is stored in Firestore.
// Off until all of these are set; /mcp needs no sign-in either way:
//   OIDC_JWKS            the server's private signing keys, a JWKS with one ES256 key
//   OIDC_COOKIE_KEYS     JSON array of random strings that sign its cookies
//   ACCOUNT_SECRET       32 random bytes, base64: encrypts stored Anthropic keys and sources
//   FIREBASE_WEB_CONFIG  the Firebase web app config (public), JSON: what the sign-in pages load
// The Firebase project is the one GOOGLE_APPLICATION_CREDENTIALS_JSON belongs to.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type DocumentSnapshot } from 'firebase-admin/firestore';
import type Provider from 'oidc-provider';
import { keywordRanker, ResultCache, type Ranker } from '../dist/ask.js';
import { localEmbedder } from '../dist/embed.js';
import { Accounts, type AccountRecord, type AccountStore, type Counter } from '../dist/hosted.js';
import { buildProvider, verifyAskToken } from '../dist/oidc.js';
import { loadVectors, vectorRanker, type VectorIndex } from '../dist/vectors.js';

export const SITE = 'https://ragmap.xyz';
export const ISSUER = (process.env.OAUTH_ISSUER ?? SITE).replace(/\/$/, '');
export const RESOURCE = `${ISSUER}/ask`;

function app() {
  if (!getApps().length) {
    const sa = JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON ?? '{}');
    initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key }) });
  }
  return getApps()[0];
}
const db = () => getFirestore(app());

/** The Firebase user a browser's ID token belongs to, or null. Revoked sessions are refused. */
export async function signedInAs(idToken: unknown): Promise<string | null> {
  if (typeof idToken !== 'string' || !idToken) return null;
  try {
    return (await getAuth(app()).verifyIdToken(idToken, true)).uid;
  } catch {
    return null;
  }
}
const accountExists = async (uid: string) => {
  const user = await getAuth(app()).getUser(uid).catch(() => null);
  return !!user && !user.disabled;
};

// oidc-provider storage on Firestore (collection `oauth`, server-only). A record's document id is a
// SHA-256 of "<model>:<id>", never the id: an opaque token's value is its id, so reading the database
// must not yield a usable token.
const key = (model: string, id: string) => createHash('sha256').update(`${model}:${id}`).digest('hex');
const clean = (payload: object) => JSON.parse(JSON.stringify(payload)) as Record<string, unknown>;
type Stored = { model: string; payload: Record<string, unknown>; expiresAt: number | null; consumed?: number; grantId?: string; accountId?: string; uid?: string; userCode?: string };

class FirestoreAdapter {
  constructor(private readonly model: string) {}
  private ref(id: string) {
    return db().collection('oauth').doc(key(this.model, id));
  }
  async upsert(id: string, payload: Record<string, unknown>, expiresIn?: number): Promise<void> {
    const data: Stored = { model: this.model, payload: clean(payload), expiresAt: typeof expiresIn === 'number' ? Date.now() + expiresIn * 1000 : null };
    const grantId = (payload.grantId as string | undefined) ?? (this.model === 'Grant' ? (payload.jti as string | undefined) : undefined);
    if (grantId) data.grantId = grantId;
    if (typeof payload.accountId === 'string') data.accountId = payload.accountId;
    if (typeof payload.uid === 'string') data.uid = payload.uid;
    if (typeof payload.userCode === 'string') data.userCode = payload.userCode;
    if (this.model === 'ReplayDetection') {
      await db().runTransaction(async (tx) => {
        const prev = (await tx.get(this.ref(id))).data() as Stored | undefined;
        if (prev && (prev.expiresAt === null || prev.expiresAt > Date.now())) throw new Error('replay detected');
        tx.set(this.ref(id), data);
      });
      return;
    }
    await this.ref(id).set(data);
  }
  private live(snap: DocumentSnapshot): Record<string, unknown> | undefined {
    if (!snap.exists) return undefined;
    const d = snap.data() as Stored;
    if (d.expiresAt !== null && d.expiresAt <= Date.now()) return undefined;
    return d.consumed ? { ...d.payload, consumed: d.consumed } : d.payload;
  }
  async find(id: string) {
    return this.live(await this.ref(id).get());
  }
  private async findBy(field: 'uid' | 'userCode', value: string) {
    const q = await db().collection('oauth').where('model', '==', this.model).where(field, '==', value).limit(1).get();
    return q.empty ? undefined : this.live(q.docs[0]);
  }
  findByUid(uid: string) {
    return this.findBy('uid', uid);
  }
  findByUserCode(userCode: string) {
    return this.findBy('userCode', userCode);
  }
  async consume(id: string): Promise<void> {
    await db().runTransaction(async (tx) => {
      const snap = await tx.get(this.ref(id));
      if (!snap.exists) throw new Error('not found');
      if ((snap.data() as Stored).consumed) throw new Error('already consumed');
      tx.update(this.ref(id), { consumed: Math.floor(Date.now() / 1000) });
    });
  }
  async destroy(id: string): Promise<void> {
    await this.ref(id).delete();
  }
  async revokeByGrantId(grantId: string): Promise<void> {
    await sweep('grantId', grantId);
  }
}

async function sweep(field: 'grantId' | 'accountId', value: string): Promise<void> {
  const snap = await db().collection('oauth').where(field, '==', value).get();
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = db().batch();
    snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

function accountStore(): AccountStore {
  const col = () => db().collection('accounts');
  return {
    get: async (id) => ((await col().doc(id).get()).data() as AccountRecord | undefined) ?? null,
    // Whole-record writes: a field left out (a removed key) is removed.
    set: async (id, record) => void (await col().doc(id).set(clean(record))),
    delete: async (id) => void (await col().doc(id).delete())
  };
}

// Servers are matched to a question by meaning, with the embedding model shipped in the function
// (fetched at build time into models/). If it is missing or fails to load, matching falls back to words.
function ranker(): Ranker {
  let cached: { at: number; value: Promise<VectorIndex | null> } | null = null;
  const index = () => {
    if (!cached || Date.now() - cached.at > 10 * 60 * 1000) cached = { at: Date.now(), value: loadVectors({ bundledDir: new URL('../data/', import.meta.url) }) };
    return cached.value;
  };
  const embedder = localEmbedder({
    cacheDir: path.join(process.cwd(), 'models'),
    remote: false,
    load: () => import('@huggingface/transformers'),
    onLoadError: (err) => console.error('embedding model', (err as Error).message)
  });
  return vectorRanker({ index, embedder, fallback: keywordRanker });
}

export type Assistant = { id: string; name: string; connectedAt: number };

// One small document per key and window in `limits` (server-only). `expiresAt` lets a Firestore TTL policy clear them.
export const count: Counter = (key, windowStart, windowMs) =>
  db().runTransaction(async (tx) => {
    const ref = db().collection('limits').doc(createHash('sha256').update(`${key}@${windowStart}`).digest('hex'));
    const n = (((await tx.get(ref)).data() as { n?: number } | undefined)?.n ?? 0) + 1;
    tx.set(ref, { n, expiresAt: new Date(windowStart + 2 * windowMs) });
    return n;
  });

type Hosted = {
  provider: Provider;
  webConfig: unknown;
  accounts: Accounts;
  cache: ResultCache;
  rank: Ranker;
  /** The assistants this account has allowed. */
  assistants(tenant: string): Promise<Assistant[]>;
  /** Removes one assistant's access: its grant and every token issued under it. False if it is not this account's. */
  disconnect(tenant: string, id: string): Promise<boolean>;
  /** The account behind an MCP bearer token, or null. */
  verify(authorization: string | undefined): Promise<{ tenant: string } | null>;
  /** Deleting an account: every assistant connection and session it had. */
  forget(tenant: string): Promise<void>;
};
let made: Hosted | null | undefined;

/** Null when sign-in is not configured. */
export function hosted(): Hosted | null {
  if (made !== undefined) return made;
  try {
    const secret = Buffer.from(process.env.ACCOUNT_SECRET ?? '', 'base64');
    if (!process.env.OIDC_JWKS || !process.env.OIDC_COOKIE_KEYS || !process.env.FIREBASE_WEB_CONFIG || secret.length !== 32) return (made = null);
    const o = { issuer: ISSUER, resource: RESOURCE, jwks: JSON.parse(process.env.OIDC_JWKS), cookieKeys: JSON.parse(process.env.OIDC_COOKIE_KEYS) as string[], adapter: FirestoreAdapter, accountExists };
    const provider = buildProvider(o);
    return (made = {
      provider,
      webConfig: JSON.parse(process.env.FIREBASE_WEB_CONFIG),
      accounts: new Accounts(accountStore(), secret),
      cache: new ResultCache(),
      rank: ranker(),
      async assistants(tenant) {
        const snap = await db().collection('oauth').where('accountId', '==', tenant).where('model', '==', 'Grant').get();
        const live = snap.docs.map((d) => d.data() as Stored).filter((d) => d.expiresAt === null || d.expiresAt > Date.now());
        const out = await Promise.all(
          live.map(async (d): Promise<Assistant> => {
            const client = await provider.Client.find(String(d.payload.clientId)).catch(() => undefined);
            return { id: String(d.payload.jti), name: client?.clientName ?? 'An app that gave no name', connectedAt: Number(d.payload.iat ?? 0) * 1000 };
          })
        );
        return out.sort((a, b) => b.connectedAt - a.connectedAt);
      },
      async disconnect(tenant, id) {
        const grant = await provider.Grant.find(id).catch(() => undefined);
        if (!grant || grant.accountId !== tenant) return false;
        await sweep('grantId', id);
        return true;
      },
      verify: (authorization) => verifyAskToken(provider, o, authorization),
      forget: (tenant) => sweep('accountId', tenant)
    });
  } catch (err) {
    console.error('hosted config', (err as Error).message);
    return (made = null);
  }
}
