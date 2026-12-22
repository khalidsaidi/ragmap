// ragmap_ask as the npm package runs it: one user on their own machine, their own model key
// (Anthropic by default; OpenAI, Gemini or OpenRouter by environment), their own sources file. Nothing passes through RAGMap's servers.
import { ask, keywordRanker, ResultCache, type Ranker } from './ask.js';
import { localEmbedder } from './embed.js';
import type { Model } from './model.js';
import { modelFromEnv } from './providers.js';
import { httpConnect } from './remote.js';
import { loadSources } from './sources.js';
import type { AskTool } from './tools.js';
import { loadVectors, vectorRanker, type VectorIndex } from './vectors.js';

/** The tenant that owns everything in the local sources file. */
export const LOCAL = 'local';

const VECTORS_MS = 10 * 60 * 1000;

/** By meaning when the optional embedding package is installed, by words when it isn't or RAGMAP_EMBED=off. */
export function localRanker(): Ranker {
  if (process.env.RAGMAP_EMBED === 'off') return keywordRanker;
  let cached: { at: number; value: Promise<VectorIndex | null> } | null = null;
  const index = () => {
    if (!cached || Date.now() - cached.at > VECTORS_MS) cached = { at: Date.now(), value: loadVectors({ bundledDir: new URL('../data/', import.meta.url) }) };
    return cached.value;
  };
  return vectorRanker({ index, embedder: localEmbedder(), fallback: keywordRanker });
}

export function localAsk(opts: { rank?: Ranker } = {}): AskTool {
  const rank = opts.rank ?? localRanker();
  const principal = { tenant: LOCAL };
  const cache = new ResultCache();
  // Read on first use, so a missing key or model name is reported when a question is asked, not at start-up.
  let made: Model | undefined;
  const model = () => (made ??= modelFromEnv());
  // Only a source the user added themselves may be on localhost or a private network.
  const connect = httpConnect({ allowInternal: (source) => source.tenant === LOCAL });
  return async (input, catalog, signal) =>
    // The sources file is read on every question, so a source removed from it is unreadable at once.
    ask({ ...input, principal, catalog, privateSources: await loadSources(LOCAL), model: model(), connect, cache, rank, signal });
}
