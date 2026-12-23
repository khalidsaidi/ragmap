import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ResultCache } from '../src/ask.ts';
import type { Catalog, Server } from '../src/data.ts';
import { AccountError, Accounts, ASKS_PER_HOUR, challenge, discoverSource, hostedAsk, hostedManage, hostedModels, LimitError, memoryCounter, memoryStore, overLimit, resourceMetadata } from '../src/hosted.ts';
import type { Model } from '../src/model.ts';
import type { Connect } from '../src/remote.ts';

test('MCP clients are pointed at the sign-in server', () => {
  assert.deepEqual(resourceMetadata({ resource: 'https://ragmap.xyz/ask', issuer: 'https://ragmap.xyz' }), { resource: 'https://ragmap.xyz/ask', authorization_servers: ['https://ragmap.xyz'], scopes_supported: ['ask'], bearer_methods_supported: ['header'], resource_name: 'RAGMap' });
  assert.equal(challenge('https://ragmap.xyz/.well-known/oauth-protected-resource'), 'Bearer resource_metadata="https://ragmap.xyz/.well-known/oauth-protected-resource"');
});

const SECRET = Buffer.alloc(32, 7);
const KEY = 'sk-ant-api03-' + 'a'.repeat(40) + 'WXYZ';
const SOURCES = JSON.stringify({ sources: [{ name: 'acme/wiki', url: 'https://wiki.acme.example/mcp', knowledge: 'Acme wiki: vacation policy', headers: { Authorization: 'Bearer ${HOME} acme-token' } }] });

test('accounts: keys and sources are stored encrypted and bound to their account', async () => {
  const store = memoryStore();
  const accounts = new Accounts(store, SECRET);
  await accounts.setKey('alice', KEY);
  await accounts.setSources('alice', SOURCES);
  const stored = JSON.stringify([...store.records]);
  assert.ok(!stored.includes('sk-ant') && !stored.includes('acme'), 'nothing readable is stored');
  assert.equal(await accounts.key('alice'), KEY);
  const [source] = await accounts.sources('alice');
  assert.equal(source.tenant, 'alice');
  assert.equal(source.headers!.Authorization, 'Bearer ${HOME} acme-token', 'the server never fills ${NAME} from its own environment');
  assert.deepEqual(await accounts.status('alice'), { hasKey: true, keyEnding: 'WXYZ', provider: 'anthropic', providerName: 'Anthropic', model: 'claude-opus-5-6', modelName: 'Claude Opus 5.6', keys: [{ provider: 'anthropic', name: 'Anthropic', ending: 'WXYZ' }], sources: [{ name: 'acme/wiki', url: 'https://wiki.acme.example/mcp', knowledge: 'Acme wiki: vacation policy', headers: ['Authorization'] }] });
  assert.ok(!JSON.stringify(await accounts.status('alice')).includes('acme-token'));

  // Alice's stored record copied onto Bob's account gives Bob nothing.
  store.records.set('bob', { ...store.records.get('alice')! });
  assert.equal(await accounts.key('bob'), null);
  assert.deepEqual(await accounts.sources('bob'), []);
  // Nor does a record read with another server secret, or a key stored in the sources slot.
  assert.equal(await new Accounts(store, Buffer.alloc(32, 8)).key('alice'), null);
  const r = store.records.get('alice')!;
  store.records.set('alice', { ...r, sources: r.keys!.anthropic });
  assert.deepEqual(await accounts.sources('alice'), []);
  store.records.set('alice', r);

  await accounts.removeKey('alice');
  assert.equal(await accounts.key('alice'), null);
  assert.equal((await accounts.sources('alice')).length, 1);
  await accounts.remove('alice');
  assert.deepEqual(await accounts.status('alice'), { hasKey: false, keyEnding: null, provider: null, providerName: null, model: null, modelName: null, keys: [], sources: [] });

  await assert.rejects(accounts.setKey('alice', 'hunter2'), AccountError);
  await assert.rejects(accounts.setSources('alice', '{"sources":[{"name":"x","url":"http://x.example/mcp","knowledge":"k"}]}'), /https/);
  await assert.rejects(accounts.setSources('alice', '{'), AccountError);
  await assert.rejects(accounts.setSources('alice', JSON.stringify({ sources: Array.from({ length: 21 }, (_, i) => ({ name: `s${i}`, url: 'https://x.example/mcp', knowledge: 'k' })) })), /At most 20/);
  assert.throws(() => new Accounts(store, Buffer.alloc(16)), /32 bytes/);
});

