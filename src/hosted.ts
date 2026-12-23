// ragmap_ask on the hosted endpoint: a signed-in account's own model key and own sources, kept
// encrypted, and the tool that uses them. Signing in is src/oidc.ts.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { Principal, Source } from './access.js';
import { ask, ResultCache, type Ranker } from './ask.js';
import type { Model } from './model.js';
import { detectProvider, isProvider, listModels, modelFor, PROVIDERS, type Provider } from './providers.js';
import { httpConnect, type Connect } from './remote.js';
import { parseSources, SourcesError } from './sources.js';
import type { AskTool } from './tools.js';

// ---------- pointing MCP clients at sign-in ----------

/** What an MCP client reads to learn where to sign in (RFC 9728). */
export const resourceMetadata = (o: { resource: string; issuer: string }) => ({ resource: o.resource, authorization_servers: [o.issuer], scopes_supported: ['ask'], bearer_methods_supported: ['header'], resource_name: 'RAGMap' });
export const challenge = (metadataUrl: string) => `Bearer resource_metadata="${metadataUrl}"`;

// ---------- accounts ----------

export type AccountRecord = { key?: string; provider?: string; model?: string; sources?: string; updatedAt: number };
export interface AccountStore {
  get(id: string): Promise<AccountRecord | null>;
  set(id: string, record: AccountRecord): Promise<void>;
  delete(id: string): Promise<void>;
}
export function memoryStore(): AccountStore & { records: Map<string, AccountRecord> } {
  const records = new Map<string, AccountRecord>();
  return { records, get: async (id) => records.get(id) ?? null, set: async (id, r) => void records.set(id, r), delete: async (id) => void records.delete(id) };
}

export class AccountError extends Error {
  readonly userFacing = true;
}

const MAX_SOURCES = 20;

/**
 * An account's model key and sources, encrypted before they are stored. Each value is bound to the
 * account it was saved for, so a stored value copied onto another account does not decrypt.
 */
export class Accounts {
  constructor(private readonly store: AccountStore, private readonly secret: Buffer, private readonly now: () => number = Date.now) {
    if (secret.length !== 32) throw new Error('the account secret must be 32 bytes');
  }

