// Who may read what. Every source and every passage carries the tenant that owns it, and each stage of
// ragmap_ask (choosing servers, calling them, reading the cache, following up, building the prompt)
// checks it again through one function, so a passage can't reach a caller by a path that skipped the check.
import type { Catalog, Searchable, Server } from './data.js';

/** Sources anyone may read: the daily-checked list. */
export const PUBLIC = 'public';

export type Principal = { tenant: string };

export type Source = Searchable & {
  url: string;
  /** PUBLIC, or the tenant that added this source. */
  tenant: string;
  /** Credentials for a private source. Sent to this source's own origin only. */
  headers?: Record<string, string>;
};

export type Passage = {
  id: string;
  tenant: string;
  server: string;
  url: string;
  tool: string;
  text: string;
  retrievedAt: string;
};

export class AccessError extends Error {}

export const sourceId = (s: Pick<Source, 'tenant' | 'name'>) => `${s.tenant}:${s.name}`;
export const publicSource = (server: Server): Source => ({ ...server, tenant: PUBLIC });

// The public list as sources, made once per loaded list so its search index is reused across requests.
const publicSources = new WeakMap<Catalog, Source[]>();
function listed(catalog: Catalog): Source[] {
  let sources = publicSources.get(catalog);
  if (!sources) publicSources.set(catalog, (sources = catalog.servers.map(publicSource)));
  return sources;
}

/**
 * What one request may read, taken from the list and the caller's own sources as they are now.
 * `allows` is true only for a source that is still there: a server dropped from the list, or a private
 * source its owner removed, stops being readable even if an older result for it is still cached.
 */
export class Access {
  readonly sources: Source[];
  private readonly current = new Map<string, Source>();

  constructor(readonly principal: Principal, catalog: Catalog, privateSources: Source[] = []) {
    if (principal.tenant === PUBLIC && privateSources.length) throw new AccessError('an anonymous caller has no private sources');
    const own = privateSources.filter((s) => s.tenant !== PUBLIC && s.tenant === principal.tenant);
    const open = listed(catalog);
    this.sources = own.length ? [...own, ...open] : open;
    for (const s of this.sources) this.current.set(sourceId(s), s);
  }

  allows(item: { tenant: string; name?: string; server?: string }): boolean {
    if (item.tenant !== PUBLIC && item.tenant !== this.principal.tenant) return false;
    const name = item.name ?? item.server;
    return name !== undefined && this.current.has(`${item.tenant}:${name}`);
  }

  check<T extends { tenant: string; name?: string; server?: string }>(item: T): T {
    if (!this.allows(item)) throw new AccessError(`not readable by this caller: ${item.name ?? item.server}`);
    return item;
  }

  /** The current record for a source this caller may read. */
  source(tenant: string, name: string): Source | undefined {
    const found = this.current.get(`${tenant}:${name}`);
    return found && this.allows(found) ? found : undefined;
  }

  /** By name alone: the caller's own source first, then the public list. */
  byName(name: string): Source | undefined {
    return this.source(this.principal.tenant, name) ?? this.source(PUBLIC, name);
  }
}
