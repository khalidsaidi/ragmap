import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Accounts, memoryStore } from '../src/hosted.ts';
import { ModelError, ModelSetupError } from '../src/model.ts';
import { openAiCompatibleModel } from '../src/openai.ts';
import { detectProvider, listModels, modelFromEnv, PROVIDERS } from '../src/providers.ts';

// A stand-in for an OpenAI-compatible API: records what it was sent and replies as told.
function provider(reply: (body: any) => { status?: number; message?: unknown; text?: string }) {
  const seen: Array<{ url: string; auth: string | null; body: any }> = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    seen.push({ url: String(url), auth: new Headers(init.headers).get('authorization'), body });
    const r = reply(body);
    if (r.text !== undefined) return new Response(r.text, { status: r.status ?? 200 });
    return new Response(JSON.stringify({ choices: [{ message: r.message }] }), { status: r.status ?? 200 });
  }) as typeof fetch;
  return { seen, fetchFn };
}
const content = (value: unknown) => ({ message: { role: 'assistant', content: JSON.stringify(value) } });

test('other providers: the three steps run over an OpenAI-compatible API with a strict output schema', async () => {
  const p = provider((body) => {
    const name = body.response_format.json_schema.name;
    if (name === 'servers_to_search') return content({ servers: ['org.law/at'] });
    if (name === 'search_plan') return content({ calls: [{ server: 'org.law/at', tool: 'search', arguments_json: '{"q":"annual leave"}' }, { server: 'org.law/at', tool: 'search', arguments_json: 'not json' }] });
    return content({ insufficient: false, claims: [{ text: 'Thirty days.', citations: [{ passage: 'p1', quote: 'thirty working days' }] }] });
  });
  const model = openAiCompatibleModel({ apiKey: 'sk-test-key', model: 'some-model', baseUrl: 'https://api.example/v1/', provider: 'OpenAI', fetch: p.fetchFn });
  assert.deepEqual(await model.select!({ question: 'q', candidates: [{ server: 'org.law/at', knowledge: 'Austrian law' }], max: 4 }), ['org.law/at']);
  assert.deepEqual(await model.plan({ question: 'q', servers: [], maxCalls: 6 }), [{ server: 'org.law/at', tool: 'search', arguments: { q: 'annual leave' } }]);
  assert.equal((await model.answer({ question: 'q', passages: [{ id: 'p1', server: 'org.law/at', text: 'thirty working days' }] })).claims.length, 1);
  assert.equal(p.seen.length, 3);
  assert.equal(p.seen[0].body.reasoning_effort, undefined, 'no provider-specific fields unless asked for');
  for (const call of p.seen) {
    assert.equal(call.url, 'https://api.example/v1/chat/completions');
    assert.equal(call.auth, 'Bearer sk-test-key');
    assert.equal(call.body.model, 'some-model');
    assert.deepEqual(call.body.messages.map((m: any) => m.role), ['system', 'user']);
    const format = call.body.response_format;
    assert.equal(format.type, 'json_schema');
    assert.equal(format.json_schema.strict, true);
    // Strict mode: every object lists all its properties as required and allows nothing else.
    const walk = (s: any) => {
      if (s?.type === 'object') {
        assert.equal(s.additionalProperties, false);
        assert.deepEqual(s.required, Object.keys(s.properties));
        Object.values(s.properties).forEach(walk);
      }
      if (s?.type === 'array') walk(s.items);
    };
    walk(format.json_schema.schema);
  }
});

test('other providers: problems on the caller\'s side are named, and bad output is never used', async () => {
  const make = (reply: Parameters<typeof provider>[0]) => openAiCompatibleModel({ apiKey: 'k'.repeat(30), model: 'm', baseUrl: 'https://api.example/v1', provider: 'OpenAI', fetch: provider(reply).fetchFn, retryMs: 1 });
  const ask = (reply: Parameters<typeof provider>[0]) => make(reply).answer({ question: 'q', passages: [] });
  await assert.rejects(ask(() => ({ status: 401, text: '{"error":"bad key"}' })), (e: Error) => e instanceof ModelSetupError && /rejected the API key/.test(e.message));
  await assert.rejects(ask(() => ({ status: 404, text: 'no such model' })), /no model named m/);
  await assert.rejects(ask(() => ({ status: 429, text: 'slow down' })), ModelSetupError);
  await assert.rejects(ask(() => ({ status: 400, text: 'response_format unsupported' })), /structured output/);
  await assert.rejects(ask(() => ({ status: 500, text: 'oops' })), (e: Error) => e instanceof ModelError && !(e instanceof ModelSetupError));
  // A busy provider is tried again; one that stays busy is an error, after three tries in all.
  let tries = 0;
  const busyThenFine = await ask(() => (++tries < 3 ? { status: 503, text: 'overloaded' } : content({ insufficient: true, claims: [] })));
  assert.equal(busyThenFine.insufficient, true);
  assert.equal(tries, 3);
  tries = 0;
  await assert.rejects(ask(() => { tries++; return { status: 503, text: 'overloaded' }; }), /answered 503/);
  assert.equal(tries, 3);
  await assert.rejects(ask(() => ({ message: { refusal: 'no' } })), /declined/);
  await assert.rejects(ask(() => ({ message: { content: 'not json' } })), /no usable output/);
  await assert.rejects(ask(() => content({ insufficient: 'yes', claims: 'none' })), /wrong shape/);
  await assert.rejects(ask(() => content({ claims: [] })), /wrong shape/);
});

