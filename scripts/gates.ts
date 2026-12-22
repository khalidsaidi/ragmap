// Release gates that can be measured from the repository alone: freshness of the shipped data,
// retrieval on the labelled questions, and ranking latency. Exits 1 when one fails.
// The permission and citation gates are tests (test/ask.test.ts) and run with `npm test`.
import fs from 'node:fs/promises';
import { publicSource, type Source } from '../src/access.ts';
import { DEFAULT_LIMITS, keywordRanker, type Ranker } from '../src/ask.ts';
import { ageHours, STALE_HOURS, type Catalog } from '../src/data.ts';
import { localEmbedder } from '../src/embed.ts';
import { sourceText, textHash, toIndex, vectorRanker, type VectorsMeta } from '../src/vectors.ts';

const DATA = new URL('../data/', import.meta.url);
const P95_MS = 100;
const COLD_MS = 2000;

type Question = { slice: string; q: string; accept: string };
type Eval = { k: number; thresholds: Record<string, Record<string, number>>; questions: Question[] };

const failures: string[] = [];
const rows: string[] = [];
function gate(name: string, ok: boolean, detail: string) {
  rows.push(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(34)} ${detail}`);
  if (!ok) failures.push(name);
}
const note = (name: string, detail: string) => rows.push(`      ${name.padEnd(34)} ${detail}`);
const p95 = (ms: number[]) => [...ms].sort((a, b) => a - b)[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))];

async function measure(mode: string, rank: Ranker, sources: Source[], ev: Eval) {
  const cold0 = performance.now();
  await rank(sources, ev.questions[0].q, ev.k);
  const cold = performance.now() - cold0;
  const times: number[] = [];
  const pass: Record<string, [number, number]> = {};
  for (const q of ev.questions) {
    const accept = new RegExp(q.accept, 'i');
    let found: Source[] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      found = await rank(sources, q.q, ev.k);
      times.push(performance.now() - t0);
    }
    const hit = found.some((s) => accept.test(`${s.name}\t${s.knowledge}\t${s.topics.join(',')}`));
    const slot = (pass[q.slice] ??= [0, 0]);
    slot[1]++;
    if (hit) slot[0]++;
    else note(`  miss (${mode})`, q.q);
  }
  for (const [slice, [hits, total]] of Object.entries(pass)) {
    const need = ev.thresholds[mode]?.[slice];
    const detail = `${hits}/${total} in the first ${ev.k}`;
    if (need === undefined) note(`retrieval ${mode} ${slice}`, `${detail} (not held to a threshold)`);
    else gate(`retrieval ${mode} ${slice}`, hits / total >= need, `${detail}, needs ${Math.ceil(need * total)}`);
  }
  gate(`latency ${mode} rank p95`, p95(times) <= P95_MS, `${p95(times).toFixed(1)} ms, limit ${P95_MS} ms`);
  return cold;
}

async function main() {
  const keywordOnly = process.argv.includes('--keyword-only');
  const catalog = JSON.parse(await fs.readFile(new URL('servers.json', DATA), 'utf8')) as Catalog;
  const ev = JSON.parse(await fs.readFile(new URL('../eval/retrieval.json', import.meta.url), 'utf8')) as Eval;
  if (ev.k !== DEFAULT_LIMITS.maxServers) throw new Error(`eval k (${ev.k}) must be the number of servers ragmap_ask searches (${DEFAULT_LIMITS.maxServers})`);
  const sources = catalog.servers.map(publicSource);

  // Freshness of what would ship.
  // A branch carries the list from when it was cut, so pull requests pass --no-age; the daily job and the live probe hold the age.
  const age = ageHours(catalog);
  if (process.argv.includes('--no-age')) note('freshness list age', `${age.toFixed(1)} h old (not checked here)`);
  else gate('freshness list age', age <= STALE_HOURS, `${age.toFixed(1)} h old, limit ${STALE_HOURS} h`);
  const index = await (async () => {
    try {
      return toIndex(JSON.parse(await fs.readFile(new URL('vectors.json', DATA), 'utf8')) as VectorsMeta, new Uint8Array(await fs.readFile(new URL('vectors.bin', DATA))));
    } catch {
      return null;
    }
  })();
  if (!keywordOnly) {
    gate('freshness vectors match list', !!index && index.meta.generatedAt === catalog.generatedAt, index ? `vectors ${index.meta.generatedAt}, list ${catalog.generatedAt}` : 'no usable data/vectors.*');
    const covered = index ? catalog.servers.filter((s) => index.row.get(s.name)?.hash === textHash(sourceText(s))).length : 0;
    const stray = index ? index.meta.rows.filter(([name]) => !catalog.servers.some((s) => s.name === name)).length : 0;
    gate('freshness vectors cover list', covered === catalog.servers.length && stray === 0, `${covered}/${catalog.servers.length} servers have a current vector, ${stray} vectors for servers no longer listed`);
  }

  // Retrieval and latency, for each way of ranking that ships.
  const coldKeyword = await measure('keyword', keywordRanker, sources, ev);
  gate('latency keyword first query', coldKeyword <= COLD_MS, `${coldKeyword.toFixed(0)} ms including building the index, limit ${COLD_MS} ms`);
  if (!keywordOnly) {
    const embedder = localEmbedder();
    const load0 = performance.now();
    const ready = !!index && (await embedder.ready());
    gate('embedding model loads', ready, ready ? `${((performance.now() - load0) / 1000).toFixed(1)} s (once per process; the first run also downloads it)` : 'not available: install @huggingface/transformers, or pass --keyword-only');
    if (ready) {
      let mode = '';
      const rank = vectorRanker({ index: async () => index, embedder, fallback: keywordRanker, onMode: (m) => (mode = m) });
      await measure('vector', rank, sources, ev);
      gate('vector ranking is in use', mode === 'vector', `ranked by ${mode}`);
    }
  }

  console.log(rows.join('\n'));
  console.log(failures.length ? `\n${failures.length} gate(s) failed: ${failures.join('; ')}` : '\nAll gates passed.');
  process.exit(failures.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
