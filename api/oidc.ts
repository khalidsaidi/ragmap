// The OAuth endpoints (/oauth/authorize, /oauth/token, /oauth/register, /oauth/revoke, /oauth/jwks) and
// the discovery documents, rewritten here by vercel.json with the public path in ?p=.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { overLimit, REGISTRATIONS_PER_HOUR } from '../dist/hosted.js';
import { count, hosted, SITE } from './_hosted.js';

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
  // Registration is open to any assistant; cap it per address so nobody can fill the database with clients.
  if (req.method === 'POST' && path === '/oauth/register') {
    const address = String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? 'unknown').split(',')[0].trim();
    if (await overLimit(count, `register:${address}`, REGISTRATIONS_PER_HOUR, 60 * 60 * 1000)) {
      res.statusCode = 429;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Retry-After', '3600');
      return res.end(JSON.stringify({ error: 'temporarily_unavailable', error_description: 'Too many registrations from this address. Try again later.' }));
    }
  }
  const query = url.searchParams.toString();
  req.url = query ? `${path}?${query}` : path;
  await h.provider.callback()(req, res);
}
