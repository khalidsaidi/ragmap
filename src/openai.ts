// The model steps of ragmap_ask on any provider that speaks the OpenAI chat-completions API with
// JSON-schema structured output: OpenAI, Google Gemini's compatible endpoint, OpenRouter, a local server.
import type { z } from 'zod/v4';
import { Answer, Describe, ModelError, ModelSetupError, modelFrom, Plan, Select, type Model } from './model.js';

const strings = { type: 'array', items: { type: 'string' } } as const;
const object = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
// Written out by hand: strict mode wants every property required and nothing extra.
const SCHEMAS = new Map<unknown, { name: string; schema: unknown }>([
  [Describe, { name: 'what_it_knows', schema: object({ knowledge: { type: 'string' } }) }],
  [Select, { name: 'servers_to_search', schema: object({ servers: strings }) }],
  [Plan, { name: 'search_plan', schema: object({ calls: { type: 'array', items: object({ server: { type: 'string' }, tool: { type: 'string' }, arguments_json: { type: 'string' } }) } }) }],
  [Answer, { name: 'cited_answer', schema: object({ insufficient: { type: 'boolean' }, claims: { type: 'array', items: object({ text: { type: 'string' }, citations: { type: 'array', items: object({ passage: { type: 'string' }, quote: { type: 'string' } }) } }) } }) }]
]);

export type OpenAiModelOptions = { apiKey: string; model: string; baseUrl: string; provider?: string; fetch?: typeof fetch; retryMs?: number; /** Extra request fields a provider needs, such as its setting for how long to think. */ extra?: Record<string, unknown> };

export function openAiCompatibleModel(opts: OpenAiModelOptions): Model {
  const who = opts.provider ?? 'The model provider';
  const url = `${opts.baseUrl.replace(/\/$/, '')}/chat/completions`;
  return modelFrom(async <T>(schema: z.ZodType<T>, _effort: 'low' | 'medium', system: string, content: string, signal?: AbortSignal): Promise<T> => {
    const format = SCHEMAS.get(schema);
    if (!format) throw new ModelError('no output format for this step');
    let resp: Response;
    // A busy provider (500, 502, 503, 529) is tried again, twice, a moment later.
    for (let attempt = 0; ; attempt++) {
      try {
        resp = await (opts.fetch ?? fetch)(url, {
          method: 'POST',
          headers: { authorization: `Bearer ${opts.apiKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            model: opts.model,
            messages: [{ role: 'system', content: system }, { role: 'user', content }],
            response_format: { type: 'json_schema', json_schema: { name: format.name, strict: true, schema: format.schema } },
            ...opts.extra
          }),
          signal
        });
      } catch (err) {
        if (signal?.aborted) throw err;
        throw new ModelError(`${who} could not be reached: ${(err as Error).message}`);
      }
      if (![500, 502, 503, 529].includes(resp.status) || attempt >= 2) break;
      await resp.body?.cancel().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, (opts.retryMs ?? 800) * (attempt + 1)));
      signal?.throwIfAborted();
    }
    if (!resp.ok) {
      const detail = (await resp.text().catch(() => '')).slice(0, 300);
      if (resp.status === 401 || resp.status === 403) throw new ModelSetupError(`${who} rejected the API key. Check the key you saved.`);
      if (resp.status === 404) throw new ModelSetupError(`${who} has no model named ${opts.model}. Check the model name.`);
      if (resp.status === 429) throw new ModelSetupError(`${who}'s rate limit or credit limit was reached. Try again shortly.`);
      if (resp.status === 400) throw new ModelSetupError(`${who} refused the request for ${opts.model}. It may not support structured output; try another model. (${detail})`);
      throw new ModelError(`${who} answered ${resp.status}: ${detail}`);
    }
    const message = ((await resp.json().catch(() => null)) as any)?.choices?.[0]?.message;
    if (message?.refusal) throw new ModelError('the model declined the request');
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(message?.content ?? ''));
    } catch {
      throw new ModelError('the model returned no usable output');
    }
    const checked = schema.safeParse(parsed);
    if (!checked.success) throw new ModelError('the model returned output in the wrong shape');
    return checked.data;
  });
}