  private seal(tenant: string, field: string, text: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.secret, iv);
    cipher.setAAD(Buffer.from(`${tenant}\n${field}`));
    const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
  }

  private open(tenant: string, field: string, sealed: string | undefined): string | null {
    if (!sealed) return null;
    try {
      const raw = Buffer.from(sealed, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', this.secret, raw.subarray(0, 12));
      decipher.setAAD(Buffer.from(`${tenant}\n${field}`));
      decipher.setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    } catch {
      return null;
    }
  }

  async key(tenant: string): Promise<string | null> {
    return this.open(tenant, 'key', (await this.store.get(tenant))?.key);
  }

  async sources(tenant: string): Promise<Source[]> {
    const text = this.open(tenant, 'sources', (await this.store.get(tenant))?.sources);
    return text ? parseSources(text, tenant, null) : [];
  }

  /** The key with the provider and model it is for, or null when none is saved. */
  async model(tenant: string): Promise<{ provider: Provider; apiKey: string; model?: string } | null> {
    const record = await this.store.get(tenant);
    const apiKey = this.open(tenant, 'key', record?.key);
    if (!apiKey) return null;
    return { provider: isProvider(record?.provider) ? record.provider : 'anthropic', apiKey, model: record?.model || undefined };
  }

  /**
   * Saves a key given nothing but the key: works out whose it is from how it starts, checks it with
   * that provider, and picks a model. Returns the models the key can use, for a "change model" list.
   */
  async saveKey(tenant: string, key: string, opts: { provider?: string; model?: string; fetch?: typeof fetch } = {}): Promise<string[]> {
    const provider = opts.provider && isProvider(opts.provider) ? opts.provider : detectProvider(key);
    if (!provider) throw new AccountError('RAGMap could not tell which provider that key is from. Choose the provider and paste the key again.');
    let models: string[];
    try {
      models = await listModels(provider, key, opts.fetch);
    } catch (err) {
      throw new AccountError((err as Error).message);
    }
    const model = opts.model || models[0] || PROVIDERS[provider].defaultModel || '';
    if (!model) throw new AccountError(`${PROVIDERS[provider].name} listed no model this key can use.`);
    await this.setKey(tenant, key, provider, model === PROVIDERS[provider].defaultModel ? '' : model);
    return models;
  }

  /** The models the saved key can use. */
  async models(tenant: string, fetchFn?: typeof fetch): Promise<string[]> {
    const saved = await this.model(tenant);
    if (!saved) return [];
    try {
      return await listModels(saved.provider, saved.apiKey, fetchFn);
    } catch (err) {
      throw new AccountError((err as Error).message);
    }
  }

  async setModel(tenant: string, model: string): Promise<void> {
    const record = await this.store.get(tenant);
    if (!record?.key) throw new AccountError('Save a key first.');
    if (!/^[A-Za-z0-9][A-Za-z0-9._:\/-]{1,99}$/.test(model)) throw new AccountError('That does not look like a model name.');
    await this.store.set(tenant, { ...record, model, updatedAt: this.now() });
  }

  async setKey(tenant: string, key: string, provider: string = 'anthropic', model: string = ''): Promise<void> {
    if (!isProvider(provider)) throw new AccountError(`Choose one of: ${Object.values(PROVIDERS).map((p) => p.name).join(', ')}.`);
    const name = PROVIDERS[provider].name;
    if (provider === 'anthropic' ? !/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key) : !/^[\x21-\x7e]{20,400}$/.test(key)) {
      throw new AccountError(provider === 'anthropic' ? 'That does not look like an Anthropic API key (it starts with sk-ant-).' : `That does not look like a ${name} API key.`);
    }
    if (model && !/^[A-Za-z0-9][A-Za-z0-9._:\/-]{1,99}$/.test(model)) throw new AccountError('That does not look like a model name.');
    if (!model && !PROVIDERS[provider].defaultModel) throw new AccountError(`Say which ${name} model to use.`);
    const record = (await this.store.get(tenant)) ?? { updatedAt: 0 };
    await this.store.set(tenant, { ...record, key: this.seal(tenant, 'key', key), provider, model: model || undefined, updatedAt: this.now() });
  }

  async setSources(tenant: string, text: string): Promise<void> {
    if (text.length > 50_000) throw new AccountError('The sources are too long.');
    let parsed: Source[];
    try {
      parsed = parseSources(text, tenant, null);
    } catch (err) {
      throw new AccountError(err instanceof SourcesError ? err.message : 'The sources could not be read.');
    }
    if (parsed.length > MAX_SOURCES) throw new AccountError(`At most ${MAX_SOURCES} sources.`);
    // The server makes these requests, so they must go out to the public internet, encrypted.
    const plain = parsed.find((s) => !s.url.startsWith('https://'));
    if (plain) throw new AccountError(`${plain.name}: the URL must start with https://`);
    const record = (await this.store.get(tenant)) ?? { updatedAt: 0 };
    await this.store.set(tenant, { ...record, sources: this.seal(tenant, 'sources', text), updatedAt: this.now() });
  }

  /** The header a key travels in: a bearer token unless another header is named. */
  static keyHeader(key: string, header = 'Authorization'): Record<string, string> {
    return { [header]: header.toLowerCase() === 'authorization' && !/^(bearer|basic)\s/i.test(key) ? `Bearer ${key}` : key };
  }

  /** Adds one source, or replaces the one with the same name. The key, if given, is sent as a bearer token or in the named header. */
  async addSource(tenant: string, input: { name?: unknown; url?: unknown; knowledge?: unknown; key?: unknown; header?: unknown }): Promise<void> {
    const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    const name = text(input.name);
    const key = text(input.key);
    const header = text(input.header) || 'Authorization';
    if (!/^[A-Za-z0-9-]{1,60}$/.test(header)) throw new AccountError('That header name is not valid.');
    if (key.length > 4000) throw new AccountError('That key is too long.');
    const entry = {
      name,
      url: text(input.url),
      knowledge: text(input.knowledge),
      ...(key ? { headers: { [header]: header.toLowerCase() === 'authorization' && !/^(bearer|basic)\s/i.test(key) ? `Bearer ${key}` : key } } : {})
    };
    const current = this.open(tenant, 'sources', (await this.store.get(tenant))?.sources);
    const existing: unknown[] = current ? ((JSON.parse(current) as { sources?: unknown[] }).sources ?? []) : [];
    const kept = existing.filter((s) => (s as { name?: string })?.name !== name);
    await this.setSources(tenant, JSON.stringify({ sources: [...kept, entry] }));
  }

  /** False when there is no source with that name. */
  async removeSource(tenant: string, name: string): Promise<boolean> {
    const current = this.open(tenant, 'sources', (await this.store.get(tenant))?.sources);
    const existing: unknown[] = current ? ((JSON.parse(current) as { sources?: unknown[] }).sources ?? []) : [];
    const kept = existing.filter((s) => (s as { name?: string })?.name !== name);
    if (kept.length === existing.length) return false;
    await this.setSources(tenant, JSON.stringify({ sources: kept }));
    return true;
  }

  async removeKey(tenant: string): Promise<void> {
    const record = await this.store.get(tenant);
    if (record) await this.store.set(tenant, { sources: record.sources, updatedAt: this.now() });
  }

  remove(tenant: string): Promise<void> {
    return this.store.delete(tenant);
  }

  /** What the account page shows. Never the key, never header values. */
  async status(tenant: string) {
    const saved = await this.model(tenant);
    return {
      hasKey: !!saved,
      keyEnding: saved ? saved.apiKey.slice(-4) : null,
      provider: saved ? saved.provider : null,
      model: saved ? saved.model ?? PROVIDERS[saved.provider].defaultModel : null,
      sources: (await this.sources(tenant)).map((s) => ({ name: s.name, url: s.url, knowledge: s.knowledge, headers: Object.keys(s.headers ?? {}) }))
    };
  }
}

