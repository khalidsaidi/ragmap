// POST /api/ask {question, scope?, servers?}: ask a question from the account page and get the answer to show.
// The same ragmap_ask an assistant calls through /ask, for a person in a browser. The caller is the
// signed-in account (the browser's own sign-in), the model key and sources are that account's, and the
// hourly limit is shared with the account's assistants.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { hostedAsk } from '../dist/hosted.js';
import { catalog } from '../dist/tools.js';
import { count, hosted, signedInAs, SITE } from './_hosted.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const reply = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  const h = hosted();
  if (!h) return reply(404, { error: 'asking here is not available' });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(405, { error: 'Use POST' });
  }
  const tenant = await signedInAs(/^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1]);
  if (!tenant) return reply(401, { error: 'Sign in first.' });
  const body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}) as { question?: unknown; scope?: unknown; servers?: unknown };
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (question.length < 3 || question.length > 2000) return reply(400, { error: 'Type a question, up to 2,000 characters.' });
  const scope = body.scope === 'own' || body.scope === 'public' ? body.scope : undefined;
  try {
    const ask = hostedAsk({ accounts: h.accounts, principal: { tenant }, cache: h.cache, rank: h.rank, count, accountUrl: `${SITE}/account` });
    const list = await catalog();
    const servers = Array.isArray(body.servers) ? body.servers.filter((x): x is string => typeof x === 'string' && x.length <= 200).slice(0, 8) : undefined;
    const answer = await ask({ question, scope, servers: servers?.length ? servers : undefined }, list);
    // For a person reading: what each cited server is, in words, next to its registry name.
    const about = new Map(list.servers.map((x) => [x.name, x.knowledge]));
    return reply(200, { ...answer, sources: answer.sources.map((x) => ({ ...x, knowledge: x.private ? null : about.get(x.server) ?? null })) });
  } catch (err) {
    if ((err as { userFacing?: boolean }).userFacing) return reply(400, { error: (err as Error).message });
    console.error('ask', (err as Error).message);
    return reply(500, { error: 'Something went wrong answering that. Try again.' });
  }
}
