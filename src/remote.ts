// Talks to one remote MCP server: list its tools, call one, with a time limit and a network guard.
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { Source } from './access.js';

export type RemoteTool = { name: string; description: string; inputSchema: unknown; readOnly: boolean | null };
export type Remote = {
  /** What the server says about itself when connecting. */
  about?(): { name?: string; title?: string; instructions?: string };
  tools(): Promise<RemoteTool[]>;
  call(tool: string, args: Record<string, unknown>): Promise<string>;
  close(): Promise<void>;
};
export type Connect = (source: Source, opts: { timeoutMs: number; signal?: AbortSignal }) => Promise<Remote>;

export class BlockedUrlError extends Error {}

const internal = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) {
  internal.addSubnet(net, bits, 'ipv4');
}
for (const [net, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) internal.addSubnet(net, bits, 'ipv6');

export function isInternalAddress(address: string): boolean {
  const family = isIP(address);
  if (!family) return true;
  if (family === 4) return internal.check(address, 'ipv4');
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  return mapped ? internal.check(mapped[1], 'ipv4') : internal.check(address, 'ipv6');
}

type Resolve = (host: string) => Promise<string[]>;
const dns: Resolve = async (host) => (await lookup(host, { all: true })).map((a) => a.address);

/** Throws unless the URL is https on a public address. Listed servers are third-party URLs. */
export async function assertPublicUrl(url: URL, resolve: Resolve = dns): Promise<void> {
  if (url.protocol !== 'https:') throw new BlockedUrlError(`not https: ${url.origin}`);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [host] : await resolve(host).catch(() => []);
  if (!addresses.length) throw new BlockedUrlError(`does not resolve: ${host}`);
  if (addresses.some(isInternalAddress)) throw new BlockedUrlError(`internal address: ${host}`);
}

export type HttpOptions = {
  /** Let this source be on localhost or a private network. Only for sources the user added themselves. */
  allowInternal?: (source: Source) => boolean;
  fetch?: typeof fetch;
  resolve?: Resolve;
  maxChars?: number;
  /** Bytes read from one response before it is cut off. */
  maxBytes?: number;
};

// Stops reading a response that is larger than a search result has any reason to be.
function capped(resp: Response, maxBytes: number): Response {
  if (!resp.body) return resp;
  let seen = 0;
  const limit = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > maxBytes) controller.error(new BlockedUrlError(`response over ${maxBytes} bytes`));
      else controller.enqueue(chunk);
    }
  });
  return new Response(resp.body.pipeThrough(limit), { status: resp.status, statusText: resp.statusText, headers: resp.headers });
}

// Follows redirects by hand so each hop is checked, and credentials never leave the source's own origin.
export function guardedFetch(source: Source, opts: HttpOptions = {}) {
  const doFetch = opts.fetch ?? fetch;
  const home = new URL(source.url).origin;
  const internalOk = opts.allowInternal?.(source) ?? false;
  const hasCredentials = !!source.headers && Object.keys(source.headers).length > 0;
  return async (input: string | URL, init?: RequestInit): Promise<Response> => {
    let url = new URL(String(input));
    for (let hop = 0; hop <= 3; hop++) {
      if (internalOk) {
        if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new BlockedUrlError(`not http(s): ${url.origin}`);
      } else {
        await assertPublicUrl(url, opts.resolve);
      }
      if (hasCredentials && url.origin !== home) throw new BlockedUrlError(`${source.name} redirected to ${url.origin}: its credentials stay on ${home}`);
      const resp = await doFetch(url, { ...init, redirect: 'manual' });
      const location = [301, 302, 303, 307, 308].includes(resp.status) ? resp.headers.get('location') : null;
      if (!location) return capped(resp, opts.maxBytes ?? 5_000_000);
      await resp.body?.cancel().catch(() => {});
      url = new URL(location, url);
    }
    throw new BlockedUrlError(`too many redirects: ${source.name}`);
  };
}

function textOf(result: any, maxChars: number): string {
  const parts: string[] = [];
  for (const block of Array.isArray(result?.content) ? result.content : []) {
    if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text);
    else if (block?.type === 'resource' && typeof block.resource?.text === 'string') parts.push(block.resource.text);
  }
  if (!parts.length && result?.structuredContent !== undefined) parts.push(JSON.stringify(result.structuredContent));
  return parts.join('\n').slice(0, maxChars);
}

export function httpConnect(opts: HttpOptions = {}): Connect {
  const maxChars = opts.maxChars ?? 200_000;
  return async (source, { timeoutMs, signal }) => {
    const client = new Client({ name: 'ragmap', version: '3' });
    const transport = new StreamableHTTPClientTransport(new URL(source.url), {
      requestInit: source.headers ? { headers: source.headers } : undefined,
      fetch: guardedFetch(source, opts)
    });
    const request = { timeout: timeoutMs, signal };
    try {
      await client.connect(transport, request);
    } catch (err) {
      await client.close().catch(() => {});
      throw err;
    }
    return {
      about() {
        const v = client.getServerVersion() as { name?: string; title?: string } | undefined;
        return { name: v?.name, title: v?.title, instructions: client.getInstructions() };
      },
      async tools() {
        const { tools } = await client.listTools(undefined, request);
        return tools.map((t) => ({
          name: t.name,
          description: String(t.description ?? ''),
          inputSchema: t.inputSchema,
          readOnly: typeof t.annotations?.readOnlyHint === 'boolean' ? t.annotations.readOnlyHint : null
        }));
      },
      async call(tool, args) {
        const result = await client.callTool({ name: tool, arguments: args }, undefined, request);
        const text = textOf(result, maxChars);
        if (result.isError) throw new Error(text.slice(0, 300) || 'the tool reported an error');
        return text;
      },
      close: () => client.close().catch(() => {})
    };
  };
}