test('Gemini is asked for low reasoning effort', async () => {
  const { modelFor } = await import('../src/providers.ts');
  const seen: any[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ insufficient: true, claims: [] }) } }] }));
  }) as typeof fetch;
  try {
    await modelFor({ provider: 'gemini', apiKey: 'x'.repeat(39), model: 'some-gemini-model' }).answer({ question: 'q', passages: [] });
    await modelFor({ provider: 'openai', apiKey: 'x'.repeat(40), model: 'some-model' }).answer({ question: 'q', passages: [] });
  } finally {
    globalThis.fetch = original;
  }
  assert.match(seen[0].url, /generativelanguage\.googleapis\.com\/v1beta\/openai\/chat\/completions$/);
  assert.equal(seen[0].body.reasoning_effort, 'low');
  assert.equal(seen[1].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(seen[1].body.reasoning_effort, undefined);
});

test('the npm package picks its provider from the environment', () => {
  const k = 'x'.repeat(40);
  assert.ok(modelFromEnv({}), 'nothing set: Anthropic, which may be signed in on this machine');
  assert.ok(modelFromEnv({ ANTHROPIC_API_KEY: k, OPENAI_API_KEY: k }), 'Anthropic first when both are set');
  assert.ok(modelFromEnv({ OPENAI_API_KEY: k, RAGMAP_MODEL: 'some-model' }), 'the provider whose key is set');
  assert.ok(modelFromEnv({ RAGMAP_PROVIDER: 'Gemini', GEMINI_API_KEY: k, RAGMAP_MODEL: 'some-model' }));
  assert.throws(() => modelFromEnv({ OPENAI_API_KEY: k }), /Set RAGMAP_MODEL/);
  assert.throws(() => modelFromEnv({ RAGMAP_PROVIDER: 'openrouter', RAGMAP_MODEL: 'm' }), /OPENROUTER_API_KEY is not set/);
  assert.throws(() => modelFromEnv({ RAGMAP_PROVIDER: 'mistral' }), /Use one of: anthropic, openai, gemini, openrouter/);
  for (const p of Object.values(PROVIDERS)) assert.match(p.keysUrl, /^https:\/\//);
});

test('accounts: a key is saved with its provider and model', async () => {
  const accounts = new Accounts(memoryStore(), Buffer.alloc(32, 7));
  const anthropic = 'sk-ant-api03-' + 'a'.repeat(40) + 'WXYZ';
  await accounts.setKey('alice', anthropic);
  assert.deepEqual(await accounts.model('alice'), { provider: 'anthropic', apiKey: anthropic, model: undefined });
  assert.equal((await accounts.status('alice')).model, 'claude-opus-5-6');
  await accounts.setKey('alice', 'sk-proj-' + 'b'.repeat(40) + 'ABCD', 'openai', 'some-model');
  assert.deepEqual(await accounts.status('alice'), { hasKey: true, keyEnding: 'ABCD', provider: 'openai', model: 'some-model', keys: [{ provider: 'anthropic', name: 'Anthropic', ending: 'WXYZ' }, { provider: 'openai', name: 'OpenAI', ending: 'ABCD' }], sources: [] });
  await assert.rejects(accounts.setKey('alice', 'sk-proj-' + 'b'.repeat(40), 'openai'), /which OpenAI model/);
  await assert.rejects(accounts.setKey('alice', 'sk-proj-' + 'b'.repeat(40), 'mistral', 'm'), /Choose one of/);
  await assert.rejects(accounts.setKey('alice', 'short', 'gemini', 'm'), /Google Gemini API key/);
  await assert.rejects(accounts.setKey('alice', 'has spaces ' + 'b'.repeat(30), 'openai', 'm'), /API key/);
  await assert.rejects(accounts.setKey('alice', anthropic, 'anthropic', 'bad model name!'), /model name/);
  await assert.rejects(accounts.setKey('alice', 'sk-proj-' + 'b'.repeat(40), 'anthropic'), /sk-ant-/);
  await accounts.removeKey('alice');
  await accounts.removeKey('alice');
  assert.equal(await accounts.model('alice'), null);
  assert.deepEqual(await accounts.status('alice'), { hasKey: false, keyEnding: null, provider: null, model: null, keys: [], sources: [] });
});

test('a pasted key is enough: the provider is read from it, it is checked, and a model is picked', async () => {
  assert.equal(detectProvider('sk-ant-api03-abc'), 'anthropic');
  assert.equal(detectProvider('sk-or-v1-abc'), 'openrouter');
  assert.equal(detectProvider('AIzaSyabc'), 'gemini');
  assert.equal(detectProvider('sk-proj-abc'), 'openai');
  assert.equal(detectProvider('something-else'), null);

  const api = (status: number, data: unknown[]) => (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), headers: Object.fromEntries(new Headers(init.headers)) });
    return new Response(JSON.stringify({ data, has_more: false }), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  // OpenAI: the newest general model first; audio, image and other special models left out.
  const openai = await listModels('openai', 'sk-proj-x', api(200, [{ id: 'gpt-6.1-terra', created: 100 }, { id: 'gpt-live-1.2', created: 400 }, { id: 'gpt-6.3-astra', created: 300 }, { id: 'gpt-6.2-sol-healthcare', created: 350 }, { id: 'text-embedding-9', created: 500 }, { id: 'gpt-6.2-sol', created: 200 }]));
  assert.deepEqual(openai, ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.1-terra']);
  assert.equal(calls[0].url, 'https://api.openai.com/v1/models');
  assert.equal(calls[0].headers.authorization, 'Bearer sk-proj-x');
  // Gemini: the newest numbered flash model first.
  const gemini = await listModels('gemini', 'AIzax', api(200, [{ id: 'models/gemini-pro-latest' }, { id: 'models/gemini-3.5-flash' }, { id: 'models/gemini-3.8-flash' }, { id: 'models/gemini-3.8-live' }, { id: 'models/gemini-3.8-flash-lite' }, { id: 'models/gemini-nano-banana-3' }]));
  assert.equal(gemini[0], 'gemini-3.8-flash');
  assert.equal(gemini[1], 'gemini-3.5-flash');
  assert.ok(!gemini.some((m) => /live|banana/.test(m)));
  // Anthropic: the default first, with its own header.
  const anthropic = await listModels('anthropic', 'sk-ant-x', api(200, [{ id: 'claude-sonnet-5-6' }, { id: 'claude-opus-5-6' }]));
  assert.deepEqual(anthropic, ['claude-opus-5-6', 'claude-sonnet-5-6']);
  assert.match(calls.at(-1)!.url, /^https:\/\/api\.anthropic\.com\/v1\/models/);
  // A refused key is said plainly.
  await assert.rejects(listModels('openai', 'sk-bad', api(401, [])), /OpenAI refused that key/);
  await assert.rejects(listModels('anthropic', 'sk-ant-bad', (async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), { status: 401, headers: { 'content-type': 'application/json' } })) as typeof fetch), /Anthropic refused that key/);

  const accounts = new Accounts(memoryStore(), Buffer.alloc(32, 7));
  const key = 'sk-proj-' + 'b'.repeat(40) + 'ABCD';
  const models = await accounts.saveKey('alice', key, { fetch: api(200, [{ id: 'gpt-6.2-sol', created: 200 }, { id: 'gpt-6.3-astra', created: 300 }]) });
  assert.deepEqual(models, ['gpt-6.3-astra', 'gpt-6.2-sol']);
  assert.deepEqual(await accounts.model('alice'), { provider: 'openai', apiKey: key, model: 'gpt-6.3-astra' });
  await accounts.setModel('alice', 'gpt-6.2-sol');
  assert.equal((await accounts.status('alice')).model, 'gpt-6.2-sol');
  // Anthropic keeps its default; nothing is saved when the key is refused or its provider can't be told.
  const ant = 'sk-ant-api03-' + 'a'.repeat(40) + 'WXYZ';
  await accounts.saveKey('bob', ant, { fetch: api(200, [{ id: 'claude-opus-5-6' }]) });
  assert.deepEqual(await accounts.status('bob'), { hasKey: true, keyEnding: 'WXYZ', provider: 'anthropic', model: 'claude-opus-5-6', keys: [{ provider: 'anthropic', name: 'Anthropic', ending: 'WXYZ' }], sources: [] });
  await assert.rejects(accounts.saveKey('carol', key, { fetch: api(401, []) }), /refused that key/);
  await assert.rejects(accounts.saveKey('carol', 'mystery-key-' + 'z'.repeat(30)), /could not tell which provider/);
  assert.equal(await accounts.model('carol'), null);
  await accounts.saveKey('carol', 'mystery-key-' + 'z'.repeat(30), { provider: 'openrouter', fetch: api(200, [{ id: 'vendor/model-a' }]) });
  assert.equal((await accounts.model('carol'))!.model, 'openrouter/auto');
  await assert.rejects(accounts.setModel('dave', 'x-model'), /Save a key first/);
});
