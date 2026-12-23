// ragmap_ask: find the servers that know, search them, and answer with a quote behind every claim.
// Nothing here knows about Anthropic, HTTP or files: the model, the connector and the sources are passed in.
import { createHash } from 'node:crypto';
import { Access, PUBLIC, sourceId, type Passage, type Principal, type Source } from './access.js';
import { rankKeyword, staleness, words, type Catalog } from './data.js';
import type { Model, PlannedCall } from './model.js';
import type { Connect, Remote, RemoteTool } from './remote.js';

export type Ranker = (sources: Source[], question: string, limit: number, signal?: AbortSignal) => Promise<Source[]>;
export const keywordRanker: Ranker = async (sources, question, limit) => rankKeyword(sources, question).slice(0, limit).map((s) => s.item);

export type Limits = {
  /** Servers searched for one question. */
  maxServers: number;
  /** Servers the ranking shortlists for the model to choose from, when the model can choose. */
  shortlist: number;
  /** Tool calls across those servers, per round. */
  maxCalls: number;
  maxToolsPerServer: number;
  /** Time one server gets to connect, list its tools or answer a call. */
  serverTimeoutMs: number;
  /** Time the whole question gets. */
  deadlineMs: number;
  /** Characters kept from one tool result. */
  passageChars: number;
  /** Characters of passages sent to the model in the final request, whatever was retrieved. */
  contextChars: number;
  cacheMs: number;
};

export const DEFAULT_LIMITS: Limits = {
  maxServers: 4,
  shortlist: 120,
  maxCalls: 6,
  maxToolsPerServer: 12,
  serverTimeoutMs: 8000,
  // Under the 60 seconds many MCP clients wait for a tool call.
  deadlineMs: 45000,
  passageChars: 12000,
  contextChars: 60000,
  cacheMs: 10 * 60 * 1000
};

type Cached = { tenant: string; server: string; text: string; at: number };

/** Tool results, kept per source and per tenant. A hit is still checked against what the caller may read now. */
export class ResultCache {
  private readonly entries = new Map<string, Cached>();
  constructor(private readonly max = 500) {}

  static key(source: Source, tool: string, args: unknown, listVersion: string): string {
    const credentials = createHash('sha256').update(JSON.stringify(Object.entries(source.headers ?? {}).sort())).digest('hex').slice(0, 12);
    return [sourceId(source), credentials, tool, stable(args), listVersion].join('\n');
  }

  get(key: string, access: Access, maxAgeMs: number, now: number): string | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    if (now - hit.at > maxAgeMs || !access.allows(hit)) {
      if (now - hit.at > maxAgeMs) this.entries.delete(key);
      return undefined;
    }
    return hit.text;
  }

  set(key: string, source: Source, text: string, now: number): void {
    if (this.entries.size >= this.max) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, { tenant: source.tenant, server: source.name, text, at: now });
  }

  /** Drop everything a tenant's source produced, e.g. when the source is removed. */
  forget(tenant: string, server?: string): void {
    for (const [key, e] of this.entries) if (e.tenant === tenant && (server === undefined || e.server === server)) this.entries.delete(key);
  }
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

// Listed servers were chosen for retrieval, but many also have tools that change something
// (refresh an index, clear a cache, submit a form). ragmap_ask only ever calls tools that read.
const CHANGES = new Set(['add', 'apply', 'book', 'buy', 'cancel', 'clear', 'create', 'delete', 'deploy', 'edit', 'execute', 'generate', 'import', 'insert', 'invalidate', 'login', 'order', 'patch', 'pay', 'post', 'publish', 'purchase', 'put', 'refresh', 'register', 'remove', 'reset', 'run', 'save', 'send', 'set', 'sign', 'store', 'submit', 'subscribe', 'sync', 'trigger', 'unsubscribe', 'update', 'upload', 'warm', 'warmup', 'write']);
const READS = /search|query|retriev|lookup|look_up|find|ask|answer|recall|semantic|rag|knowledge|docs?|research|reference|get|list|read|fetch|browse/i;

export function readsOnly(tool: Pick<RemoteTool, 'name' | 'description' | 'readOnly'>): boolean {
  if (tool.readOnly === false) return false;
  const parts = tool.name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[^a-z0-9]+/);
  if (parts.some((p) => CHANGES.has(p))) return false;
  return tool.readOnly === true || READS.test(`${tool.name} ${tool.description}`);
}

