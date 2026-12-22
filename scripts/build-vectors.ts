// Embeds every listed server for ranking by meaning. Runs in the daily job right after build-data.ts,
// so data/vectors.* always describes the same list as data/servers.json.
import fs from 'node:fs/promises';
import type { Catalog } from '../src/data.ts';
import { EMBED_DIMS, EMBED_MODEL, localEmbedder } from '../src/embed.ts';
import { quantize, sourceText, textHash, type VectorsMeta } from '../src/vectors.ts';

const DATA = new URL('../data/', import.meta.url);

async function main() {
  const catalog = JSON.parse(await fs.readFile(new URL('servers.json', DATA), 'utf8')) as Catalog;
  const embedder = localEmbedder({ onLoadError: (err) => console.error(err) });
  if (!(await embedder.ready())) throw new Error('the embedding model could not be loaded: is @huggingface/transformers installed?');
  const texts = catalog.servers.map(sourceText);
  const started = Date.now();
  const vectors = await embedder.embed(texts.map((t) => `passage: ${t}`));
  const meta: VectorsMeta = { model: EMBED_MODEL, dims: EMBED_DIMS, generatedAt: catalog.generatedAt, rows: catalog.servers.map((s, i) => [s.name, textHash(texts[i])]) };
  await fs.writeFile(new URL('vectors.bin', DATA), quantize(vectors));
  await fs.writeFile(new URL('vectors.json', DATA), JSON.stringify(meta) + '\n');
  console.log(`embedded ${vectors.length} servers in ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
