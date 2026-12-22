// Freshness probes against what users actually reach: the site's list, the copy the npm package reads,
// and the hosted MCP endpoint. A green daily job is not proof; these ask the live system.
//   tsx scripts/check-live.ts                      the list everywhere is under 36 hours old
//   tsx scripts/check-live.ts --removed a,b --added c --wait 900
//                                                  after a daily run: servers dropped today are gone from
//                                                  every surface and new ones are there, within the wait
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ageHours, DATA_URL, STALE_HOURS, type Catalog } from '../src/data.ts';

const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const list = (name: string) => (arg(name) ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const SITE = (arg('--site') ?? 'https://ragmap.xyz').replace(/\/$/, '');
const removed = list('--removed');
const added = list('--added');
const waitMs = Number(arg('--wait') ?? 0) * 1000;

async function getList(url: string): Promise<Catalog> {
  const resp = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { signal: AbortSignal.timeout(20000), headers: { 'cache-control': 'no-cache' } });
  if (!resp.ok) throw new Error(`${url} answered ${resp.status}`);
  return (await resp.json()) as Catalog;
}

async function hosted<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ name: 'ragmap-freshness', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${SITE}/mcp`)));
  try {
    return await run(client);
  } finally {
    await client.close().catch(() => {});
  }
}
const text = (result: any): string => result?.content?.[0]?.text ?? '';

async function problems(): Promise<string[]> {
  const out: string[] = [];
  const check = async (what: string, run: () => Promise<string | null>) => {
    try {
      const problem = await run();
      if (problem) out.push(`${what}: ${problem}`);
    } catch (err) {
      out.push(`${what}: ${(err as Error).message}`);
    }
  };
  const old = (c: Pick<Catalog, 'generatedAt'>) => (ageHours(c) > STALE_HOURS ? `list is ${ageHours(c).toFixed(0)} h old (limit ${STALE_HOURS} h), generated ${c.generatedAt}` : null);
  const names = (c: Catalog) => new Set(c.servers.map((s) => s.name));
  const diff = (c: Catalog) => {
    const have = names(c);
    const still = removed.filter((n) => have.has(n));
    const missing = added.filter((n) => !have.has(n));
    return [still.length ? `still lists removed: ${still.join(', ')}` : '', missing.length ? `does not list new: ${missing.join(', ')}` : ''].filter(Boolean).join('; ') || null;
  };

  await check('site servers.json', async () => {
    const c = await getList(`${SITE}/servers.json`);
    return old(c) ?? diff(c);
  });
  await check('GitHub copy read by the npm package', async () => {
    const c = await getList(DATA_URL);
    return old(c) ?? diff(c);
  });
  await check('hosted MCP endpoint', () =>
    hosted(async (client) => {
      const found = JSON.parse(text(await client.callTool({ name: 'ragmap_find', arguments: { limit: 1 } })));
      const stale = old({ generatedAt: found.checkedAt });
      if (stale) return stale;
      for (const name of removed) {
        const got = text(await client.callTool({ name: 'ragmap_get', arguments: { name } }));
        if (!/Not in the list/.test(got)) return `ragmap_get still returns removed server ${name}`;
      }
      for (const name of added) {
        const got = text(await client.callTool({ name: 'ragmap_get', arguments: { name } }));
        if (/Not in the list/.test(got)) return `ragmap_get does not know new server ${name}`;
      }
      return null;
    })
  );
  return out;
}

const deadline = Date.now() + waitMs;
for (;;) {
  const found = await problems();
  if (!found.length) {
    console.log(`fresh: ${SITE}, GitHub and the hosted endpoint agree${removed.length || added.length ? ` (${removed.length} removed, ${added.length} added checked)` : ''}`);
    process.exit(0);
  }
  if (Date.now() >= deadline) {
    console.error(found.join('\n'));
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 30000));
}
