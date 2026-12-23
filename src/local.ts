// ragmap_ask as the npm package runs it: one user on their own machine, their own model key
// (Anthropic by default; OpenAI, Gemini or OpenRouter by environment), their own sources file. Nothing passes through RAGMap's servers.
import { ask, keywordRanker, ResultCache, type Ranker } from './ask.js';
import { localEmbedder } from './embed.js';
import type { Model } from './model.js';
import { envKey, findModels, isProvider, modelFromEnv, providerId, providers } from './providers.js';
import { httpConnect } from './remote.js';
import { loadSources } from './sources.js';
import type { AskTool, ModelsTool } from './tools.js';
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
    ask({ ...input, principal, catalog, privateSources: await loadSources(LOCAL), model: input.provider || input.model ? modelFromEnv(process.env, { provider: input.provider, model: input.model }) : model(), connect, cache, rank, signal });
}

/** What the models tool answers on this machine: a provider is usable when its key is in the environment. */
export function localModels(env: Record<string, string | undefined> = process.env): ModelsTool {
  return async ({ search, provider, limit }) => {
    const withKey = providers().filter((p) => envKey(p.id, env)).map((p) => p.id);
    const named = env.RAGMAP_PROVIDER && isProvider(env.RAGMAP_PROVIDER.trim().toLowerCase()) ? providerId(env.RAGMAP_PROVIDER.trim().toLowerCase()) : undefined;
    const active = named ?? providers().filter((p) => p.popular).find((p) => withKey.includes(p.id))?.id ?? null;
    const models = findModels({ search, providers: provider ? [provider] : search ? undefined : withKey.length ? withKey : undefined, limit });
    return {
      inUse: active ? { provider: active, model: env.RAGMAP_MODEL || findModels({ providers: [active], limit: 1 })[0]?.model || '' } : null,
      providersWithAKey: withKey,
      models: models.map((m) => ({ ...m, hasKey: withKey.includes(m.provider) })),
      note: withKey.length ? 'To use a model, pass its provider and model to ragmap_ask. A provider is usable when its key is in the environment (for example OPENAI_API_KEY).' : 'No model key is set. Set one, for example ANTHROPIC_API_KEY or OPENAI_API_KEY, then ask again.'
    };
  };
}
