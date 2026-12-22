// The OAuth endpoints (/oauth/authorize, /oauth/token, /oauth/register, /oauth/revoke, /oauth/jwks) and
// the discovery documents, rewritten here by vercel.json with the public path in ?p=.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { hosted, SITE } from './_hosted.js';

// oidc-provider reads request bodies itself.
export const config = { api: { bodyParser: false } };

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const h = hosted();
  if (!h) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'sign-in is not available' }));
  }
  // The provider routes on the public path.
  const url = new URL(req.url ?? '/', SITE);
  let path = url.searchParams.get('p') ?? url.pathname;
  url.searchParams.delete('p');
  if (path === '/.well-known/oauth-authorization-server') path = '/.well-known/openid-configuration';
  const query = url.searchParams.toString();
  req.url = query ? `${path}?${query}` : path;
  await h.provider.callback()(req, res);
}