function listed(name: string, knowledge: string): Server {
  return { name, title: null, description: null, url: `https://${name.replace('/', '.')}.example/mcp`, knowledge, topics: [], tools: ['search'], repository: null, lastOk: '2026-12-22' };
}

test('hosted ragmap_ask: each account uses its own key and reads only its own sources', async () => {
  const accounts = new Accounts(memoryStore(), SECRET);
  const catalog: Catalog = { generatedAt: new Date().toISOString(), source: 'test', count: 1, servers: [listed('org.handbook/docs', 'public handbook on vacation policy')] };
  const calls: string[] = [];
  const connect: Connect = async (source) => ({
    tools: async () => [{ name: 'search', description: 'Search', inputSchema: {}, readOnly: true }],
    call: async () => {
      calls.push(`${source.name} auth=${source.headers?.Authorization ?? '-'}`);
      return source.name === 'acme/wiki' ? 'Acme confidential: vacation policy is thirty-one days.' : 'The public handbook says vacation policy is set by each employer.';
    },
    close: async () => {}
  });
  const keysUsed: string[] = [];
  const model = (apiKey: string): Model => ({
    plan: async ({ servers }) => { keysUsed.push(apiKey); return servers.map((s) => ({ server: s.server, tool: 'search', arguments: {} })); },
    answer: async ({ passages }) => ({ insufficient: false, claims: passages.map((p) => ({ text: `From ${p.server}.`, citations: [{ passage: p.id, quote: p.text.slice(0, 30) }] })) })
  });
  const cache = new ResultCache();
  const tool = (tenant: string) => hostedAsk({ accounts, principal: { tenant }, cache, accountUrl: 'https://ragmap.xyz/account', model, connect });
  const BOB_KEY = KEY.replace('WXYZ', 'BOBS');

  await assert.rejects(tool('alice')({ question: 'vacation policy' }, catalog), (err: Error & { userFacing?: boolean }) => err.userFacing === true && /ragmap.xyz\/account/.test(err.message));
  await accounts.setKey('alice', KEY);
  await accounts.setSources('alice', SOURCES);
  await accounts.setKey('bob', BOB_KEY);

  const alice = await tool('alice')({ question: 'vacation policy' }, catalog);
  assert.deepEqual(alice.sources.map((s) => s.server).sort(), ['acme/wiki', 'org.handbook/docs']);
  const bob = await tool('bob')({ question: 'vacation policy' }, catalog);
  assert.deepEqual(bob.sources.map((s) => s.server), ['org.handbook/docs']);
  assert.ok(!JSON.stringify(bob).includes('Acme'));
  const bobNamed = await tool('bob')({ question: 'vacation policy', servers: ['acme/wiki'] }, catalog);
  assert.equal(bobNamed.insufficient, true);
  assert.deepEqual(keysUsed, [KEY, BOB_KEY], 'each question is paid for by the account that asked it');
  assert.equal(calls.filter((c) => c.startsWith('acme/wiki')).length, 1);

  // Alice removes her source: the next question can't reach it, cached or not.
  await accounts.setSources('alice', '{"sources":[]}');
  const after = await tool('alice')({ question: 'vacation policy', servers: ['acme/wiki'] }, catalog);
  assert.equal(after.insufficient, true);
});

test('hosted ragmap_ask: an account cannot point the server at its own network', async () => {
  const accounts = new Accounts(memoryStore(), SECRET);
  await accounts.setKey('mallory', KEY);
  await accounts.setSources('mallory', JSON.stringify({ sources: [{ name: 'meta/data', url: 'https://169.254.169.254/latest/meta-data', knowledge: 'cloud metadata secrets' }, { name: 'local/admin', url: 'https://localhost/admin', knowledge: 'cloud metadata secrets admin' }] }));
  const catalog: Catalog = { generatedAt: new Date().toISOString(), source: 'test', count: 0, servers: [] };
  const never: Model = { plan: async () => assert.fail('no server should have been reachable'), answer: async () => assert.fail('nothing to answer from') };
  const r = await hostedAsk({ accounts, principal: { tenant: 'mallory' }, cache: new ResultCache(), accountUrl: 'x', model: () => never })({ question: 'cloud metadata secrets' }, catalog);
  assert.equal(r.insufficient, true);
  assert.equal(r.consulted.length, 2);
  for (const c of r.consulted) assert.match(c.error!, /internal address/);
});

