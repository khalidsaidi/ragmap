// The model providers ragmap_ask can run on. The caller brings their own key for one of them.
// The list is data/providers.json, rebuilt daily from models.dev (scripts/build-providers.ts): every
// provider reachable with one API key, and its models that support structured output.
import fs from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { anthropicModel, DEFAULT_MODEL, ModelSetupError, type Model } from './model.js';
import { openAiCompatibleModel } from './openai.js';

export type ProviderInfo = {
  id: string;
  name: string;
  /** Its OpenAI-compatible address. Null for Anthropic, which is called through its own SDK. */
  baseUrl: string | null;
  /** Where a person creates a key. */
  keysUrl: string | null;
  /** The environment variables its key is usually kept in. */
  env: string[];
  popular?: true;
  models: Array<{ id: string; name: string; released: string | null }>;
};
export type Provider = string;

// Names used before the catalogue was adopted.
const ALIAS: Record<string, string> = { gemini: 'google' };
// Extra request fields a provider needs. Gemini at its default thinks long enough to run out a question's time.
const EXTRA: Record<string, Record<string, unknown>> = { google: { reasoning_effort: 'low' } };
// Not general-purpose text models: never chosen as a default.
const SPECIAL = /audio|realtime|image|tts|transcri|embed|search|codex|live|moderation|whisper|dall|robot|computer|translate|decision|healthcare|banana|omni|vision|instruct|guard|nano/i;

let loaded: Map<string, ProviderInfo> | undefined;
let override: ProviderInfo[] | undefined;
/** For tests: use this list instead of the file. */
export function useProviders(list: ProviderInfo[] | undefined): void {
  override = list;
  loaded = undefined;
}
function catalogue(): Map<string, ProviderInfo> {
  if (!loaded) {
    let list = override;
    if (!list) {
      try {
        list = (JSON.parse(fs.readFileSync(new URL('../data/providers.json', import.meta.url), 'utf8')) as { providers: ProviderInfo[] }).providers;
      } catch {
        list = [];
      }
    }
    // Anthropic is always there: it is the default, and RAGMap calls it natively.
    if (!list.some((p) => p.id === 'anthropic')) list = [{ id: 'anthropic', name: 'Anthropic', baseUrl: null, keysUrl: 'https://console.anthropic.com/settings/keys', env: ['ANTHROPIC_API_KEY'], popular: true, models: [{ id: DEFAULT_MODEL, name: DEFAULT_MODEL, released: null }] }, ...list];
    loaded = new Map(list.map((p) => [p.id, p]));
  }
  return loaded;
}

export const providers = (): ProviderInfo[] => [...catalogue().values()];
export const provider = (id: unknown): ProviderInfo | undefined => (typeof id === 'string' ? catalogue().get(ALIAS[id] ?? id) : undefined);
export const isProvider = (id: unknown): id is Provider => !!provider(id);
export const providerId = (id: string): string => provider(id)?.id ?? id;
export const providerName = (id: string): string => provider(id)?.name ?? id;

/** The model used when none is chosen: Anthropic's default, otherwise the provider's newest general model. */
export function defaultModel(id: string): string | null {
  const p = provider(id);
  if (!p) return null;
  if (p.id === 'anthropic') return DEFAULT_MODEL;
  const general = p.models.filter((m) => !SPECIAL.test(m.id));
  if (p.id === 'google') {
    // The newest numbered flash model: quick, and tested with RAGMap.
    const version = (m: string) => Number(/^gemini-(\d+(?:\.\d+)?)-flash$/.exec(m)?.[1] ?? -1);
    const flash = general.map((m) => m.id).sort((a, b) => version(b) - version(a))[0];
    if (flash && version(flash) >= 0) return flash;
  }
  return (general[0] ?? p.models[0])?.id ?? null;
}

export type ModelChoice = {
  provider: Provider;
  /** Omit only for Anthropic on a machine that is signed in (`ant auth login`). */
  apiKey?: string;
  /** The provider's default when left out. */
  model?: string;
  /** For a compatible server of your own (the npm package only). */
  baseUrl?: string;
};

export function modelFor(choice: ModelChoice): Model {
  const p = provider(choice.provider);
  if (!p) throw new ModelSetupError(`RAGMap does not know a provider called ${choice.provider}.`);
  if (p.id === 'anthropic') return anthropicModel({ apiKey: choice.apiKey, model: choice.model || undefined });
  const model = choice.model || defaultModel(p.id);
  if (!choice.apiKey) throw new ModelSetupError(`ragmap_ask found no API key for ${p.name}.`);
  if (!model) throw new ModelSetupError(`Say which ${p.name} model to use.`);
  return openAiCompatibleModel({ apiKey: choice.apiKey, model, baseUrl: choice.baseUrl || p.baseUrl!, provider: p.name, extra: EXTRA[p.id] });
}

export type ModelListing = { provider: string; providerName: string; model: string; name: string; released: string | null };