export type AskInput = {
  question: string;
  principal: Principal;
  catalog: Catalog;
  /** The caller's own sources. Ignored unless they belong to this principal. */
  privateSources?: Source[];
  model: Model;
  connect: Connect;
  rank?: Ranker;
  cache?: ResultCache;
  /** Search only these servers, by name, instead of choosing. */
  servers?: string[];
  /** 'own': only the caller's own sources, so the question is sent to no third party. 'public': only the list. */
  scope?: 'all' | 'own' | 'public';
  /** One more round: after the first results, fetch what they point to (a full document, a second page). */
  expand?: boolean;
  limits?: Partial<Limits>;
  /** Told what is happening as it happens, for a person watching. */
  onProgress?: (event: Progress) => void;
  signal?: AbortSignal;
  now?: () => number;
};

export type Progress =
  | { stage: 'servers'; servers: Array<{ name: string; knowledge: string; own: boolean }> }
  | { stage: 'searching'; reachable: number; of: number }
  | { stage: 'found'; results: number; again: boolean }
  | { stage: 'looking-again' }
  | { stage: 'writing' };

export type AskResult = {
  answer: string;
  /** True when the servers returned nothing that answers the question. The answer then says so. */
  insufficient: boolean;
  reason?: string;
  claims: Array<{ text: string; cites: Array<{ source: number; quote: string }> }>;
  sources: Array<{ n: number; server: string; url: string; tool: string; retrievedAt: string; private: boolean }>;
  /** Claims the model wrote whose quotes were not in the passages. They are left out of the answer. */
  unsupportedClaimsDropped: number;
  /** Passages retrieved but not sent to the model because the prompt was full. */
  passagesLeftOut: number;
  consulted: Array<{ server: string; ok: boolean; ms: number; calls?: number; error?: string }>;
  timings: { selectMs: number; connectMs: number; planMs: number; searchMs: number; answerMs: number; totalMs: number };
  checkedAt: string;
  stale?: true;
  ageHours?: number;
};

type Open = { source: Source; remote: Remote; tools: RemoteTool[] };

const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** A citation counts only if its quote is in the passage it names, and is more than a word or two. */
export function supported(quote: string, passage: string): boolean {
  const q = fold(quote);
  return q.length >= 12 && words(q).length >= 2 && fold(passage).includes(q);
}

