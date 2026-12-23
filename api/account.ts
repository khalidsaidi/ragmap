// The signed-in account behind https://ragmap.xyz/ask, for the account page. Every call carries the
// browser's own Firebase sign-in as a bearer token (not an assistant's token: an assistant can ask
// questions as the account, it cannot read or change the account).
//   GET    /api/account          {hasKey, keyEnding, sources: [{name, url, knowledge, headers: [names]}], assistants: [{id, name, connectedAt}]}
//   GET    /api/account?models   {groups: [{provider, name, models}]}: every model the saved keys can use
//   PUT    /api/account          {key} (provider and model are worked out; both can be given), {model}, and/or {addSource: {url, key?, name?, knowledge?, header?}} (name and knowledge are worked out when left empty)
//   DELETE /api/account          delete the account; ?key=<provider> removes that provider's key; ?assistant=<id> disconnects one assistant; ?source=<name> removes one source
// The key and header values are never returned.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Accounts, discoverSource } from '../dist/hosted.js';
import { modelFor } from '../dist/providers.js';
import { httpConnect } from '../dist/remote.js';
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
    if (req.method === 'GET') return reply(res, 200, query.has('models') ? { groups: await h.accounts.models(tenant) } : await status());
    if (req.method === 'DELETE') {
      if (query.has('assistant')) {
        if (!(await h.disconnect(tenant, query.get('assistant') ?? ''))) return reply(res, 404, { error: 'That assistant is not connected to this account.' });
        return reply(res, 200, await status());
      }
      if (query.has('source')) {
        if (!(await h.accounts.removeSource(tenant, query.get('source') ?? ''))) return reply(res, 404, { error: 'There is no source with that name.' });
        h.cache.forget(tenant);
        return reply(res, 200, await status());
      }
      if (query.has('key')) await h.accounts.removeKey(tenant, query.get('key') || undefined);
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
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as { key?: unknown; provider?: unknown; model?: unknown; anthropicKey?: unknown; sources?: unknown; addSource?: Record<string, unknown> } | null;
    const key = typeof body?.key === 'string' ? body.key : typeof body?.anthropicKey === 'string' ? body.anthropicKey : null;
    // Only the key is needed: the provider is read from it, it is checked, and a model is chosen.
    let models: string[] | undefined;
    if (key !== null) models = await h.accounts.saveKey(tenant, key.trim(), { provider: typeof body?.provider === 'string' ? body.provider : undefined, model: typeof body?.model === 'string' && body.model.trim() ? body.model.trim() : undefined });
    else if (typeof body?.model === 'string' && body.model.trim()) await h.accounts.setModel(tenant, body.model.trim(), typeof body?.provider === 'string' ? body.provider : undefined);
    if (body?.addSource && typeof body.addSource === 'object') {
      const add = body.addSource;
      const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
      // Only the address is needed: RAGMap connects and works out the name and what it knows.
      if (!text(add.name) || !text(add.knowledge)) {
        const saved = await h.accounts.model(tenant);
        const found = await discoverSource(
          { url: text(add.url), headers: text(add.key) ? Accounts.keyHeader(text(add.key), text(add.header) || undefined) : undefined },
          { connect: httpConnect(), model: saved ? modelFor(saved) : undefined }
        );
        add.name = text(add.name) || found.name;
        add.knowledge = text(add.knowledge) || found.knowledge;
      }
      await h.accounts.addSource(tenant, add);
      h.cache.forget(tenant);
    }
    if (typeof body?.sources === 'string') {
      await h.accounts.setSources(tenant, body.sources);
      // Results fetched with the old sources or credentials are not reused.
      h.cache.forget(tenant);
    }
    return reply(res, 200, { ...(await status()), ...(models ? { models: models.slice(0, 60) } : {}) });
  } catch (err) {
    if ((err as { userFacing?: boolean }).userFacing) return reply(res, 400, { error: (err as Error).message });
    console.error('account', (err as Error).message);
    return reply(res, 500, { error: 'account storage unavailable' });
  }
}
