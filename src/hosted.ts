// ragmap_ask on the hosted endpoint: a signed-in account's own model key and own sources, kept
// encrypted, and the tool that uses them. Signing in is src/oidc.ts.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { Principal, Source } from './access.js';
import { ask, ResultCache, type Ranker } from './ask.js';
import type { Model } from './model.js';
import { checkKey, defaultModel, detectProvider, findModels, isProvider, modelFor, provider as providerInfo, providerId, providerName, type Provider } from './providers.js';
import { httpConnect, type Connect } from './remote.js';
import { parseSources, SourcesError } from './sources.js';
import type { AskTool, ManageTools, ModelsTool, Settings } from './tools.js';

// ---------- pointing MCP clients at sign-in ----------

/** What an MCP client reads to learn where to sign in (RFC 9728). */
export const resourceMetadata = (o: { resource: string; issuer: string }) => ({ resource: o.resource, authorization_servers: [o.issuer], scopes_supported: ['ask'], bearer_methods_supported: ['header'], resource_name: 'RAGMap' });
export const challenge = (metadataUrl: string) => `Bearer resource_metadata="${metadataUrl}"`;

// ---------- accounts ----------

/**
 * `keys` holds one sealed key per provider; `provider` and `model` say which one answers questions now.
 * `key` is the single key of an account saved before several were possible: it belongs to `provider`.
 */
