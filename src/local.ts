// ragmap_ask as the npm package runs it: one user on their own machine, their own model key
// (Anthropic by default; OpenAI, Gemini or OpenRouter by environment), their own sources file. Nothing passes through RAGMap's servers.
import { ask, keywordRanker, ResultCache, type Ranker } from './ask.js';
import { localEmbedder } from './embed.js';
import { checkKey, defaultModel, detectProvider, envKey, findModels, isProvider, modelFromEnv, provider, providerId, providers } from './providers.js';
import { httpConnect } from './remote.js';
import { loadSources } from './sources.js';
import type { AskTool, ManageTools, ModelsTool, Settings } from './tools.js';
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

/**
 * What this process uses on top of the environment it started with: a model chosen, or a key added,
 * through a tool. It lasts until the server stops; to make it permanent, set the environment variables.
 */
export type Session = Record<string, string | undefined>;

export function localAsk(opts: { rank?: Ranker; session?: Session } = {}): AskTool {
  const rank = opts.rank ?? localRanker();
  const principal = { tenant: LOCAL };
  const cache = new ResultCache();
  const env = () => ({ ...process.env, ...opts.session });
  // Only a source the user added themselves may be on localhost or a private network.
  const connect = httpConnect({ allowInternal: (source) => source.tenant === LOCAL });
  return async (input, catalog, signal) =>
    // The sources file is read on every question, so a source removed from it is unreadable at once.
    // The model is worked out on every question too, so a missing key is reported when asking, and a change takes effect at once.
    ask({ ...input, principal, catalog, privateSources: await loadSources(LOCAL), model: modelFromEnv(env(), { provider: input.provider, model: input.model }), connect, cache, rank, signal });
}

function settingsOf(env: Record<string, string | undefined>): Settings {
  const withKey = providers().filter((p) => envKey(p.id, env)).map((p) => p.id);
  const named = env.RAGMAP_PROVIDER && isProvider(env.RAGMAP_PROVIDER.trim().toLowerCase()) ? providerId(env.RAGMAP_PROVIDER.trim().toLowerCase()) : undefined;
  const active = named ?? providers().filter((p) => p.popular).find((p) => withKey.includes(p.id))?.id ?? null;
  return { inUse: active ? { provider: active, model: env.RAGMAP_MODEL || defaultModel(active) || '' } : null, providersWithAKey: withKey };
}

/** What the models tool answers on this machine: a provider is usable when its key is in the environment or was added this session. */
export function localModels(session: Session = {}): ModelsTool {
  return async ({ search, provider, limit }) => {
    const { inUse, providersWithAKey: withKey } = settingsOf({ ...process.env, ...session });
    const models = findModels({ search, providers: provider ? [provider] : search ? undefined : withKey.length ? withKey : undefined, limit });
    return {
      inUse,
      providersWithAKey: withKey,
      models: models.map((m) => ({ ...m, hasKey: withKey.includes(m.provider) })),
      note: withKey.length ? 'To use a model for one answer, pass its provider and model to ragmap_ask; ragmap_set_model changes it until this server stops. A provider needs a key: in the environment (for example OPENAI_API_KEY), or saved for this session with ragmap_add_key.' : 'No model key is set. Set one in the environment, for example ANTHROPIC_API_KEY or OPENAI_API_KEY, or save one for this session with ragmap_add_key.'
    };
  };
}

class LocalError extends Error {
  readonly userFacing = true;
}

/** Changing the model and keys on this machine. Changes last until the server stops: nothing is written to disk. */
export function localManage(session: Session, check: typeof checkKey = checkKey): ManageTools {
  const env = () => ({ ...process.env, ...session });
  const known = (id: string) => {
    if (!isProvider(id)) throw new LocalError(`RAGMap does not know a provider called ${id}. ragmap_models lists them.`);
    return provider(id)!;
  };
  const done = (): Settings => ({ ...settingsOf(env()), note: 'This lasts until the RAGMap server stops. To keep it, set the environment variables it runs with.' });
  return {
    async setModel({ provider: id, model }) {
      const target = id ? known(id) : provider(settingsOf(env()).inUse?.provider ?? 'anthropic')!;
      if (target.id !== 'anthropic' && !envKey(target.id, env())) throw new LocalError(`There is no ${target.name} key. Add one with ragmap_add_key, or set ${target.env[0] ?? 'RAGMAP_API_KEY'}.`);
      session.RAGMAP_PROVIDER = target.id;
      session.RAGMAP_MODEL = model;
      return done();
    },
    async addKey({ key, provider: id, model }) {
      const target = id ? known(id) : provider(detectProvider(key.trim()) ?? '');
      if (!target) throw new LocalError('RAGMap could not tell which provider that key is from. Say which provider it is.');
      try {
        await check(target.id, key.trim());
      } catch (err) {
        throw new LocalError((err as Error).message);
      }
      session[target.env[0] ?? 'RAGMAP_API_KEY'] = key.trim();
      session.RAGMAP_PROVIDER = target.id;
      session.RAGMAP_MODEL = model || undefined;
      return done();
    },
    async removeKey({ provider: id }) {
      const target = known(id);
      if (!envKey(target.id, env())) throw new LocalError(`There is no ${target.name} key to remove.`);
      // Hidden for this session, whether it came from the environment or from ragmap_add_key.
      for (const name of target.env) session[name] = '';
      if (session.RAGMAP_PROVIDER === target.id) {
        delete session.RAGMAP_PROVIDER;
        delete session.RAGMAP_MODEL;
      }
      return done();
    }
  };
}
