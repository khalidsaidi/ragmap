// Your own sources for ragmap_ask: MCP servers that need a key or are on your network, which the
// public list can't hold. Read from a JSON file on this machine and never sent anywhere but to each
// source's own URL.
//
//   { "sources": [ { "name": "acme/wiki", "url": "https://wiki.acme.example/mcp",
//                    "knowledge": "Acme engineering wiki", "topics": ["acme", "engineering"],
//                    "headers": { "Authorization": "Bearer ${ACME_WIKI_TOKEN}" } } ] }
//
// ${NAME} in a header is replaced by that environment variable, so the file itself holds no secrets.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Source } from './access.js';

export const defaultSourcesPath = () => path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'ragmap', 'sources.json');

export class SourcesError extends Error {
  readonly userFacing = true;
}

/** `env` null: headers are taken as written. A server must pass null, or ${NAME} would read its own secrets. */
export function parseSources(text: string, tenant: string, env: Record<string, string | undefined> | null = process.env): Source[] {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new SourcesError(`sources file is not JSON: ${(err as Error).message}`);
  }
  if (!Array.isArray(data?.sources)) throw new SourcesError('sources file needs a "sources" array');
  const seen = new Set<string>();
  return data.sources.map((s: any, i: number): Source => {
    const at = `sources[${i}]`;
    if (typeof s?.name !== 'string' || !s.name.trim()) throw new SourcesError(`${at}: "name" is required`);
    if (seen.has(s.name)) throw new SourcesError(`${at}: duplicate name ${s.name}`);
    seen.add(s.name);
    let url: URL;
    try {
      url = new URL(s.url);
    } catch {
      throw new SourcesError(`${at} (${s.name}): "url" is not a URL`);
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new SourcesError(`${at} (${s.name}): "url" must be http or https`);
    if (typeof s.knowledge !== 'string' || !s.knowledge.trim()) throw new SourcesError(`${at} (${s.name}): "knowledge" is required: say what this source knows about, it is how questions are matched to it`);
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(s.headers ?? {})) {
      if (typeof value !== 'string') throw new SourcesError(`${at} (${s.name}): header ${key} must be a string`);
      headers[key] = env === null ? value : value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name: string) => {
        const found = env[name];
        if (found === undefined) throw new SourcesError(`${at} (${s.name}): header ${key} needs the environment variable ${name}, which is not set`);
        return found;
      });
    }
    return {
      name: s.name,
      title: typeof s.title === 'string' ? s.title : null,
      description: typeof s.description === 'string' ? s.description : null,
      url: url.href,
      knowledge: s.knowledge,
      topics: Array.isArray(s.topics) ? s.topics.filter((t: unknown): t is string => typeof t === 'string') : [],
      tools: [],
      tenant,
      ...(Object.keys(headers).length ? { headers } : {})
    };
  });
}

/** No file means no private sources. A file that is there but wrong is an error, not an empty list. */
export async function loadSources(tenant: string, file = process.env.RAGMAP_SOURCES || defaultSourcesPath()): Promise<Source[]> {
  let text: string;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT' && !process.env.RAGMAP_SOURCES) return [];
    throw new SourcesError(`can't read ${file}: ${(err as Error).message}`);
  }
  return parseSources(text, tenant);
}