export type AccountRecord = { key?: string; keys?: Record<string, string>; picked?: Record<string, string>; provider?: string; model?: string; sources?: string; updatedAt: number };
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

  /** Every key the account has saved, by provider. */
  private keysOf(tenant: string, record: AccountRecord | null): Record<Provider, string> {
    const out: Record<Provider, string> = {};
    const legacy = this.open(tenant, 'key', record?.key);
    if (legacy) out[isProvider(record?.provider) ? providerId(record.provider) : 'anthropic'] = legacy;
    // A key is sealed under the name it was saved with; it is listed under the provider's current id.
    for (const [saved, sealed] of Object.entries(record?.keys ?? {})) {
      const key = isProvider(saved) ? this.open(tenant, `key:${saved}`, sealed) : null;
      if (key) out[providerId(saved)] = key;
    }
    return out;
  }

  /** The key, provider and model for one question that names its own: the account must hold a key for that provider. */
  async modelNamed(tenant: string, pick: { provider?: string; model?: string }): Promise<{ provider: Provider; apiKey: string; model?: string }> {
    const record = await this.store.get(tenant);
    const keys = this.keysOf(tenant, record);
    const current = await this.model(tenant);
    if (pick.provider && !isProvider(pick.provider)) throw new AccountError(`RAGMap does not know a provider called ${pick.provider}. ragmap_models lists them.`);
    const provider = pick.provider ? providerId(pick.provider) : current?.provider;
    if (!provider || !keys[provider]) throw new AccountError(provider ? `This account has no ${providerName(provider)} key. Add one on the account page, or use a provider it has a key for.` : 'This account has no model key yet.');
    return { provider, apiKey: keys[provider], model: pick.model || (provider === current?.provider ? current.model : record?.picked?.[provider]) || undefined };
  }

  /** The key that answers questions now. */
  async key(tenant: string): Promise<string | null> {
    return (await this.model(tenant))?.apiKey ?? null;
  }

  async sources(tenant: string): Promise<Source[]> {
    const text = this.open(tenant, 'sources', (await this.store.get(tenant))?.sources);
    return text ? parseSources(text, tenant, null) : [];
  }

  /** The key, provider and model that answer questions now, or null when no key is saved. */
  async model(tenant: string): Promise<{ provider: Provider; apiKey: string; model?: string } | null> {
    const record = await this.store.get(tenant);
    const keys = this.keysOf(tenant, record);
    const active = isProvider(record?.provider) ? providerId(record.provider) : undefined;
    const provider = active && keys[active] ? active : Object.keys(keys)[0];
    if (!provider) return null;
    const model = provider === active ? record?.model : record?.picked?.[provider];
    return { provider, apiKey: keys[provider], model: model || undefined };
  }

  /**
   * Saves a key: for the provider named, or the one the key's own shape gives away. The key is checked
   * with the provider first. An account keeps one key per provider; the one just saved becomes the one in use.
   */
  async saveKey(tenant: string, key: string, opts: { provider?: string; model?: string; fetch?: typeof fetch } = {}): Promise<void> {
    const provider = opts.provider && isProvider(opts.provider) ? providerId(opts.provider) : detectProvider(key);
    if (!provider) throw new AccountError('RAGMap could not tell which provider that key is from. Choose the model you want first, then paste the key.');
    try {
      await checkKey(provider, key, opts.fetch);
    } catch (err) {
      throw new AccountError((err as Error).message);
    }
    const model = opts.model || defaultModel(provider) || '';
    if (!model) throw new AccountError(`${providerName(provider)} has no model RAGMap can use.`);
    await this.setKey(tenant, key, provider, provider === 'anthropic' && model === defaultModel('anthropic') ? '' : model);
  }

  /** The providers the account has a key for. */
  async providersWithKeys(tenant: string): Promise<Provider[]> {
    return Object.keys(this.keysOf(tenant, await this.store.get(tenant)));
  }

  /** Switches the model in use, to any model of any provider the account has a key for. */
  async setModel(tenant: string, model: string, provider?: string): Promise<void> {
    const record = await this.store.get(tenant);
    const keys = this.keysOf(tenant, record);
    const current = await this.model(tenant);
    if (!record || !current) throw new AccountError('Save a key first.');
    const target = provider && isProvider(provider) ? providerId(provider) : current.provider;
    if (!keys[target]) throw new AccountError(`Add a key from ${providerName(target)} to use its models.`);
    if (!/^[A-Za-z0-9][A-Za-z0-9._:\/@-]{1,119}$/.test(model)) throw new AccountError('That does not look like a model name.');
    await this.store.set(tenant, { ...record, provider: target, model, picked: { ...record.picked, [target]: model }, updatedAt: this.now() });
  }

  async setKey(tenant: string, key: string, given: string = 'anthropic', model: string = ''): Promise<void> {
    if (!isProvider(given)) throw new AccountError('RAGMap does not know that provider.');
    const provider = providerId(given);
    const name = providerName(provider);
    if (provider === 'anthropic' ? !/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key) : !/^[\x21-\x7e]{16,400}$/.test(key)) {
      throw new AccountError(provider === 'anthropic' ? 'That does not look like an Anthropic API key (it starts with sk-ant-).' : `That does not look like ${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name} API key.`);
    }
    if (model && !/^[A-Za-z0-9][A-Za-z0-9._:\/@-]{1,119}$/.test(model)) throw new AccountError('That does not look like a model name.');
    if (!model && !defaultModel(provider)) throw new AccountError(`Say which ${name} model to use.`);
    const record = (await this.store.get(tenant)) ?? { updatedAt: 0 };
    // Every key is stored the same way, under its provider's id; an older single key is moved in with the others.
    const keys: Record<string, string> = {};
    for (const [p, k] of Object.entries(this.keysOf(tenant, record))) keys[p] = this.seal(tenant, `key:${p}`, k);
    keys[provider] = this.seal(tenant, `key:${provider}`, key);
    const picked: Record<string, string> = {};
    for (const [p, m] of Object.entries(record.picked ?? {})) if (isProvider(p)) picked[providerId(p)] = m;
    if (isProvider(record.provider) && record.model) picked[providerId(record.provider)] = record.model;
    if (model) picked[provider] = model;
    else delete picked[provider];
    await this.store.set(tenant, { sources: record.sources, keys, picked, provider, model: model || undefined, updatedAt: this.now() });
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

  /** Removes one provider's key (the one in use when none is named). Another saved key, if any, takes over. */
  async removeKey(tenant: string, provider?: string): Promise<void> {
    const record = await this.store.get(tenant);
    const current = await this.model(tenant);
    if (!record || !current) return;
    const target = provider && isProvider(provider) ? providerId(provider) : current.provider;
    const keys = this.keysOf(tenant, record);
    delete keys[target];
    const sealed: Record<string, string> = {};
    for (const [p, key] of Object.entries(keys)) sealed[p] = this.seal(tenant, `key:${p}`, key);
    const picked: Record<string, string> = {};
    for (const [p, m] of Object.entries(record.picked ?? {})) if (isProvider(p)) picked[providerId(p)] = m;
    if (current.model) picked[current.provider] = current.model;
    delete picked[target];
    const next = target === current.provider ? Object.keys(sealed)[0] : current.provider;
    await this.store.set(tenant, { sources: record.sources, ...(next ? { keys: sealed, picked, provider: next, model: picked[next] || undefined } : {}), updatedAt: this.now() });
  }

  remove(tenant: string): Promise<void> {
    return this.store.delete(tenant);
  }

  /** What the account page shows. Never the key, never header values. */
  async status(tenant: string) {
    const record = await this.store.get(tenant);
    const saved = await this.model(tenant);
    const keys = this.keysOf(tenant, record);
    const model = saved ? saved.model ?? defaultModel(saved.provider) : null;
    return {
      hasKey: !!saved,
      keyEnding: saved ? saved.apiKey.slice(-4) : null,
      provider: saved ? saved.provider : null,
      providerName: saved ? providerName(saved.provider) : null,
      model,
      modelName: saved ? providerInfo(saved.provider)?.models.find((m) => m.id === model)?.name ?? model : null,
      keys: Object.keys(keys).map((p) => ({ provider: p, name: providerName(p), ending: keys[p].slice(-4) })),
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
    const current = await opts.accounts.model(tenant);
    if (!current) throw new AccountError(`ragmap_ask writes its answers with your own model key and this account has none. Add it at ${opts.accountUrl}`);
    const saved = input.provider || input.model ? await opts.accounts.modelNamed(tenant, { provider: input.provider, model: input.model }) : current;
    const privateSources = await opts.accounts.sources(tenant);
    const model = opts.model ? opts.model(saved.apiKey) : modelFor(saved);
    return ask({ ...input, principal: opts.principal, catalog, privateSources, model, connect, cache: opts.cache, rank: opts.rank, signal });
  };
}

