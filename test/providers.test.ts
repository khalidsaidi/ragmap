import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Accounts, memoryStore } from '../src/hosted.ts';
import { ModelError, ModelSetupError } from '../src/model.ts';
import { openAiCompatibleModel } from '../src/openai.ts';
import { checkKey, defaultModel, detectProvider, modelFor, modelFromEnv, provider as providerInfo, providers, useProviders, type ProviderInfo } from '../src/providers.ts';
import { trim } from '../scripts/build-providers.ts';
import { localManage, localModels, type Session } from '../src/local.ts';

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

// A small catalogue, so these tests don't depend on what models.dev lists today.
const CATALOGUE: ProviderInfo[] = [
  { id: 'anthropic', name: 'Anthropic', baseUrl: null, keysUrl: 'https://console.anthropic.com/settings/keys', env: ['ANTHROPIC_API_KEY'], popular: true, models: [{ id: 'claude-opus-5-6', name: 'Claude Opus 5.6', released: '2026-12-21' }, { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', released: '2026-12-21' }] },
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', keysUrl: 'https://platform.openai.com/api-keys', env: ['OPENAI_API_KEY'], popular: true, models: [{ id: 'gpt-6-luna-healthcare', name: 'GPT-6 Luna Healthcare', released: '2026-12-01' }, { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', released: '2026-11-01' }, { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', released: '2026-09-01' }] },
  { id: 'google', name: 'Google', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', keysUrl: 'https://aistudio.google.com/apikey', env: ['GOOGLE_API_KEY', 'GEMINI_API_KEY'], popular: true, models: [{ id: 'gemini-helium', name: 'Gemini Helium', released: '2026-12-10' }, { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', released: '2026-05-01' }, { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', released: '2026-10-01' }] },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', keysUrl: 'https://console.groq.com/keys', env: ['GROQ_API_KEY'], popular: true, models: [{ id: 'llama-5-70b', name: 'Llama 5 70B', released: '2026-08-01' }] },
  { id: 'smallco', name: 'SmallCo', baseUrl: 'https://api.smallco.example/v1', keysUrl: null, env: ['SMALLCO_KEY'], models: [{ id: 'small-1', name: 'Small 1', released: null }] }
];

test('providers come from the catalogue: any of them works with its own key', async () => {
  useProviders(CATALOGUE);
  try {
    assert.deepEqual(providers().map((p) => p.id), ['anthropic', 'openai', 'google', 'groq', 'smallco']);
    assert.equal(providerInfo('gemini')!.id, 'google', 'the old name still works');
    assert.equal(providerInfo('nope'), undefined);
    // The default is the newest general model, never a specialty one; Gemini's is its newest numbered flash.
    assert.equal(defaultModel('anthropic'), 'claude-opus-5-6');
    assert.equal(defaultModel('openai'), 'gpt-6.3-astra');
    assert.equal(defaultModel('google'), 'gemini-3.8-flash');
    assert.equal(defaultModel('smallco'), 'small-1');

    const seen: any[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      seen.push({ url: String(url), auth: new Headers(init.headers).get('authorization'), body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ insufficient: true, claims: [] }) } }] }));
    }) as typeof fetch;
    try {
      await modelFor({ provider: 'google', apiKey: 'g'.repeat(39) }).answer({ question: 'q', passages: [] });
      await modelFor({ provider: 'groq', apiKey: 'gsk_' + 'x'.repeat(30), model: 'llama-5-70b' }).answer({ question: 'q', passages: [] });
      await modelFor({ provider: 'smallco', apiKey: 's'.repeat(30) }).answer({ question: 'q', passages: [] });
    } finally {
      globalThis.fetch = original;
    }
    assert.deepEqual(seen.map((c) => [c.url, c.body.model, c.body.reasoning_effort ?? null]), [
      ['https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'gemini-3.8-flash', 'low'],
      ['https://api.groq.com/openai/v1/chat/completions', 'llama-5-70b', null],
      ['https://api.smallco.example/v1/chat/completions', 'small-1', null]
    ]);
    assert.equal(seen[1].auth, 'Bearer gsk_' + 'x'.repeat(30));
    assert.throws(() => modelFor({ provider: 'groq' }), /no API key for Groq/);
    assert.throws(() => modelFor({ provider: 'nope', apiKey: 'k' }), /does not know a provider called nope/);
  } finally {
    useProviders(undefined);
  }
});

test('the npm package picks its provider from the environment', () => {
  useProviders(CATALOGUE);
  try {
    const k = 'x'.repeat(40);
    assert.ok(modelFromEnv({}), 'nothing set: Anthropic, which may be signed in on this machine');
    assert.ok(modelFromEnv({ ANTHROPIC_API_KEY: k, OPENAI_API_KEY: k }), 'Anthropic first when both are set');
    assert.ok(modelFromEnv({ OPENAI_API_KEY: k }), 'the provider whose key is set, on its default model');
    assert.ok(modelFromEnv({ RAGMAP_PROVIDER: 'Gemini', GEMINI_API_KEY: k }));
    assert.ok(modelFromEnv({ RAGMAP_PROVIDER: 'smallco', RAGMAP_API_KEY: k }), 'any provider in the catalogue, with a generic key variable');
    assert.throws(() => modelFromEnv({ RAGMAP_PROVIDER: 'groq' }), /GROQ_API_KEY is not set/);
    assert.throws(() => modelFromEnv({ RAGMAP_PROVIDER: 'nope' }), /RAGMap does not know/);
  } finally {
    useProviders(undefined);
  }
});

