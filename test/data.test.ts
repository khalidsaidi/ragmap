import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { findServers, getServer, installConfig, loadCatalog, type Catalog, type Server } from '../src/data.ts';

function server(over: Partial<Server>): Server {
  return {
    name: 'io.example/x',
    title: null,
    description: null,
    url: 'https://example.com/mcp',
    knowledge: '',
    topics: [],
    tools: [],
    repository: null,
    lastOk: '2026-10-31',
    ...over
  };
}

const catalog: Catalog = {
  generatedAt: '2026-10-31T00:00:00.000Z',
  source: 'https://registry.modelcontextprotocol.io',
  count: 3,
  servers: [
    server({ name: 'io.example/eu-cosmetics', knowledge: 'EU cosmetics safety rules', topics: ['regulation', 'cosmetics', 'eu'] }),
    server({ name: 'io.example/web', knowledge: 'Search the public web', topics: ['web'], tools: ['web_search'] }),
    server({ name: 'io.example/laws', knowledge: 'Austrian federal law and case law', topics: ['law', 'austria'] })
  ]
};

test('find ranks topic matches first', () => {
  const results = findServers(catalog, 'cosmetics regulation in the EU');
  assert.equal(results[0].name, 'io.example/eu-cosmetics');
  assert.equal(results.length, 1);
});

test('find matches word stems', () => {
  assert.equal(findServers(catalog, 'regulations')[0]?.name, 'io.example/eu-cosmetics');
});

test('find with no need lists servers', () => {
  assert.equal(findServers(catalog, undefined, 2).length, 2);
});

test('find with no match returns nothing', () => {
  assert.deepEqual(findServers(catalog, 'volcano'), []);
});

test('get and install', () => {
  const s = getServer(catalog, 'io.example/web')!;
  const config = installConfig(s);
  assert.equal(config.claudeCode, 'claude mcp add --transport http web https://example.com/mcp');
  assert.deepEqual(config.json, { mcpServers: { web: { type: 'http', url: 'https://example.com/mcp' } } });
  assert.equal(getServer(catalog, 'nope'), undefined);
});

test('load falls back to the bundled copy when the URL fails', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ragmap-'));
  const file = path.join(dir, 'servers.json');
  await fs.writeFile(file, JSON.stringify(catalog));
  const loaded = await loadCatalog({ url: 'http://127.0.0.1:9/none.json', bundledPath: new URL(`file://${file}`), timeoutMs: 500 });
  assert.equal(loaded.count, 3);
  await fs.rm(dir, { recursive: true });
});

test('bundled data file is valid', async () => {
  const data = JSON.parse(await fs.readFile(new URL('../data/servers.json', import.meta.url), 'utf8')) as Catalog;
  assert.equal(data.count, data.servers.length);
  for (const s of data.servers) {
    assert.ok(s.name && s.url.startsWith('https://') && s.knowledge, s.name);
  }
});

test('tools are annotated read-only and the server has instructions', async () => {
  const { createServer } = await import('../src/tools.ts');
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([createServer().connect(a), client.connect(b)]);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['ragmap_find', 'ragmap_get', 'ragmap_install']);
  for (const t of tools) {
    assert.ok(t.title && t.annotations?.title, t.name);
    assert.equal(t.annotations?.readOnlyHint, true);
    assert.equal(t.annotations?.destructiveHint, false);
    assert.equal(t.annotations?.idempotentHint, true);
    assert.equal(t.annotations?.openWorldHint, false);
  }
  assert.match(client.getInstructions() ?? '', /third parties/);
  await client.close();
});

test('each tool call reports its tool and outcome, never its arguments', async () => {
  const { createServer } = await import('../src/tools.ts');
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');
  const calls: unknown[] = [];
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([createServer({ onToolCall: (c) => calls.push(c) }).connect(a), client.connect(b)]);
  await client.callTool({ name: 'ragmap_find', arguments: { need: 'qxzqvwk', limit: 3 } });
  await client.callTool({ name: 'ragmap_get', arguments: { name: 'no.such/server' } });
  const { servers } = (await import('../data/servers.json', { with: { type: 'json' } })).default as Catalog;
  await client.callTool({ name: 'ragmap_install', arguments: { name: servers[0].name } });
  assert.deepEqual(calls, [
    { tool: 'ragmap_find', outcome: 'no_match', results: 0 },
    { tool: 'ragmap_get', outcome: 'not_found', results: undefined },
    { tool: 'ragmap_install', outcome: 'ok', results: undefined }
  ]);
  await client.close();
});

test('webmcp.js registers the three tools within Chrome limits and answers from servers.json', async () => {
  const vm = await import('node:vm');
  const src = await fs.readFile(new URL('../public/webmcp.js', import.meta.url), 'utf8');
  const data = await fs.readFile(new URL('../data/servers.json', import.meta.url), 'utf8');
  const tools: any[] = [];
  const context = {
    document: { modelContext: { registerTool: (t: any) => { tools.push(t); } } },
    fetch: async (url: string) => {
      assert.equal(url, '/servers.json');
      return { ok: true, json: async () => JSON.parse(data) };
    }
  };
  vm.runInNewContext(src, context);
  assert.deepEqual(tools.map((t) => t.name), ['ragmap_find', 'ragmap_get', 'ragmap_install']);
  for (const t of tools) {
    assert.ok(t.name.length <= 30 && t.description.length <= 500, t.name);
    for (const p of Object.values<any>(t.inputSchema.properties)) assert.ok(p.description.length <= 150);
    assert.deepEqual({ ...t.annotations }, { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false });
  }
  const [find, get, install] = tools;
  const first = (JSON.parse(data) as Catalog).servers[0];
  const found = await find.execute(JSON.stringify({ need: 'pubmed', limit: 3 })); // older Chrome passes a JSON string
  assert.match(found, /3 server\(s\)/);
  assert.ok(found.length <= 1450);
  assert.match(await find.execute({ need: 'qxzqvwk' }), /No server matches/);
  assert.match(await get.execute({ name: first.name }), new RegExp(`URL: ${first.url.replace(/[.?]/g, '\\$&')}`));
  assert.match(await get.execute({ name: 'no.such/server' }), /Not in the RAGMap list/);
  assert.match(await install.execute({ name: first.name }), /claude mcp add --transport http /);
});

test('webmcp.js does nothing without WebMCP', async () => {
  const vm = await import('node:vm');
  const src = await fs.readFile(new URL('../public/webmcp.js', import.meta.url), 'utf8');
  vm.runInNewContext(src, { document: {}, navigator: {} });
  vm.runInNewContext(src, {});
});
