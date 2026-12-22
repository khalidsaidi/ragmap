// The consent page's calls, rewritten here by vercel.json:
//   GET  /connect/{uid}/details   who is asking and what for
//   POST /connect/{uid}/confirm   {decision: "allow" | "deny", idToken}
//   GET  /api/connect?config      the Firebase web config the sign-in pages load (public)
import type { IncomingMessage, ServerResponse } from 'node:http';
import { interaction } from '../dist/oidc.js';
import { hosted, RESOURCE, signedInAs, SITE } from './_hosted.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const reply = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  const h = hosted();
  if (!h) return reply(404, { error: 'sign-in is not available' });
  const query = new URL(req.url ?? '/', SITE).searchParams;
  if (query.has('config')) return reply(200, { firebase: h.webConfig });
  const uid = query.get('uid') ?? '';
  const action = query.get('action') ?? '';
  const body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}) as { decision?: string; idToken?: string };
  // The interaction cookie is scoped to /connect/{uid}: present that path to the provider.
  req.url = `/connect/${uid}/${action}`;
  try {
    const out = await interaction(h.provider, { resource: RESOURCE }, req, res, { uid, action, decision: body.decision, signedInAs: () => signedInAs(body.idToken) });
    return reply(out.status, out.body);
  } catch (err) {
    console.error('connect', (err as Error).message);
    return reply(500, { error: 'server_error' });
  }
}
