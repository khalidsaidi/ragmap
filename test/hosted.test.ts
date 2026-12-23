import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ResultCache } from '../src/ask.ts';
import type { Catalog, Server } from '../src/data.ts';
import { AccountError, Accounts, ASKS_PER_HOUR, challenge, hostedAsk, LimitError, memoryCounter, memoryStore, overLimit, resourceMetadata } from '../src/hosted.ts';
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
  assert.deepEqual(await accounts.status('alice'), { hasKey: true, keyEnding: 'WXYZ', provider: 'anthropic', model: 'claude-opus-5-6', sources: [{ name: 'acme/wiki', url: 'https://wiki.acme.example/mcp', knowledge: 'Acme wiki: vacation policy', headers: ['Authorization'] }] });
  assert.ok(!JSON.stringify(await accounts.status('alice')).includes('acme-token'));

  // Alice's stored record copied onto Bob's account gives Bob nothing.
  store.records.set('bob', { ...store.records.get('alice')! });
  assert.equal(await accounts.key('bob'), null);
  assert.deepEqual(await accounts.sources('bob'), []);
  // Nor does a record read with another server secret, or a key stored in the sources slot.
  assert.equal(await new Accounts(store, Buffer.alloc(32, 8)).key('alice'), null);
  const r = store.records.get('alice')!;
  store.records.set('alice', { ...r, sources: r.key });
  assert.deepEqual(await accounts.sources('alice'), []);
  store.records.set('alice', r);

  await accounts.removeKey('alice');
  assert.equal(await accounts.key('alice'), null);
  assert.equal((await accounts.sources('alice')).length, 1);
  await accounts.remove('alice');
  assert.deepEqual(await accounts.status('alice'), { hasKey: false, keyEnding: null, provider: null, model: null, sources: [] });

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
