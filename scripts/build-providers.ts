// Daily job: the list of AI model providers and their models that ragmap_ask can run on, taken from
// models.dev (an open, maintained catalogue of providers, API addresses and model capabilities).
// Kept: providers reachable with one API key over the OpenAI-compatible API (plus Anthropic, which
// RAGMap calls natively), and of their models, the ones that support structured output.
import fs from 'node:fs/promises';

const SOURCE = 'https://models.dev/api.json';
const OUT = new URL('../data/providers.json', import.meta.url);

// The big providers publish their own SDKs, so the catalogue leaves their address out. These are their
// OpenAI-compatible endpoints.
const ADDRESS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  google: 'https://generativelanguage.googleapis.com/v1beta/openai',
  groq: 'https://api.groq.com/openai/v1',
  mistral: 'https://api.mistral.ai/v1',
  xai: 'https://api.x.ai/v1',
  cerebras: 'https://api.cerebras.ai/v1',
  togetherai: 'https://api.together.xyz/v1',
  perplexity: 'https://api.perplexity.ai',
  deepinfra: 'https://api.deepinfra.com/v1/openai',
  cohere: 'https://api.cohere.ai/compatibility/v1'
};
// Where a person creates a key, for the providers most people use. Others link to the provider's docs.
const KEYS: Record<string, string> = {
  anthropic: 'https://console.anthropic.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  google: 'https://aistudio.google.com/apikey',
  openrouter: 'https://openrouter.ai/keys',
  groq: 'https://console.groq.com/keys',
  mistral: 'https://console.mistral.ai/api-keys',
  xai: 'https://console.x.ai',
  deepseek: 'https://platform.deepseek.com/api_keys',
  togetherai: 'https://api.together.ai/settings/api-keys',
  'fireworks-ai': 'https://fireworks.ai/account/api-keys',
  cerebras: 'https://cloud.cerebras.ai',
  perplexity: 'https://www.perplexity.ai/settings/api'
};
// Shown first, in this order.
const POPULAR = ['anthropic', 'openai', 'google', 'openrouter', 'xai', 'mistral', 'groq', 'deepseek', 'togetherai', 'fireworks-ai', 'cerebras', 'perplexity'];
const MAX_MODELS = 80;

export type ProviderEntry = { id: string; name: string; baseUrl: string | null; keysUrl: string | null; env: string[]; popular?: true; models: Array<{ id: string; name: string; released: string | null }> };

export function trim(catalogue: Record<string, any>): ProviderEntry[] {
  const out: ProviderEntry[] = [];
  for (const p of Object.values(catalogue)) {
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string') continue;
    const baseUrl = p.id === 'anthropic' ? null : ADDRESS[p.id] ?? (p.npm === '@ai-sdk/openai-compatible' || p.id === 'openrouter' ? p.api : null);
    if (p.id !== 'anthropic' && (typeof baseUrl !== 'string' || !/^https:\/\/[^\s{}$]+$/.test(baseUrl))) continue;
    const models = Object.values<any>(p.models ?? {})
      .filter((m) => m && typeof m.id === 'string' && m.structured_output === true && m.status !== 'deprecated' && (m.modalities?.output ?? ['text']).includes('text') && /^[A-Za-z0-9][A-Za-z0-9._:\/@-]{1,119}$/.test(m.id))
      .sort((a, b) => String(b.release_date ?? '').localeCompare(String(a.release_date ?? '')) || String(a.id).localeCompare(String(b.id)))
      .slice(0, MAX_MODELS)
      .map((m) => ({ id: m.id, name: String(m.name ?? m.id).slice(0, 80), released: typeof m.release_date === 'string' ? m.release_date : null }));
    if (!models.length) continue;
    const doc = typeof p.doc === 'string' && /^https:\/\//.test(p.doc) ? p.doc : null;
    out.push({ id: p.id, name: p.name.slice(0, 60), baseUrl: baseUrl ? baseUrl.replace(/\/$/, '') : null, keysUrl: KEYS[p.id] ?? doc, env: Array.isArray(p.env) ? p.env.filter((e: unknown) => typeof e === 'string').slice(0, 4) : [], ...(POPULAR.includes(p.id) ? { popular: true as const } : {}), models });
  }
  const rank = (id: string) => (POPULAR.includes(id) ? POPULAR.indexOf(id) : POPULAR.length);
  return out.sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
}

async function main() {
  const resp = await fetch(SOURCE, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
  if (!resp.ok) throw new Error(`models.dev answered ${resp.status}`);
  const providers = trim((await resp.json()) as Record<string, any>);
  // A catalogue that suddenly lost most of its providers is a broken download, not news: keep yesterday's.
  if (providers.length < 50 || !providers.some((p) => p.id === 'anthropic') || !providers.some((p) => p.id === 'openai')) throw new Error(`only ${providers.length} providers: not writing`);
  await fs.writeFile(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), source: SOURCE, count: providers.length, providers }, null, 1) + '\n');
  console.log(`providers ${providers.length}, models ${providers.reduce((n, p) => n + p.models.length, 0)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
