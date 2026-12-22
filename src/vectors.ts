// Ranking by meaning. The daily job embeds every listed server (data/vectors.bin + data/vectors.json);
// a question is embedded when asked and compared with all of them. This finds servers when the question
// shares no words with the list ("seismic activity" for an earthquake server) or is not in English.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { PUBLIC, type Source } from './access.js';
import type { Ranker } from './ask.js';
import { rankKeyword, type Searchable } from './data.js';
import { EMBED_DIMS, EMBED_MODEL, type Embedder } from './embed.js';

export const VECTORS_META_URL = 'https://raw.githubusercontent.com/khalidsaidi/ragmap/main/data/vectors.json';
export const VECTORS_BIN_URL = 'https://raw.githubusercontent.com/khalidsaidi/ragmap/main/data/vectors.bin';

/** What is embedded for a server. Build and query must agree, so both use this. */
export const sourceText = (s: Searchable) => `${s.knowledge}. ${s.topics.join(', ')}. ${s.description ?? ''}`.slice(0, 600);
export const textHash = (text: string) => createHash('sha256').update(`${EMBED_MODEL}\n${text}`).digest('hex').slice(0, 16);

export type VectorsMeta = { model: string; dims: number; generatedAt: string; rows: Array<[name: string, hash: string]> };
export type VectorIndex = { meta: VectorsMeta; data: Int8Array; row: Map<string, { hash: string; at: number }> };

export function toIndex(meta: VectorsMeta, bytes: Uint8Array): VectorIndex | null {
  if (meta?.model !== EMBED_MODEL || meta.dims !== EMBED_DIMS || !Array.isArray(meta.rows) || bytes.byteLength !== meta.rows.length * meta.dims) return null;
  const data = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { meta, data, row: new Map(meta.rows.map(([name, hash], at) => [name, { hash, at }])) };
}

/** Unit vectors as one signed byte per number: a quarter of the size, and the same ranking on the labelled set. */
export function quantize(vectors: Float32Array[]): Int8Array {
  const out = new Int8Array(vectors.length * EMBED_DIMS);
  vectors.forEach((v, r) => { for (let i = 0; i < EMBED_DIMS; i++) out[r * EMBED_DIMS + i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127))); });
  return out;
}

// Fresh from GitHub when reachable, otherwise the copy shipped in the package; null when neither is usable.
export async function loadVectors(opts: { metaUrl?: string; binUrl?: string; bundledDir: URL; timeoutMs?: number }): Promise<VectorIndex | null> {
  try {
    const signal = AbortSignal.timeout(opts.timeoutMs ?? 4000);
    const [meta, bin] = await Promise.all([fetch(opts.metaUrl ?? VECTORS_META_URL, { signal }), fetch(opts.binUrl ?? VECTORS_BIN_URL, { signal })]);
    if (meta.ok && bin.ok) {
      const index = toIndex((await meta.json()) as VectorsMeta, new Uint8Array(await bin.arrayBuffer()));
      if (index) return index;
    }
  } catch {
    // offline, blocked, or the two files were fetched across a daily update: use the bundled pair
  }
  try {
    const meta = JSON.parse(await fs.readFile(new URL('vectors.json', opts.bundledDir), 'utf8')) as VectorsMeta;
    return toIndex(meta, new Uint8Array(await fs.readFile(new URL('vectors.bin', opts.bundledDir))));
  } catch {
    return null;
  }
}

const hashes = new WeakMap<object, string>();
function hashOf(s: Source): string {
  let h = hashes.get(s);
  if (!h) hashes.set(s, (h = textHash(sourceText(s))));
  return h;
}

/**
 * Ranks by vector when it can, by words when it can't: no embedding model on this machine, no vector
 * file, or a vector file that covers less of the current list than `minCoverage`.
 * Only the sources passed in are ranked, so a server dropped from the list can't come back through an
 * old vector file. A listed server too new to have a vector is still found by its words.
 */
export function vectorRanker(opts: { index: () => Promise<VectorIndex | null>; embedder: Embedder; fallback: Ranker; minCoverage?: number; onMode?: (mode: 'vector' | 'keyword') => void }): Ranker {
  const ownVectors = new Map<string, Float32Array>();
  return async (sources, question, limit, signal) => {
    const index = await opts.index();
    const listed = sources.filter((s) => s.tenant === PUBLIC);
    const covered = index ? listed.filter((s) => index.row.get(s.name)?.hash === hashOf(s)) : [];
    if (!index || covered.length < listed.length * (opts.minCoverage ?? 0.95) || !(await opts.embedder.ready())) {
      opts.onMode?.('keyword');
      return opts.fallback(sources, question, limit, signal);
    }
    opts.onMode?.('vector');
    // The caller's own sources are few: they are embedded here, once per text.
    const own = sources.filter((s) => s.tenant !== PUBLIC);
    const missing = own.filter((s) => !ownVectors.has(hashOf(s)));
    if (missing.length) (await opts.embedder.embed(missing.map((s) => `passage: ${sourceText(s)}`))).forEach((v, i) => ownVectors.set(hashOf(missing[i]), v));
    const [q] = await opts.embedder.embed([`query: ${question}`]);

    const scored: Array<{ s: Source; score: number }> = [];
    const { data } = index;
    for (const s of covered) {
      const at = index.row.get(s.name)!.at * EMBED_DIMS;
      let dot = 0;
      for (let i = 0; i < EMBED_DIMS; i++) dot += q[i] * data[at + i];
      scored.push({ s, score: dot / 127 });
    }
    for (const s of own) {
      const v = ownVectors.get(hashOf(s))!;
      let dot = 0;
      for (let i = 0; i < EMBED_DIMS; i++) dot += q[i] * v[i];
      scored.push({ s, score: dot });
    }
    const ranked = scored.sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name)).slice(0, limit).map((x) => x.s);
    // A server added since the vectors were built has no vector yet: if the words put it first, it gets the last place.
    if (covered.length < listed.length) {
      const top = rankKeyword(sources, question)[0]?.item;
      if (top && top.tenant === PUBLIC && index.row.get(top.name)?.hash !== hashOf(top) && !ranked.includes(top)) ranked.splice(Math.max(0, limit - 1), 1, top);
    }
    return ranked;
  };
}