/** Models in the catalogue, best match first: by provider (`providers`), by words in the name (`search`), or both. */
export function findModels(opts: { search?: string; providers?: string[]; limit?: number } = {}): ModelListing[] {
  const words = (opts.search ?? '').toLowerCase().split(/[^a-z0-9.]+/).filter((w) => w.length > 1);
  const only = opts.providers ? new Set(opts.providers.map(providerId)) : null;
  const found: Array<ModelListing & { score: number }> = [];
  for (const p of providers()) {
    if (only && !only.has(p.id)) continue;
    const pHay = `${p.name} ${p.id}`.toLowerCase();
    p.models.forEach((m, i) => {
      const hay = `${m.name} ${m.id}`.toLowerCase();
      let score = 1000 - i + (p.popular ? 3000 : 0) - (SPECIAL.test(m.id) ? 1500 : 0);
      for (const w of words) {
        if (hay.includes(w)) score += 2000;
        else if (pHay.includes(w)) score += 500;
        else return;
      }
      found.push({ provider: p.id, providerName: p.name, model: m.id, name: m.name, released: m.released, score });
    });
  }
  return found.sort((a, b) => b.score - a.score).slice(0, opts.limit ?? 20).map(({ score: _score, ...m }) => m);
}

/** The key the environment holds for a provider, if any. */
export function envKey(id: string, env: Record<string, string | undefined> = process.env): string | undefined {
  return provider(id)?.env.map((name) => env[name]).find(Boolean);
}

/** Which provider a key is for, from how it starts. Null when it can't be told. */
export function detectProvider(key: string): Provider | null {
  const found = /^sk-ant-/.test(key) ? 'anthropic' : /^sk-or-/.test(key) ? 'openrouter' : /^AIza/.test(key) ? 'google' : /^gsk_/.test(key) ? 'groq' : /^xai-/.test(key) ? 'xai' : /^pplx-/.test(key) ? 'perplexity' : /^sk-/.test(key) ? 'openai' : null;
  return found && isProvider(found) ? found : null;
}

/** Asks the provider whether it accepts the key. Throws ModelSetupError when it is refused; says nothing when the provider can't tell us. */
export async function checkKey(id: string, apiKey: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const p = provider(id);
  if (!p) throw new ModelSetupError(`RAGMap does not know a provider called ${id}.`);
  const refused = new ModelSetupError(`${p.name} refused that key. Copy it again from ${p.name} and paste the whole thing.`);
  if (p.id === 'anthropic') {
    try {
      const client = new Anthropic({ apiKey, fetch: fetchFn, maxRetries: 0, timeout: 15000 });
      await client.models.list({ limit: 1 });
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) throw refused;
      throw new ModelSetupError('Anthropic could not be reached to check the key. Try again.');
    }
    return;
  }
  let resp: Response;
  try {
    resp = await fetchFn(`${p.baseUrl}/models`, { headers: { authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(15000) });
  } catch {
    throw new ModelSetupError(`${p.name} could not be reached to check the key. Try again.`);
  }
  await resp.body?.cancel().catch(() => {});
  if (resp.status === 401 || resp.status === 403) throw refused;
  // Anything else (some providers have no model list, or answer oddly): the first question will tell.
}

/**
 * The npm package's choice, from the environment:
 *   RAGMAP_PROVIDER  any provider id from data/providers.json: anthropic (default), openai, google, openrouter, groq, mistral, xai, deepseek…
 *   RAGMAP_MODEL     the model name; the provider's newest general model when left out
 *   the key          the provider's usual variable (ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY, GROQ_API_KEY…) or RAGMAP_API_KEY
 *   OPENAI_BASE_URL  with RAGMAP_PROVIDER=openai, any server that speaks the same API (a local model, a gateway)
 * With no RAGMAP_PROVIDER, the provider is the first popular one whose key is set, Anthropic first.
 */
export function modelFromEnv(env: Record<string, string | undefined> = process.env, pick: { provider?: string; model?: string } = {}): Model {
  // One question can name its own provider and model; the key still comes from the environment.
  if (pick.provider || pick.model) env = { ...env, ...(pick.provider ? { RAGMAP_PROVIDER: pick.provider } : {}), ...(pick.model ? { RAGMAP_MODEL: pick.model } : {}) };
  const keyOf = (p: ProviderInfo) => p.env.map((name) => env[name]).find(Boolean);
  const named = env.RAGMAP_PROVIDER?.trim().toLowerCase();
  if (named && !isProvider(named)) throw new ModelSetupError(`RAGMAP_PROVIDER is "${named}", which RAGMap does not know. Use a provider id such as anthropic, openai, google, openrouter, groq, mistral, xai or deepseek.`);
  const chosen = named ? provider(named)! : providers().filter((p) => p.popular).find((p) => keyOf(p)) ?? provider('anthropic')!;
  const apiKey = keyOf(chosen) ?? (named ? env.RAGMAP_API_KEY : undefined) ?? undefined;
  if (chosen.id !== 'anthropic' && !apiKey) throw new ModelSetupError(`RAGMAP_PROVIDER is ${chosen.id} but ${chosen.env[0] ?? 'RAGMAP_API_KEY'} is not set.`);
  return modelFor({ provider: chosen.id, apiKey, model: env.RAGMAP_MODEL || undefined, baseUrl: chosen.id === 'openai' ? env.OPENAI_BASE_URL : undefined });
}
