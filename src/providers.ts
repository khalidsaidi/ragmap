// The model providers ragmap_ask can run on. The caller brings their own key for one of them.
import Anthropic from '@anthropic-ai/sdk';
import { anthropicModel, DEFAULT_MODEL, ModelSetupError, type Model } from './model.js';
import { openAiCompatibleModel } from './openai.js';

export const PROVIDERS = {
  anthropic: { name: 'Anthropic', baseUrl: null, defaultModel: DEFAULT_MODEL, keysUrl: 'https://console.anthropic.com/settings/keys' },
  openai: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', defaultModel: null, keysUrl: 'https://platform.openai.com/api-keys' },
  // Low reasoning effort: at its default Gemini thinks long enough to run out the time a question has.
  gemini: { name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', defaultModel: null, keysUrl: 'https://aistudio.google.com/apikey', extra: { reasoning_effort: 'low' } },
  openrouter: { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: null, keysUrl: 'https://openrouter.ai/keys' }
} as const;
export type Provider = keyof typeof PROVIDERS;
export const isProvider = (v: unknown): v is Provider => typeof v === 'string' && Object.hasOwn(PROVIDERS, v);

export type ModelChoice = {
  provider: Provider;
  /** Omit only for Anthropic on a machine that is signed in (`ant auth login`). */
  apiKey?: string;
  /** Required for every provider but Anthropic, which has a default. */
  model?: string;
  /** For a compatible server of your own (the npm package only). */
  baseUrl?: string;
};

export function modelFor(choice: ModelChoice): Model {
  const p = PROVIDERS[choice.provider];
  if (choice.provider === 'anthropic') return anthropicModel({ apiKey: choice.apiKey, model: choice.model || undefined });
  if (!choice.apiKey) throw new ModelSetupError(`ragmap_ask found no API key for ${p.name}.`);
  if (!choice.model) throw new ModelSetupError(`Say which ${p.name} model to use: RAGMap has no default for ${p.name}.`);
  return openAiCompatibleModel({ apiKey: choice.apiKey, model: choice.model, baseUrl: choice.baseUrl || p.baseUrl!, provider: p.name, extra: 'extra' in p ? p.extra : undefined });
}

/**
 * The npm package's choice, from the environment:
 *   RAGMAP_PROVIDER  anthropic (default) | openai | gemini | openrouter
 *   RAGMAP_MODEL     the model name; required unless the provider is Anthropic
 *   the key          ANTHROPIC_API_KEY (or `ant auth login`), OPENAI_API_KEY, GEMINI_API_KEY, OPENROUTER_API_KEY
 *   OPENAI_BASE_URL  with RAGMAP_PROVIDER=openai, any server that speaks the same API (a local model, a gateway)
 * With no RAGMAP_PROVIDER, the provider is the one whose key is set, Anthropic first.
 */
export function modelFromEnv(env: Record<string, string | undefined> = process.env): Model {
  const KEYS: Record<Provider, string> = { anthropic: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY', gemini: 'GEMINI_API_KEY', openrouter: 'OPENROUTER_API_KEY' };
  const named = env.RAGMAP_PROVIDER?.trim().toLowerCase();
  if (named && !isProvider(named)) throw new ModelSetupError(`RAGMAP_PROVIDER is "${named}". Use one of: ${Object.keys(PROVIDERS).join(', ')}.`);
  const provider: Provider = (named as Provider | undefined) ?? (env.ANTHROPIC_API_KEY ? 'anthropic' : (Object.keys(KEYS) as Provider[]).find((p) => env[KEYS[p]]) ?? 'anthropic');
  const apiKey = env[KEYS[provider]] || undefined;
  if (provider !== 'anthropic' && !apiKey) throw new ModelSetupError(`RAGMAP_PROVIDER is ${provider} but ${KEYS[provider]} is not set.`);
  if (provider !== 'anthropic' && !env.RAGMAP_MODEL) throw new ModelSetupError(`Set RAGMAP_MODEL to the ${PROVIDERS[provider].name} model to use: RAGMap has no default for it.`);
  return modelFor({ provider, apiKey, model: env.RAGMAP_MODEL || undefined, baseUrl: provider === 'openai' ? env.OPENAI_BASE_URL : undefined });
}

/** Which provider a key is for, from how it starts. Null when it can't be told. */
export function detectProvider(key: string): Provider | null {
  if (/^sk-ant-/.test(key)) return 'anthropic';
  if (/^sk-or-/.test(key)) return 'openrouter';
  if (/^AIza/.test(key)) return 'gemini';
  if (/^sk-/.test(key)) return 'openai';
  return null;
}

const SPECIAL = /audio|realtime|image|tts|transcri|embed|search|codex|live|moderation|whisper|dall|robot|computer|translate|decision|healthcare|banana|omni|vision|instruct|guard/i;

/** The general-purpose text models a key can use, best guess first. Throws ModelSetupError when the key is refused. */
export async function listModels(provider: Provider, apiKey: string, fetchFn: typeof fetch = fetch): Promise<string[]> {
  const p = PROVIDERS[provider];
  if (provider === 'anthropic') {
    try {
      const client = new Anthropic({ apiKey, fetch: fetchFn, maxRetries: 0, timeout: 15000 });
      const ids: string[] = [];
      for await (const m of client.models.list({ limit: 100 })) ids.push(m.id);
      return [DEFAULT_MODEL, ...ids.filter((id) => id !== DEFAULT_MODEL)];
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) throw new ModelSetupError(`Anthropic refused that key. Copy it again from Anthropic and paste the whole thing.`);
      throw new ModelSetupError('Anthropic could not be reached to check the key. Try again.');
    }
  }
  const url = `${p.baseUrl}/models`;
  const headers: Record<string, string> = { authorization: `Bearer ${apiKey}` };
  let resp: Response;
  try {
    resp = await fetchFn(url, { headers, signal: AbortSignal.timeout(15000) });
  } catch {
    throw new ModelSetupError(`${p.name} could not be reached to check the key. Try again.`);
  }
  if (resp.status === 401 || resp.status === 403 || resp.status === 400) throw new ModelSetupError(`${p.name} refused that key. Copy it again from ${p.name} and paste the whole thing.`);
  if (!resp.ok) throw new ModelSetupError(`${p.name} answered ${resp.status} when checking the key. Try again.`);
  const data = ((await resp.json().catch(() => null)) as { data?: Array<{ id?: string; created?: number; created_at?: string }> } | null)?.data ?? [];
  const models = data.filter((m) => typeof m.id === 'string').map((m) => ({ id: m.id!.replace(/^models\//, ''), at: typeof m.created === 'number' ? m.created : Date.parse(m.created_at ?? '') / 1000 || 0 }));
  if (provider === 'openrouter') return ['openrouter/auto', ...models.map((m) => m.id).filter((id) => id !== 'openrouter/auto')].slice(0, 400);
  const general = models.filter((m) => !SPECIAL.test(m.id));
  if (provider === 'gemini') {
    // Newest numbered flash model first: quick, and tested with RAGMap.
    const version = (id: string) => Number(/^gemini-(\d+(?:\.\d+)?)-flash$/.exec(id)?.[1] ?? -1);
    return general.filter((m) => /^gemini/.test(m.id)).map((m) => m.id).sort((a, b) => version(b) - version(a) || a.localeCompare(b));
  }
  return general.filter((m) => /^(gpt|o\d)/.test(m.id)).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id)).map((m) => m.id);
}