/** What the models tool answers for a signed-in account: a provider is usable when the account holds a key for it. */
export function hostedModels(opts: { accounts: Accounts; principal: Principal; accountUrl: string }): ModelsTool {
  return async ({ search, provider, limit }) => {
    const { tenant } = opts.principal;
    const withKey = await opts.accounts.providersWithKeys(tenant);
    const current = await opts.accounts.model(tenant);
    const models = findModels({ search, providers: provider ? [provider] : search ? undefined : withKey.length ? withKey : undefined, limit });
    return {
      inUse: current ? { provider: current.provider, model: current.model ?? defaultModel(current.provider) ?? '' } : null,
      providersWithAKey: withKey,
      models: models.map((m) => ({ ...m, hasKey: withKey.includes(m.provider) })),
      note: `To use a model for one answer, pass its provider and model to ragmap_ask; ragmap_set_model changes it for good. A provider needs a key first: ragmap_add_key saves one the user gives you, or they add it at ${opts.accountUrl}.`
    };
  };
}

/** Changing the model and keys from an assistant the account's owner connected. A key saved here is never returned. */
export function hostedManage(opts: { accounts: Accounts; principal: Principal; fetch?: typeof fetch }): ManageTools {
  const { tenant } = opts.principal;
  const settings = async (): Promise<Settings> => {
    const current = await opts.accounts.model(tenant);
    return { inUse: current ? { provider: current.provider, model: current.model ?? defaultModel(current.provider) ?? '' } : null, providersWithAKey: await opts.accounts.providersWithKeys(tenant) };
  };
  return {
    async setModel({ provider, model }) {
      if (provider && !isProvider(provider)) throw new AccountError(`RAGMap does not know a provider called ${provider}. ragmap_models lists them.`);
      await opts.accounts.setModel(tenant, model, provider);
      return settings();
    },
    async addKey({ key, provider, model }) {
      if (provider && !isProvider(provider)) throw new AccountError(`RAGMap does not know a provider called ${provider}. ragmap_models lists them.`);
      if (!provider && !detectProvider(key.trim())) throw new AccountError('RAGMap could not tell which provider that key is from. Pass the provider id as well (ragmap_models lists them).');
      await opts.accounts.saveKey(tenant, key.trim(), { provider, model, fetch: opts.fetch });
      return settings();
    },
    async removeKey({ provider }) {
      if (!isProvider(provider)) throw new AccountError(`RAGMap does not know a provider called ${provider}.`);
      if (!(await opts.accounts.providersWithKeys(tenant)).includes(providerId(provider))) throw new AccountError(`This account has no ${providerName(provider)} key.`);
      await opts.accounts.removeKey(tenant, provider);
      return settings();
    }
  };
}
