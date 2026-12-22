// The signed-in account behind https://ragmap.xyz/ask, for the account page. Every call carries the
// browser's own Firebase sign-in as a bearer token (not an assistant's token: an assistant can ask
// questions as the account, it cannot read or change the account).
//   GET    /api/account          {hasKey, keyEnding, sources: [{name, url, knowledge, headers: [names]}], assistants: [{id, name, connectedAt}]}
//   PUT    /api/account          {anthropicKey} and/or {sources: "<the sources JSON text>"}
//   DELETE /api/account          delete the account; ?key removes only the Anthropic key; ?assistant=<id> disconnects one assistant
// The key and header values are never returned.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { hosted, signedInAs, SITE } from './_hosted.js';

function reply(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const h = hosted();
  if (!h) return reply(res, 404, { error: 'accounts are not available' });
  const query = new URL(req.url ?? '/', SITE).searchParams;
  const tenant = await signedInAs(/^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1]);
  if (!tenant) return reply(res, 401, { error: 'sign in first' });
  const status = async () => ({ ...(await h.accounts.status(tenant)), assistants: await h.assistants(tenant) });
  try {
    if (req.method === 'GET') return reply(res, 200, await status());
    if (req.method === 'DELETE') {
      if (query.has('assistant')) {
        if (!(await h.disconnect(tenant, query.get('assistant') ?? ''))) return reply(res, 404, { error: 'That assistant is not connected to this account.' });
        return reply(res, 200, await status());
      }
      if (query.has('key')) await h.accounts.removeKey(tenant);
      else {
        await h.accounts.remove(tenant);
        await h.forget(tenant);
      }
      h.cache.forget(tenant);
      return reply(res, 200, query.has('key') ? await status() : { deleted: true });
    }
    if (req.method !== 'PUT') {
      res.setHeader('Allow', 'GET, PUT, DELETE');
      return reply(res, 405, { error: 'Use GET, PUT or DELETE' });
    }
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as { anthropicKey?: unknown; sources?: unknown } | null;
    if (typeof body?.anthropicKey === 'string') await h.accounts.setKey(tenant, body.anthropicKey.trim());
    if (typeof body?.sources === 'string') {
      await h.accounts.setSources(tenant, body.sources);
      // Results fetched with the old sources or credentials are not reused.
      h.cache.forget(tenant);
    }
    return reply(res, 200, await status());
  } catch (err) {
    if ((err as { userFacing?: boolean }).userFacing) return reply(res, 400, { error: (err as Error).message });
    console.error('account', (err as Error).message);
    return reply(res, 500, { error: 'account storage unavailable' });
  }
}