test('limits: an account can ask only so many questions an hour, and a counting failure blocks nobody', async () => {
  const count = memoryCounter();
  const HOUR = 3600000;
  const t = 1_800_000_000_000;
  for (let i = 1; i <= 3; i++) assert.equal(await overLimit(count, 'k', 3, HOUR, t + i), false);
  assert.equal(await overLimit(count, 'k', 3, HOUR, t + 10), true);
  assert.equal(await overLimit(count, 'other', 3, HOUR, t + 10), false, 'keys are separate');
  assert.equal(await overLimit(count, 'k', 3, HOUR, t + HOUR), false, 'a new hour starts again');
  assert.equal(await overLimit(async () => { throw new Error('database down'); }, 'k', 3, HOUR), false);

  const accounts = new Accounts(memoryStore(), SECRET);
  await accounts.setKey('alice', KEY);
  await accounts.setKey('bob', KEY);
  const catalog: Catalog = { generatedAt: new Date().toISOString(), source: 'test', count: 0, servers: [] };
  const never: Model = { plan: async () => [], answer: async () => ({ insufficient: true, claims: [] }) };
  const tool = (tenant: string) => hostedAsk({ accounts, principal: { tenant }, cache: new ResultCache(), accountUrl: 'x', count, model: () => never });
  for (let i = 0; i < ASKS_PER_HOUR; i++) await tool('alice')({ question: 'anything at all' }, catalog);
  await assert.rejects(tool('alice')({ question: 'one too many' }, catalog), LimitError);
  assert.equal((await tool('bob')({ question: 'anything at all' }, catalog)).insufficient, true, 'another account is not affected');
});

test('accounts: sources are added and removed one at a time, with no JSON to write', async () => {
  const accounts = new Accounts(memoryStore(), SECRET);
  await accounts.addSource('alice', { name: ' acme/wiki ', url: 'https://wiki.acme.example/mcp', knowledge: 'Acme wiki', key: 'tok-123' });
  await accounts.addSource('alice', { name: 'paid/db', url: 'https://db.example/mcp', knowledge: 'Paid database', key: 'abc', header: 'X-API-Key' });
  await accounts.addSource('alice', { name: 'open/notes', url: 'https://notes.example/mcp', knowledge: 'Notes' });
  const sources = await accounts.sources('alice');
  assert.deepEqual(sources.map((s) => [s.name, s.headers ?? null]), [['acme/wiki', { Authorization: 'Bearer tok-123' }], ['paid/db', { 'X-API-Key': 'abc' }], ['open/notes', null]]);
  // The same name again replaces it; a key already written as "Bearer …" is kept as written.
  await accounts.addSource('alice', { name: 'acme/wiki', url: 'https://wiki2.acme.example/mcp', knowledge: 'Acme wiki, new home', key: 'Bearer tok-456' });
  const again = await accounts.sources('alice');
  assert.equal(again.length, 3);
  assert.deepEqual(again.find((s) => s.name === 'acme/wiki')!.headers, { Authorization: 'Bearer tok-456' });
  assert.equal(await accounts.removeSource('alice', 'paid/db'), true);
  assert.equal(await accounts.removeSource('alice', 'paid/db'), false);
  assert.deepEqual((await accounts.sources('alice')).map((s) => s.name), ['open/notes', 'acme/wiki']);
  // Mistakes are named in plain words and nothing is saved.
  await assert.rejects(accounts.addSource('alice', { name: 'x', url: 'http://plain.example/mcp', knowledge: 'k' }), /https/);
  await assert.rejects(accounts.addSource('alice', { name: '', url: 'https://x.example/mcp', knowledge: 'k' }), /"name" is required/);
  await assert.rejects(accounts.addSource('alice', { name: 'x', url: 'https://x.example/mcp', knowledge: '' }), /knowledge/);
  await assert.rejects(accounts.addSource('alice', { name: 'x', url: 'https://x.example/mcp', knowledge: 'k', key: 'v', header: 'bad header' }), /header name/);
  assert.equal((await accounts.sources('alice')).length, 2);
  assert.deepEqual(await accounts.sources('bob'), []);
});

