// RAGMap MCP tools. The same server is served over stdio (npx) and over streamable HTTP (ragmap.xyz/mcp).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { findServers, getServer, installConfig, loadCatalog, type Catalog } from './data.js';

export const VERSION = '2.1.0';
export const SITE = 'https://ragmap.xyz';
const bundledPath = new URL('../data/servers.json', import.meta.url);
const CACHE_MS = 10 * 60 * 1000;

// Shared by every server instance in a process; the hosted endpoint makes one server per request.
let cached: { at: number; value: Promise<Catalog> } | null = null;
function catalog(): Promise<Catalog> {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    const value = loadCatalog({ url: process.env.RAGMAP_DATA_URL, bundledPath });
    value.catch(() => (cached = null));
    cached = { at: Date.now(), value };
  }
  return cached.value;
}

function json(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] };
}

// What a tool call did, without its arguments. The hosted endpoint counts these; the npm package doesn't.
export type ToolCall = { tool: string; outcome: 'ok' | 'no_match' | 'not_found' | 'error'; results?: number };
type Report = (call: ToolCall) => void;

function counted<A>(report: Report | undefined, tool: string, run: (args: A) => Promise<{ result: ReturnType<typeof json>; outcome: ToolCall['outcome']; results?: number }>) {
  return async (args: A) => {
    try {
      const { result, outcome, results } = await run(args);
      report?.({ tool, outcome, results });
      return result;
    } catch (err) {
      report?.({ tool, outcome: 'error' });
      throw err;
    }
  };
}

// The tools only read RAGMap's own list.
function readOnly(title: string) {
  return { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
}

const INSTRUCTIONS =
  'RAGMap is a list of remote MCP servers that search a body of knowledge: the web, documentation, papers, laws, ' +
  'a product or a topic. The list is rebuilt every day from the official MCP Registry: each server must answer an ' +
  'MCP connection with no API key, and its tools must do retrieval. Use ragmap_find to find servers for what the ' +
  'user needs to know about, then ragmap_install to get the config to connect one. Listed servers are run by third ' +
  'parties. RAGMap checks only that they answered with no key and do retrieval; it does not review their content, ' +
  'accuracy, privacy or safety.';

export function createServer(opts: { onToolCall?: Report } = {}): McpServer {
  const report = opts.onToolCall;
  const server = new McpServer(
    {
      name: 'ragmap',
      title: 'RAGMap',
      version: VERSION,
      websiteUrl: SITE,
      icons: [{ src: `${SITE}/icon.png`, mimeType: 'image/png', sizes: ['512x512'] }]
    },
    { instructions: INSTRUCTIONS }
  );

  server.registerTool(
    'ragmap_find',
    {
      title: 'Find knowledge servers',
      description:
        'Find a remote MCP server that can search a body of knowledge (docs, web, papers, laws, a product, a topic). ' +
        'Every listed server answered an MCP connection with no API key in the last daily check. ' +
        'Describe what you need to know about, e.g. "EU cosmetics regulation" or "web search". Leave empty to list servers.',
      inputSchema: {
        need: z.string().optional().describe('What knowledge you need, in a few words'),
        limit: z.number().int().min(1).max(50).optional()
      },
      annotations: readOnly('Find knowledge servers')
    },
    counted(report, 'ragmap_find', async ({ need, limit }: { need?: string; limit?: number }) => {
      const data = await catalog();
      const results = findServers(data, need, limit ?? 10);
      const result = json({
        checkedAt: data.generatedAt,
        count: results.length,
        servers: results.map((s) => ({ name: s.name, knowledge: s.knowledge, topics: s.topics, url: s.url, tools: s.tools, lastOk: s.lastOk })),
        ...(results.length ? {} : { hint: 'No match. Try broader words, or call with no need to see every server.' })
      });
      return { result, outcome: results.length ? 'ok' : 'no_match', results: results.length };
    })
  );

  server.registerTool(
    'ragmap_get',
    {
      title: 'Get a server',
      description: 'Get one server from the RAGMap list by its registry name, e.g. "io.github.example/docs".',
      inputSchema: { name: z.string() },
      annotations: readOnly('Get a server')
    },
    counted(report, 'ragmap_get', async ({ name }: { name: string }) => {
      const found = getServer(await catalog(), name);
      return found ? { result: json(found), outcome: 'ok' } : { result: json({ error: `Not in the list: ${name}` }), outcome: 'not_found' };
    })
  );

  server.registerTool(
    'ragmap_install',
    {
      title: 'Get connection config',
      description: 'Get copy-paste config to connect a listed server to Claude Code or any MCP client.',
      inputSchema: { name: z.string() },
      annotations: readOnly('Get connection config')
    },
    counted(report, 'ragmap_install', async ({ name }: { name: string }) => {
      const found = getServer(await catalog(), name);
      return found
        ? { result: json({ name: found.name, url: found.url, ...installConfig(found) }), outcome: 'ok' }
        : { result: json({ error: `Not in the list: ${name}` }), outcome: 'not_found' };
    })
  );

  return server;
}
