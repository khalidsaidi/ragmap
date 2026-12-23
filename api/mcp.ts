// Hosted MCP endpoint (Vercel), streamable HTTP, stateless.
//   https://ragmap.xyz/mcp   no sign-in: the three list tools, as always.
//   https://ragmap.xyz/ask   signed in (when sign-in is configured): the same three plus ragmap_ask, which
//                            runs on the account's own Anthropic key and may read the account's own sources.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { randomUUID } from 'node:crypto';
import { createServer, type AskTool, type ManageTools, type ModelsTool, type ToolCall } from '../dist/tools.js';

const SITE = 'https://ragmap.xyz';

// Each tool call becomes one GA4 event: tool name, outcome and result count only, never the arguments.
const GA = 'https://www.google-analytics.com/mp/collect?measurement_id=G-3XT8QRSQCL&api_secret=';

async function sendToGA(calls: ToolCall[]) {
  const secret = process.env.GA_API_SECRET;
  if (!secret || !calls.length) return;
  const events = calls.map((c) => ({
    name: 'mcp_tool_call',
    params: { tool_name: c.tool, outcome: c.outcome, ...(c.results === undefined ? {} : { results: c.results }), engagement_time_msec: 1 }
  }));
  try {
    // A random id per request: GA needs one, and there is no user to identify.
    await fetch(GA + encodeURIComponent(secret), {
      method: 'POST',
      body: JSON.stringify({ client_id: randomUUID(), non_personalized_ads: true, events }),
      signal: AbortSignal.timeout(2000)
    });
  } catch {
    // Analytics must never break the server.
  }
}

function cors(res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization');
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    // Stateless server: no server-initiated stream and no sessions to delete.
    res.statusCode = 405;
    res.setHeader('Allow', 'POST, OPTIONS');
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Use POST. Setup guide: https://ragmap.xyz' }, id: null }));
    return;
  }
  let ask: AskTool | undefined;
  let models: ModelsTool | undefined;
  let manage: ManageTools | undefined;
  if (new URL(req.url ?? '/', SITE).searchParams.get('auth') === 'required') {
    // Loaded only here, so the public endpoint starts exactly as before.
    const [{ challenge, hostedAsk, hostedManage, hostedModels }, { hosted, count }] = await Promise.all([import('../dist/hosted.js'), import('./_hosted.js')]);
    const h = hosted();
    res.setHeader('Content-Type', 'application/json');
    if (!h) {
      res.statusCode = 404;
      res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Sign-in is not available. Use https://ragmap.xyz/mcp' }, id: null }));
      return;
    }
    const principal = await h.verify(req.headers.authorization).catch((err) => {
      console.error('mcp auth', (err as Error).message);
      return null;
    });
    if (!principal) {
      // The MCP client reads this and starts sign-in.
      res.statusCode = 401;
      res.setHeader('WWW-Authenticate', challenge(`${SITE}/.well-known/oauth-protected-resource`));
      res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32001, message: 'Sign in to use https://ragmap.xyz/ask, or use https://ragmap.xyz/mcp without signing in.' }, id: null }));
      return;
    }
    ask = hostedAsk({ accounts: h.accounts, principal: { tenant: principal.tenant }, cache: h.cache, rank: h.rank, count, accountUrl: `${SITE}/account` });
    models = hostedModels({ accounts: h.accounts, principal: { tenant: principal.tenant }, accountUrl: `${SITE}/account` });
    manage = hostedManage({ accounts: h.accounts, principal: { tenant: principal.tenant } });
  }
  const calls: ToolCall[] = [];
  const server = createServer({ onToolCall: (call) => calls.push(call), ask, models, manage });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
  // The response has been sent; report after it so callers never wait on analytics.
  await sendToGA(calls);
}