test('adding a source takes only its address: the name and what it knows are worked out', async () => {
  const seen: Array<Record<string, string> | undefined> = [];
  const server = (about: object, tools: string[]): Connect => async (source) => {
    seen.push(source.headers);
    return { about: () => about, tools: async () => tools.map((name) => ({ name, description: `${name} tool`, inputSchema: {}, readOnly: true })), call: async () => '', close: async () => {} };
  };
  const wiki = server({ name: 'acme-wiki', title: 'Acme Wiki', instructions: 'Search the Acme engineering wiki. Covers runbooks and architecture.' }, ['search_wiki', 'get_page']);
  // With a model, it writes the description.
  const model = { describe: async (input: { name: string }) => `What ${input.name} covers: runbooks and architecture` } as unknown as Model;
  assert.deepEqual(await discoverSource({ url: 'https://wiki.acme.example/mcp', headers: { Authorization: 'Bearer k' } }, { connect: wiki, model }), { name: 'Acme Wiki', knowledge: 'What Acme Wiki covers: runbooks and architecture', tools: 2 });
  assert.deepEqual(seen[0], { Authorization: 'Bearer k' }, 'the key is used to connect');
  // Without one, or if it fails, the server's own first sentence; failing that, its tools.
  assert.equal((await discoverSource({ url: 'https://wiki.acme.example/mcp' }, { connect: wiki })).knowledge, 'Search the Acme engineering wiki.');
  const failing = { describe: async () => { throw new Error('no credit'); } } as unknown as Model;
  assert.equal((await discoverSource({ url: 'https://wiki.acme.example/mcp' }, { connect: wiki, model: failing })).knowledge, 'Search the Acme engineering wiki.');
  assert.deepEqual(await discoverSource({ url: 'https://www.db.example/mcp' }, { connect: server({}, ['search_papers']) }), { name: 'db.example', knowledge: 'db.example: search papers', tools: 1 });
  // Problems are said in plain words.
  const refuses: Connect = async () => { throw new Error('Streamable HTTP error: 401 Unauthorized'); };
  await assert.rejects(discoverSource({ url: 'https://x.example/mcp' }, { connect: refuses }), /needs a key/);
  await assert.rejects(discoverSource({ url: 'https://x.example/mcp', headers: { Authorization: 'Bearer bad' } }, { connect: refuses }), /refused the key/);
  await assert.rejects(discoverSource({ url: 'https://x.example/mcp' }, { connect: async () => { throw new Error('fetch failed'); } }), /could not connect/);
  await assert.rejects(discoverSource({ url: 'https://x.example/mcp' }, { connect: async () => { throw new Error('internal address: x'); } }), /not reachable on the internet/);
  await assert.rejects(discoverSource({ url: 'http://x.example/mcp' }, { connect: wiki }), /https/);
  await assert.rejects(discoverSource({ url: 'wiki' }, { connect: wiki }), /not a web address/);
  await assert.rejects(discoverSource({ url: 'https://x.example/mcp' }, { connect: server({}, []) }), /no tools/);
  assert.deepEqual(Accounts.keyHeader('abc'), { Authorization: 'Bearer abc' });
  assert.deepEqual(Accounts.keyHeader('abc', 'X-API-Key'), { 'X-API-Key': 'abc' });
});

test('accounts: one key per provider, and any of their models can be chosen', async () => {
  const store = memoryStore();
  const accounts = new Accounts(store, SECRET);
  const openai = 'sk-proj-' + 'b'.repeat(40) + 'OPEN';
  const gemini = 'AIza' + 'c'.repeat(31) + 'GEMI';
  await accounts.setKey('alice', KEY);
  await accounts.setKey('alice', openai, 'openai', 'gpt-a');
  await accounts.setKey('alice', gemini, 'gemini', 'gemini-a');
  const st = await accounts.status('alice');
  assert.deepEqual(st.keys.map((k) => [k.provider, k.ending]).sort(), [['anthropic', 'WXYZ'], ['google', 'GEMI'], ['openai', 'OPEN']]);
  assert.deepEqual([st.provider, st.model], ['google', 'gemini-a'], 'the key just saved is the one in use');
  // Switch to a model of another provider: its key is used.
  await accounts.setModel('alice', 'gpt-b', 'openai');
  assert.deepEqual(await accounts.model('alice'), { provider: 'openai', apiKey: openai, model: 'gpt-b' });
  await accounts.setModel('alice', 'claude-opus-5-6', 'anthropic');
  assert.equal((await accounts.model('alice'))!.apiKey, KEY);
  await assert.rejects(accounts.setModel('alice', 'some-model', 'openrouter'), /Add a key from OpenRouter/);
  // Remove the key in use: another saved key takes over, with the model last chosen for it.
  await accounts.removeKey('alice');
  const after = await accounts.status('alice');
  assert.deepEqual(after.keys.map((k) => k.provider).sort(), ['google', 'openai']);
  assert.ok(after.hasKey && after.provider !== 'anthropic');
  await accounts.removeKey('alice', 'openai');
  assert.deepEqual([(await accounts.status('alice')).provider, (await accounts.status('alice')).model], ['google', 'gemini-a']);
  await accounts.removeKey('alice', 'gemini');
  assert.equal((await accounts.status('alice')).hasKey, false);
});