// ---------- adding a source by its address ----------

/**
 * Connects to a server and works out what to call it and what it knows about, so a person adding a
 * source only gives its address (and key). Uses the model for the description when there is one;
 * otherwise the server's own words.
 */
export async function discoverSource(input: { url: string; headers?: Record<string, string> }, opts: { connect: Connect; model?: Model; timeoutMs?: number }): Promise<{ name: string; knowledge: string; tools: number }> {
  let url: URL;
  try {
    url = new URL(input.url);
  } catch {
    throw new AccountError('That is not a web address. It should look like https://example.com/mcp');
  }
  if (url.protocol !== 'https:') throw new AccountError('The address must start with https://');
  const host = url.hostname.replace(/^www\./, '');
  const probe: Source = { name: host, title: null, description: null, url: url.href, knowledge: '', topics: [], tools: [], tenant: 'probe', ...(input.headers ? { headers: input.headers } : {}) };
  let remote;
  try {
    remote = await opts.connect(probe, { timeoutMs: opts.timeoutMs ?? 10000 });
  } catch (err) {
    const why = String((err as Error).message ?? err);
    if (/401|403|unauthori|forbidden|access token|sign in/i.test(why)) throw new AccountError(input.headers ? 'That server refused the key. Check the key and try again.' : 'That server needs a key. Add its key and try again.');
    if (/internal address|does not resolve|not https/i.test(why)) throw new AccountError('That address is not reachable on the internet.');
    throw new AccountError('RAGMap could not connect to that address as an MCP server. Check the address; it usually ends in /mcp.');
  }
  try {
    const about = remote.about?.() ?? {};
    const tools = await remote.tools().catch(() => []);
    if (!tools.length) throw new AccountError('That server has no tools RAGMap can search with.');
    const name = (about.title || about.name || host).trim().slice(0, 80);
    const listed = tools.slice(0, 12).map((t) => ({ name: t.name, description: t.description.slice(0, 200) }));
    let knowledge = '';
    try {
      knowledge = (await opts.model?.describe?.({ name, instructions: (about.instructions ?? '').slice(0, 1500), tools: listed })) ?? '';
    } catch {
      // No model, or it failed: the server's own words will do.
    }
    if (!knowledge) knowledge = ((about.instructions ?? '').split(/(?<=[.!?])\s/)[0] || `${name}: ${listed.map((t) => t.name.replace(/[_-]+/g, ' ')).join(', ')}`).trim();
    return { name, knowledge: knowledge.slice(0, 200), tools: tools.length };
  } finally {
    await remote.close().catch(() => {});
  }
}

// ---------- limits ----------

/** Counts one use in a fixed window and returns the count so far, this use included. */
export type Counter = (key: string, windowStart: number, windowMs: number) => Promise<number>;

export function memoryCounter(): Counter {
  const counts = new Map<string, number>();
  return async (key, windowStart) => {
    const k = `${key}@${windowStart}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
    return counts.get(k)!;
  };
}

export class LimitError extends Error {
  readonly userFacing = true;
}

/** True when `key` has now gone over `max` uses in the current window. If counting fails, nobody is blocked. */
export async function overLimit(count: Counter, key: string, max: number, windowMs: number, now = Date.now()): Promise<boolean> {
  try {
    return (await count(key, Math.floor(now / windowMs) * windowMs, windowMs)) > max;
  } catch {
    return false;
  }
}

/** Questions one account may ask per hour. Each is at most four short model calls on that account's own key. */
export const ASKS_PER_HOUR = 60;
/** Assistants one address may register per hour. */
export const REGISTRATIONS_PER_HOUR = 20;
const HOUR = 60 * 60 * 1000;

// ---------- the tool ----------

export function hostedAsk(opts: { accounts: Accounts; principal: Principal; cache: ResultCache; accountUrl: string; rank?: Ranker; count?: Counter; model?: (apiKey: string) => Model; connect?: Connect }): AskTool {
  // No source may be on a private network here, the caller's own included: this runs on RAGMap's server.
  const connect = opts.connect ?? httpConnect();
  return async (input, catalog, signal) => {
    const { tenant } = opts.principal;
    if (opts.count && (await overLimit(opts.count, `ask:${tenant}`, ASKS_PER_HOUR, HOUR))) throw new LimitError(`This account has asked ${ASKS_PER_HOUR} questions in the last hour, which is the limit. Try again later.`);
    const saved = await opts.accounts.model(tenant);
    if (!saved) throw new AccountError(`ragmap_ask writes its answers with your own model key and this account has none. Add it at ${opts.accountUrl}`);
    const privateSources = await opts.accounts.sources(tenant);
    const model = opts.model ? opts.model(saved.apiKey) : modelFor(saved);
    return ask({ ...input, principal: opts.principal, catalog, privateSources, model, connect, cache: opts.cache, rank: opts.rank, signal });
  };
}