test('a key is recognised by its shape and checked with its provider before it is saved', async () => {
  useProviders(CATALOGUE);
  try {
    assert.equal(detectProvider('sk-ant-api03-abc'), 'anthropic');
    assert.equal(detectProvider('AIzaSyabc'), 'google');
    assert.equal(detectProvider('gsk_abc'), 'groq');
    assert.equal(detectProvider('sk-proj-abc'), 'openai');
    assert.equal(detectProvider('sk-or-v1-abc'), null, 'OpenRouter is not in this catalogue');
    assert.equal(detectProvider('something-else'), null);

    const calls: string[] = [];
    const api = (status: number) => (async (url: string) => { calls.push(String(url)); return new Response('{"data":[],"has_more":false}', { status, headers: { 'content-type': 'application/json' } }); }) as typeof fetch;
    await checkKey('openai', 'sk-x', api(200));
    assert.equal(calls[0], 'https://api.openai.com/v1/models');
    await assert.rejects(checkKey('openai', 'sk-bad', api(401)), /OpenAI refused that key/);
    await assert.rejects(checkKey('groq', 'gsk_bad', api(403)), /Groq refused that key/);
    await checkKey('smallco', 'whatever', api(404));
    await checkKey('anthropic', 'sk-ant-x', api(200));
    await assert.rejects(checkKey('anthropic', 'sk-ant-bad', (async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), { status: 401, headers: { 'content-type': 'application/json' } })) as typeof fetch), /Anthropic refused that key/);

    const accounts = new Accounts(memoryStore(), Buffer.alloc(32, 7));
    const openai = 'sk-proj-' + 'b'.repeat(40) + 'ABCD';
    // A key alone: the provider is read from it and its default model is used.
    await accounts.saveKey('alice', openai, { fetch: api(200) });
    assert.deepEqual(await accounts.model('alice'), { provider: 'openai', apiKey: openai, model: 'gpt-6.3-astra' });
    // A model chosen first, then the key for its provider.
    await accounts.saveKey('alice', 'gsk_' + 'c'.repeat(40) + 'GROQ', { provider: 'groq', model: 'llama-5-70b', fetch: api(200) });
    const st = await accounts.status('alice');
    assert.deepEqual([st.provider, st.providerName, st.model, st.modelName], ['groq', 'Groq', 'llama-5-70b', 'Llama 5 70B']);
    assert.deepEqual(st.keys.map((k) => [k.provider, k.name, k.ending]), [['openai', 'OpenAI', 'ABCD'], ['groq', 'Groq', 'GROQ']]);
    // Nothing is saved when the key is refused or its provider can't be told.
    await assert.rejects(accounts.saveKey('carol', openai, { fetch: api(401) }), /refused that key/);
    await assert.rejects(accounts.saveKey('carol', 'mystery-key-' + 'z'.repeat(30)), /could not tell which provider/);
    assert.equal(await accounts.model('carol'), null);
    await assert.rejects(accounts.setModel('dave', 'x-model'), /Save a key first/);
    await assert.rejects(accounts.setKey('dave', openai, 'nope', 'm'), /does not know that provider/);
    await assert.rejects(accounts.setKey('dave', 'short', 'google', 'm'), /a Google API key/);
    await assert.rejects(accounts.setKey('dave', 'sk-proj-' + 'b'.repeat(40), 'anthropic'), /sk-ant-/);
    await assert.rejects(accounts.setKey('dave', openai, 'openai', 'bad model name!'), /model name/);
  } finally {
    useProviders(undefined);
  }
});