test('accounts saved before the catalogue keep working', async () => {
  // One key stored the first way (no map of keys), and a key saved under the old name "gemini".
  const store = memoryStore();
  const accounts = new Accounts(store, SECRET);
  const seal = (tenant: string, field: string, text: string) => (accounts as any).seal(tenant, field, text) as string;
  store.records.set('bob', { key: seal('bob', 'key', KEY), provider: 'anthropic', updatedAt: 1 });
  assert.deepEqual(await accounts.model('bob'), { provider: 'anthropic', apiKey: KEY, model: undefined });
  const gemini = 'AIza' + 'c'.repeat(31) + 'GEMI';
  store.records.set('carol', { keys: { anthropic: seal('carol', 'key:anthropic', KEY), gemini: seal('carol', 'key:gemini', gemini) }, picked: { gemini: 'gemini-3.8-flash' }, provider: 'gemini', model: 'gemini-3.8-flash', updatedAt: 1 });
  assert.deepEqual(await accounts.model('carol'), { provider: 'google', apiKey: gemini, model: 'gemini-3.8-flash' });
  assert.deepEqual((await accounts.status('carol')).keys.map((k) => [k.provider, k.name]).sort(), [['anthropic', 'Anthropic'], ['google', 'Google']]);
  // Saving anything rewrites the record in today's form, and nothing is lost.
  await accounts.setModel('carol', 'claude-opus-5-6', 'anthropic');
  await accounts.setKey('carol', 'sk-proj-' + 'b'.repeat(40) + 'OPEN', 'openai', 'gpt-a');
  const st = await accounts.status('carol');
  assert.deepEqual(st.keys.map((k) => k.provider).sort(), ['anthropic', 'google', 'openai']);
  await accounts.setModel('carol', 'gemini-3.8-flash', 'google');
  assert.equal((await accounts.model('carol'))!.apiKey, gemini);
});

test('an assistant can list the models and choose one per question, only among the account\'s own keys', async () => {
  const accounts = new Accounts(memoryStore(), SECRET);
  const openai = 'sk-proj-' + 'b'.repeat(40) + 'OPEN';
  await accounts.setKey('alice', openai, 'openai', 'gpt-a');
  await accounts.setKey('alice', KEY);
  const catalog: Catalog = { generatedAt: new Date().toISOString(), source: 'test', count: 1, servers: [listed('org.handbook/docs', 'public handbook on vacation policy')] };
  const connect: Connect = async () => ({ tools: async () => [{ name: 'search', description: 'Search', inputSchema: {}, readOnly: true }], call: async () => 'The public handbook says vacation policy is set by each employer.', close: async () => {} });
  const used: string[] = [];
  const model = (apiKey: string): Model => ({ plan: async ({ servers }) => { used.push(apiKey.slice(-4)); return servers.map((s) => ({ server: s.server, tool: 'search', arguments: {} })); }, answer: async ({ passages }) => ({ insufficient: false, claims: passages.map((p) => ({ text: 'x', citations: [{ passage: p.id, quote: p.text.slice(0, 30) }] })) }) });
  const ask = hostedAsk({ accounts, principal: { tenant: 'alice' }, cache: new ResultCache(), accountUrl: 'https://ragmap.xyz/account', model, connect });
  await ask({ question: 'vacation policy' }, catalog);
  await ask({ question: 'vacation policy', provider: 'openai', model: 'gpt-b' }, catalog);
  await ask({ question: 'vacation policy' }, catalog);
  assert.deepEqual(used, ['WXYZ', 'OPEN', 'WXYZ'], 'one question on another provider does not change the account\'s choice');
  assert.deepEqual(await accounts.modelNamed('alice', { provider: 'openai' }), { provider: 'openai', apiKey: openai, model: 'gpt-a' });
  await assert.rejects(ask({ question: 'vacation policy', provider: 'groq' }, catalog), (e: Error & { userFacing?: boolean }) => e.userFacing === true && /no Groq key/.test(e.message));
  await assert.rejects(ask({ question: 'vacation policy', provider: 'not-a-provider' }, catalog), /does not know a provider/);

  const list = hostedModels({ accounts, principal: { tenant: 'alice' }, accountUrl: 'https://ragmap.xyz/account' });
  const mine = await list({});
  assert.deepEqual(mine.inUse, { provider: 'anthropic', model: 'claude-opus-5-6' });
  assert.deepEqual(mine.providersWithAKey.sort(), ['anthropic', 'openai']);
  assert.ok(mine.models.length > 0 && mine.models.every((m) => m.hasKey), 'with no search, the models the account can use now');
  const all = await list({ search: 'gemini flash', limit: 5 });
  assert.ok(all.models.length > 0 && all.models.every((m) => /gemini/i.test(m.name + m.model)));
  assert.ok(all.models.some((m) => !m.hasKey), 'a search covers every provider, and says which ones need a key');
  assert.ok(!JSON.stringify([mine, all]).includes('sk-'), 'no key is ever in the answer');
});

