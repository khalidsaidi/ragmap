import fs from 'node:fs/promises';

export const DATA_URL = 'https://raw.githubusercontent.com/khalidsaidi/ragmap/main/data/servers.json';

export type Server = {
  name: string;
  title: string | null;
  description: string | null;
  url: string;
  knowledge: string;
  topics: string[];
  tools: string[];
  repository: string | null;
  lastOk: string;
  /** Day the server first made the list; null for servers listed before this was tracked. */
  added?: string | null;
};

export type Catalog = {
  generatedAt: string;
  source: string;
  count: number;
  servers: Server[];
  /** Set by loadCatalog, never written to the data file: where this copy came from. */
  origin?: 'live' | 'bundled';
};

/** A list older than this has missed a daily check. */
export const STALE_HOURS = 36;

export function ageHours(catalog: Pick<Catalog, 'generatedAt'>, now = Date.now()): number {
  const at = Date.parse(catalog.generatedAt);
  return Number.isFinite(at) ? Math.max(0, (now - at) / 3600000) : Infinity;
}

/** What a caller should know when the list is old: nothing when it is fresh. */
export function staleness(catalog: Catalog, now = Date.now()): { stale: true; ageHours: number; origin: string } | Record<string, never> {
  const age = ageHours(catalog, now);
  return age > STALE_HOURS ? { stale: true, ageHours: Math.round(age), origin: catalog.origin ?? 'unknown' } : {};
}

const STOPWORDS = new Set(['a', 'an', 'and', 'about', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'me', 'my', 'i', 'need', 'find', 'server', 'servers', 'mcp', 'search', 'that', 'which', 'who', 'knows']);

// ASCII words as before, plus runs of letters in any other script, with accents folded
// ("régulation" matches "regulation"). A script change starts a new word ("API文档" is "api", "文档").
const WORD = /[a-z0-9]+|(?:(?![a-z0-9])[\p{L}\p{N}])+/gu;
export function words(text: string): string[] {
  const folded = text.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase();
  return (folded.match(WORD) ?? []).filter((w) => (w.length > 1 || w > '\u2e7f') && !STOPWORDS.has(w));
}

// Fresh data from GitHub when reachable, otherwise the copy bundled in the package.
export async function loadCatalog(opts: { url?: string; bundledPath: URL; timeoutMs?: number }): Promise<Catalog> {
  try {
    const resp = await fetch(opts.url ?? DATA_URL, { signal: AbortSignal.timeout(opts.timeoutMs ?? 3000) });
    if (resp.ok) {
      const catalog = (await resp.json()) as Catalog;
      if (Array.isArray(catalog?.servers)) return { ...catalog, origin: 'live' };
    }
  } catch {
    // offline or blocked: use the bundled copy
  }
  return { ...(JSON.parse(await fs.readFile(opts.bundledPath, 'utf8')) as Catalog), origin: 'bundled' };
}

/** What keyword search reads: a listed server, or a private source described the same way. */
export type Searchable = Pick<Server, 'name' | 'title' | 'description' | 'knowledge' | 'topics' | 'tools'>;
type Indexed<T> = { item: T; fields: Array<[Set<string>, number]> };

function fields(server: Searchable): Array<[Set<string>, number]> {
  return [
    [new Set(words(server.topics.join(' '))), 3],
    [new Set(words(server.knowledge)), 2],
    [new Set(words(`${server.name} ${server.title ?? ''} ${server.description ?? ''}`)), 1],
    [new Set(words(server.tools.join(' '))), 1]
  ];
}

// One index per list, built on first use: the list is the same array for every query until it is reloaded.
const indexes = new WeakMap<object, Indexed<any>[]>();
function indexOf<T extends Searchable>(items: T[]): Indexed<T>[] {
  let index = indexes.get(items);
  if (!index) {
    index = items.map((item) => ({ item, fields: fields(item) }));
    indexes.set(items, index);
  }
  return index;
}

function matches(have: Set<string>, w: string): boolean {
  if (have.has(w)) return true;
  if (w.length <= 3) return false;
  for (const h of have) if (h.length > 3 && (h.startsWith(w) || w.startsWith(h))) return true;
  return false;
}

/** Every item that matches at least one word of the need, best first. */
export function rankKeyword<T extends Searchable>(items: T[], need: string): Array<{ item: T; score: number }> {
  const query = words(need);
  if (!query.length) return [];
  const indexed = indexOf(items);
  // Which query words each item has, per field, worked out once.
  const hits = indexed.map(({ fields }) => fields.map(([have]) => query.map((w) => matches(have, w))));
  // Rare words say more about what is needed than common ones like "documentation".
  const rarity = query.map((_, q) => {
    const df = hits.filter((perField) => perField.some((f) => f[q])).length;
    return Math.log((indexed.length + 1) / (df + 1)) + 1;
  });
  const scored: Array<{ item: T; score: number }> = [];
  indexed.forEach(({ item, fields }, i) => {
    let score = 0;
    fields.forEach(([, weight], f) => query.forEach((_, q) => { if (hits[i][f][q]) score += weight * rarity[q]; }));
    if (score > 0) scored.push({ item, score });
  });
  return scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
}

export function findServers(catalog: Catalog, need: string | undefined, limit = 10): Server[] {
  if (!words(need ?? '').length) return catalog.servers.slice(0, limit);
  return rankKeyword(catalog.servers, need!).slice(0, limit).map((s) => s.item);
}

export function getServer(catalog: Catalog, name: string): Server | undefined {
  return catalog.servers.find((s) => s.name === name);
}

export function installConfig(server: Server) {
  const key = server.name.split('/').pop()!.replace(/[^a-zA-Z0-9_.-]/g, '_');
  return {
    claudeCode: `claude mcp add --transport http ${key} ${server.url}`,
    json: { mcpServers: { [key]: { type: 'http', url: server.url } } }
  };
}