test('the catalogue is built from models.dev: one-key providers and their structured-output models', () => {
  const built = trim({
    anthropic: { id: 'anthropic', name: 'Anthropic', npm: '@ai-sdk/anthropic', env: ['ANTHROPIC_API_KEY'], doc: 'https://docs.example/a', models: { a: { id: 'claude-x', name: 'Claude X', structured_output: true, release_date: '2026-01-01' } } },
    openai: { id: 'openai', name: 'OpenAI', npm: '@ai-sdk/openai', env: ['OPENAI_API_KEY'], models: { old: { id: 'gpt-old', name: 'Old', structured_output: true, release_date: '2025-01-01' }, nw: { id: 'gpt-new', name: 'New', structured_output: true, release_date: '2026-06-01' }, no: { id: 'gpt-plain', name: 'Plain', structured_output: false }, img: { id: 'gpt-img', name: 'Img', structured_output: true, modalities: { output: ['image'] } }, dep: { id: 'gpt-gone', name: 'Gone', structured_output: true, status: 'deprecated' } } },
    zeta: { id: 'zeta', name: 'Zeta', npm: '@ai-sdk/openai-compatible', api: 'https://api.zeta.example/v1/', env: ['ZETA_KEY'], doc: 'https://zeta.example/docs', models: { z: { id: 'z-1', name: 'Z1', structured_output: true } } },
    bedrock: { id: 'amazon-bedrock', name: 'Amazon Bedrock', npm: '@ai-sdk/amazon-bedrock', env: [], models: { b: { id: 'b-1', structured_output: true } } },
    templated: { id: 'templated', name: 'Templated', npm: '@ai-sdk/openai-compatible', api: 'https://${ACCOUNT}.example/v1', models: { t: { id: 't-1', structured_output: true } } },
    plainhttp: { id: 'plainhttp', name: 'Plain', npm: '@ai-sdk/openai-compatible', api: 'http://plain.example/v1', models: { t: { id: 't-1', structured_output: true } } },
    nomodels: { id: 'nomodels', name: 'None', npm: '@ai-sdk/openai-compatible', api: 'https://none.example/v1', models: { t: { id: 't-1', structured_output: false } } }
  });
  assert.deepEqual(built.map((p) => p.id), ['anthropic', 'openai', 'zeta'], 'popular first; cloud accounts, templated or plain-http addresses and providers with no usable model are left out');
  assert.deepEqual(built[1].models.map((m) => m.id), ['gpt-new', 'gpt-old'], 'newest first; no image-only, deprecated or unstructured models');
  assert.equal(built[1].baseUrl, 'https://api.openai.com/v1');
  assert.equal(built[2].baseUrl, 'https://api.zeta.example/v1');
  assert.equal(built[2].keysUrl, 'https://zeta.example/docs');
  assert.equal(built[0].baseUrl, null);
  assert.equal(built[0].popular, true);
  assert.equal(built[2].popular, undefined);
});

test('the shipped catalogue has the providers people expect', () => {
  const ids = new Set(providers().map((p) => p.id));
  for (const id of ['anthropic', 'openai', 'google', 'openrouter']) assert.ok(ids.has(id), id);
  assert.ok(providers().length >= 50);
  for (const p of providers()) {
    assert.ok(p.models.length > 0 && (p.id === 'anthropic' || /^https:\/\//.test(p.baseUrl ?? '')), p.id);
    assert.ok(defaultModel(p.id), p.id);
  }
});

test('on your own machine, tools change the model and keys for the session, on top of the environment', async () => {
  useProviders(CATALOGUE);
  const saved = { ...process.env };
  for (const name of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GOOGLE_API_KEY', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'SMALLCO_KEY', 'RAGMAP_PROVIDER', 'RAGMAP_MODEL', 'RAGMAP_API_KEY']) delete process.env[name];
  try {
    process.env.OPENAI_API_KEY = 'sk-proj-' + 'e'.repeat(40);
    const session: Session = {};
    const checked: string[] = [];
    const manage = localManage(session, async (id, key) => { checked.push(id); if (key.includes('bad')) throw new Error('Groq refused that key.'); });
    const models = localModels(session);
    assert.deepEqual((await models({})).inUse, { provider: 'openai', model: 'gpt-6.3-astra' });
    // Add a key for another provider: it is checked, used from now on, and nothing is written to the environment.
    const added = await manage.addKey({ key: 'gsk_' + 'g'.repeat(40) });
    assert.deepEqual(checked, ['groq']);
    assert.deepEqual(added.inUse, { provider: 'groq', model: 'llama-5-70b' });
    assert.deepEqual(added.providersWithAKey.sort(), ['groq', 'openai']);
    assert.equal(process.env.GROQ_API_KEY, undefined);
    assert.match(added.note!, /until the RAGMap server stops/);
    await assert.rejects(manage.addKey({ key: 'gsk_bad' + 'g'.repeat(40) }), (e: Error & { userFacing?: boolean }) => e.userFacing === true && /refused/.test(e.message));
    // Change the model; a provider with no key is refused.
    assert.deepEqual((await manage.setModel({ provider: 'openai', model: 'gpt-6.2-sol' })).inUse, { provider: 'openai', model: 'gpt-6.2-sol' });
    await assert.rejects(manage.setModel({ provider: 'google', model: 'gemini-3.8-flash' }), /no Google key/);
    await assert.rejects(manage.setModel({ provider: 'nope', model: 'm' }), /does not know a provider/);
    // Remove a key, even one that came from the environment: hidden for the session.
    const removed = await manage.removeKey({ provider: 'openai' });
    assert.deepEqual(removed.providersWithAKey, ['groq']);
    assert.equal(removed.inUse!.provider, 'groq');
    assert.ok(process.env.OPENAI_API_KEY, 'the environment itself is not changed');
    await assert.rejects(manage.removeKey({ provider: 'openai' }), /no OpenAI key to remove/);
    assert.ok(!JSON.stringify([added, removed]).includes('gsk_'));
  } finally {
    for (const name of Object.keys(process.env)) if (!(name in saved)) delete process.env[name];
    Object.assign(process.env, saved);
    useProviders(undefined);
  }
});