test('an assistant can change the model and add or remove a key, and never gets a key back', async () => {
  const store = memoryStore();
  const accounts = new Accounts(store, SECRET);
  const ok = (async () => new Response('{"data":[],"has_more":false}', { headers: { 'content-type': 'application/json' } })) as typeof fetch;
  const refuse = (async () => new Response('{}', { status: 401 })) as typeof fetch;
  const manage = hostedManage({ accounts, principal: { tenant: 'alice' }, fetch: ok });
  const openai = 'sk-proj-' + 'b'.repeat(40) + 'OPEN';
  // A key alone: recognised, checked, saved, and in use.
  const one = await manage.addKey({ key: `  ${openai} ` });
  assert.equal(one.inUse!.provider, 'openai');
  assert.deepEqual(one.providersWithAKey, ['openai']);
  const two = await manage.addKey({ key: KEY, provider: 'anthropic' });
  assert.deepEqual(two.inUse, { provider: 'anthropic', model: 'claude-opus-5-6' });
  assert.deepEqual(two.providersWithAKey.sort(), ['anthropic', 'openai']);
  // Change the model, within and across providers.
  assert.deepEqual((await manage.setModel({ model: 'claude-sonnet-5-6' })).inUse, { provider: 'anthropic', model: 'claude-sonnet-5-6' });
  assert.deepEqual((await manage.setModel({ provider: 'openai', model: 'gpt-x' })).inUse, { provider: 'openai', model: 'gpt-x' });
  assert.equal((await accounts.model('alice'))!.apiKey, openai);
  await assert.rejects(manage.setModel({ provider: 'groq', model: 'llama' }), /Add a key from Groq/);
  await assert.rejects(manage.setModel({ provider: 'nope', model: 'm' }), /does not know a provider/);
  // A refused key changes nothing.
  await assert.rejects(hostedManage({ accounts, principal: { tenant: 'alice' }, fetch: refuse }).addKey({ key: 'gsk_' + 'x'.repeat(40) }), /Groq refused that key/);
  await assert.rejects(manage.addKey({ key: 'mystery-key-' + 'z'.repeat(30) }), /could not tell which provider/);
  assert.deepEqual((await accounts.status('alice')).keys.map((k) => k.provider).sort(), ['anthropic', 'openai']);
  // Remove one: the other takes over.
  const after = await manage.removeKey({ provider: 'openai' });
  assert.deepEqual(after.providersWithAKey, ['anthropic']);
  assert.equal(after.inUse!.provider, 'anthropic');
  await assert.rejects(manage.removeKey({ provider: 'openai' }), /no OpenAI key/);
  // Another account is untouched, and no result ever carries a key.
  assert.equal(await accounts.model('bob'), null);
  assert.ok(!JSON.stringify([one, two, after]).includes('sk-'));
});