export async function ask(input: AskInput): Promise<AskResult> {
  const limits = { ...DEFAULT_LIMITS, ...input.limits };
  const clock = input.now ?? Date.now;
  const started = performance.now();
  const timings = { selectMs: 0, connectMs: 0, planMs: 0, searchMs: 0, answerMs: 0, totalMs: 0 };
  const consulted: AskResult['consulted'] = [];
  // A plain timer, so the deadline fires even when nothing else is keeping the process busy.
  const timeUp = new AbortController();
  const timer = setTimeout(() => timeUp.abort(new Error('time limit')), limits.deadlineMs);
  const deadline = timeUp.signal;
  const signal = input.signal ? AbortSignal.any([input.signal, deadline]) : deadline;
  const access = new Access(input.principal, input.catalog, input.privateSources);
  const opened: Open[] = [];
  let passagesLeftOut = 0;

  const done = (partial: Pick<AskResult, 'answer' | 'insufficient'> & Partial<AskResult>): AskResult => {
    timings.totalMs = Math.round(performance.now() - started);
    return {
      claims: [],
      sources: [],
      unsupportedClaimsDropped: 0,
      passagesLeftOut,
      consulted,
      timings,
      checkedAt: input.catalog.generatedAt,
      ...staleness(input.catalog, clock()),
      ...partial
    };
  };
  const nothing = (reason: string) => done({ answer: `No answer: ${reason}.`, insufficient: true, reason });
  async function timed<T>(slot: keyof typeof timings, run: () => Promise<T>): Promise<T> {
    const t0 = performance.now();
    try {
      return await run();
    } finally {
      timings[slot] += Math.round(performance.now() - t0);
    }
  }

  try {
    // 1. Which servers. Only ones this caller may read are ever candidates.
    const inScope = (s: Source) => input.scope === 'own' ? s.tenant !== PUBLIC : input.scope === 'public' ? s.tenant === PUBLIC : true;
    const pick = (found: Source[], limit = limits.maxServers): Source[] => {
      const byName = new Map<string, Source>();
      for (const s of found) if (access.allows(s) && inScope(s) && !byName.has(s.name)) byName.set(s.name, s);
      return [...byName.values()].slice(0, limit);
    };
    const chosen = await timed('selectMs', async () => {
      const pool = input.scope && input.scope !== 'all' ? access.sources.filter(inScope) : access.sources;
      if (input.servers?.length) return pick(input.servers.map((name) => access.byName(name)).filter((s): s is Source => !!s));
      if (!pool.length) return [];
      const rank = input.rank ?? keywordRanker;
      if (!input.model.select) return pick(await rank(pool, input.question, limits.maxServers, signal));
      // Ranking finds the neighbourhood; the model, reading what each server knows, picks within it.
      const shortlist = pick(await rank(pool, input.question, limits.shortlist, signal), limits.shortlist);
      if (shortlist.length <= 1) return shortlist;
      const names = await input.model.select({ question: input.question, candidates: shortlist.map((s) => ({ server: s.name, knowledge: s.knowledge })), max: limits.maxServers }, signal).catch((err) => {
        if (signal.aborted || (err as { userFacing?: boolean }).userFacing) throw err;
        return [] as string[];
      });
      // Only servers from the shortlist count, whatever names come back.
      // The model's picks first, then the top of the ranking to fill the remaining places: one server
      // alone may be down or return nothing.
      const chosen = names.map((n) => shortlist.find((s) => s.name === n)).filter((s): s is Source => !!s);
      return pick([...chosen, ...shortlist]);
    });
    const tell = (event: Progress) => { try { input.onProgress?.(event); } catch { /* a listener must never break the answer */ } };
    if (!chosen.length && input.scope === 'own') return nothing('none of your own sources matches the question');
    if (!chosen.length) return nothing(input.servers?.length ? 'none of the named servers is in the list or among your own sources' : 'no server in the list matches the question');

    tell({ stage: 'servers', servers: chosen.map((c) => ({ name: c.name, knowledge: c.knowledge, own: c.tenant !== PUBLIC })) });

    // 2. Connect and read each server's tools now. For a listed server this is also today's check
    //    that it still answers with no key.
    await timed('connectMs', () =>
      Promise.all(
        chosen.map(async (source) => {
          const t0 = performance.now();
          const ms = () => Math.round(performance.now() - t0);
          let remote: Remote | undefined;
          try {
            remote = await input.connect(access.check(source), { timeoutMs: limits.serverTimeoutMs, signal });
            const tools = (await remote.tools()).filter(readsOnly).slice(0, limits.maxToolsPerServer);
            if (!tools.length) {
              await remote.close();
              consulted.push({ server: source.name, ok: false, ms: ms(), error: 'no read-only search tool' });
              return;
            }
            opened.push({ source, remote, tools });
            consulted.push({ server: source.name, ok: true, ms: ms(), calls: 0 });
          } catch (err) {
            await remote?.close();
            consulted.push({ server: source.name, ok: false, ms: ms(), error: String((err as Error).message ?? err).slice(0, 200) });
          }
        })
      )
    );
    signal.throwIfAborted();
    tell({ stage: 'searching', reachable: opened.length, of: chosen.length });
    if (!opened.length) return nothing('none of the matching servers could be reached');

    const open = new Map(opened.map((o) => [o.source.name, o]));
    const planServers = opened.map((o) => ({
      server: o.source.name,
      knowledge: o.source.knowledge,
      tools: o.tools.map((t) => ({ name: t.name, description: t.description.slice(0, 300), inputSchema: t.inputSchema }))
    }));
    const passages: Passage[] = [];
    const ran = new Set<string>();

    // Runs the calls the model asked for. Each is checked again: the server must be one opened for
    // this request and still readable by this caller, and the tool one of its read-only tools.
    async function search(calls: PlannedCall[]): Promise<void> {
      const valid: Array<{ o: Open; call: PlannedCall; key: string }> = [];
      for (const call of calls) {
        const o = open.get(call.server);
        if (!o || !access.allows(o.source) || !o.tools.some((t) => t.name === call.tool)) continue;
        const key = ResultCache.key(o.source, call.tool, call.arguments, input.catalog.generatedAt);
        if (ran.has(key)) continue;
        ran.add(key);
        valid.push({ o, call, key });
        if (valid.length >= limits.maxCalls) break;
      }
      const results = await Promise.all(
        valid.map(async ({ o, call, key }) => {
          const entry = consulted.find((c) => c.server === o.source.name)!;
          try {
            let text = input.cache?.get(key, access, limits.cacheMs, clock());
            if (text === undefined) {
              text = await o.remote.call(call.tool, call.arguments);
              input.cache?.set(key, o.source, text, clock());
            }
            entry.calls = (entry.calls ?? 0) + 1;
            return { o, call, text };
          } catch (err) {
            entry.error = String((err as Error).message ?? err).slice(0, 200);
            return null;
          }
        })
      );
      for (const r of results) {
        if (!r || !r.text.trim()) continue;
        passages.push({
          id: `p${passages.length + 1}`,
          tenant: r.o.source.tenant,
          server: r.o.source.name,
          url: r.o.source.url,
          tool: r.call.tool,
          text: r.text.slice(0, limits.passageChars),
          retrievedAt: new Date(clock()).toISOString()
        });
      }
    }

    // 3. Plan and search.
    const first = await timed('planMs', () => input.model.plan({ question: input.question, servers: planServers, maxCalls: limits.maxCalls }, signal));
    await timed('searchMs', () => search(first));
    signal.throwIfAborted();
    tell({ stage: 'found', results: passages.length, again: false });

    // What a passage points to, or what the first searches missed, fetched under the same checks.
    let followedUp = false;
    async function followUp(): Promise<number> {
      followedUp = true;
      tell({ stage: 'looking-again' });
      const before = passages.length;
      const seen = passages.map((p) => ({ id: p.id, server: p.server, excerpt: p.text.slice(0, 1500) }));
      const more = await timed('planMs', () => input.model.plan({ question: input.question, servers: planServers, maxCalls: limits.maxCalls, seen }, signal));
      await timed('searchMs', () => search(more));
      signal.throwIfAborted();
      tell({ stage: 'found', results: passages.length, again: true });
      return passages.length - before;
    }

    // 4. Optional follow-up, asked for by the caller.
    if (input.expand && passages.length) await followUp();

    const sources: AskResult['sources'] = [];
    const claims: AskResult['claims'] = [];
    let unsupportedClaimsDropped = 0;
    let draft = { insufficient: true, claims: [] } as Awaited<ReturnType<Model['answer']>>;
    for (;;) {
      // 5. Build the prompt: only passages this caller may read right now, within the context ceiling.
      //    When the prompt is full, the newest passages are kept: they were fetched knowing what was missing.
      const prompt: Passage[] = [];
      let used = 0;
      passagesLeftOut = 0;
      for (const p of followedUp ? [...passages].reverse() : passages) {
        if (!access.allows(p)) continue;
        if (used + p.text.length > limits.contextChars) {
          passagesLeftOut++;
          continue;
        }
        used += p.text.length;
        prompt.push(p);
      }
      prompt.sort((x, y) => Number(x.id.slice(1)) - Number(y.id.slice(1)));
      if (!prompt.length) return nothing('the servers returned nothing for this question');

      // 6. Answer, then keep only what the passages back.
      tell({ stage: 'writing' });
      draft = await timed('answerMs', () => input.model.answer({ question: input.question, passages: prompt.map((p) => ({ id: p.id, server: p.server, text: p.text })) }, signal));
      const byId = new Map(prompt.map((p) => [p.id, p]));
      const numbered = new Map<string, number>();
      for (const claim of draft.insufficient ? [] : draft.claims) {
        const cites: Array<{ source: number; quote: string }> = [];
        for (const c of claim.citations) {
          const p = byId.get(c.passage);
          if (!p || !supported(c.quote, p.text)) continue;
          if (!numbered.has(p.id)) {
            numbered.set(p.id, sources.length + 1);
            sources.push({ n: sources.length + 1, server: p.server, url: p.url, tool: p.tool, retrievedAt: p.retrievedAt, private: p.tenant !== PUBLIC });
          }
          cites.push({ source: numbered.get(p.id)!, quote: c.quote.trim() });
        }
        if (cites.length && claim.text.trim()) claims.push({ text: claim.text.trim(), cites });
        else unsupportedClaimsDropped++;
      }
      // 7. Nothing usable from the first searches: try once more, seeing what came back, if there is
      //    time, and answer again only if that found something new.
      if (claims.length || followedUp || performance.now() - started > limits.deadlineMs / 2) break;
      if (!(await followUp())) break;
      sources.length = 0;
    }
    if (!claims.length) {
      const reason = draft.insufficient ? 'the passages retrieved do not contain the answer' : 'no statement could be backed by a quote from the passages';
      return done({ answer: `No answer: ${reason}.`, insufficient: true, reason, unsupportedClaimsDropped });
    }
    const answer = claims.map((c) => `${c.text} ${[...new Set(c.cites.map((x) => x.source))].map((n) => `[${n}]`).join('')}`).join(' ');
    return done({ answer, insufficient: false, claims, sources, unsupportedClaimsDropped });
  } catch (err) {
    if (deadline.aborted) return nothing(`the ${Math.round(limits.deadlineMs / 1000)}-second time limit was reached`);
    throw err;
  } finally {
    clearTimeout(timer);
    await Promise.all(opened.map((o) => o.remote.close().catch(() => {})));
  }
}
