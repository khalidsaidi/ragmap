import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { buildProvider, interaction, verifyAskToken } from '../src/oidc.ts';

// The authorization server on a local port with the library's in-memory storage, and a consent
// endpoint where "who is signed in" is whatever the test says (in production: a checked Firebase sign-in).
async function authServer() {
  const jwk = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
  const gone = new Set<string>();
  let signedIn: string | null = 'alice';
  const o = { issuer: '', resource: '', accountExists: async (id: string) => !gone.has(id) };
  let provider!: ReturnType<typeof buildProvider>;
  const server = http.createServer(async (req, res) => {
    const m = /^\/connect\/([^/]+)\/(details|confirm)$/.exec(new URL(req.url!, o.issuer).pathname);
    if (!m) return provider.callback()(req, res);
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const out = await interaction(provider, o, req, res, { uid: m[1], action: m[2], decision: body.decision, signedInAs: async () => signedIn });
    res.statusCode = out.status;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(out.body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  o.issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  o.resource = `${o.issuer}/ask`;
  provider = buildProvider({ ...o, jwks: { keys: [{ ...jwk, alg: 'ES256', use: 'sig', kid: 'k1' }] }, cookieKeys: ['test-cookie-key'] });

  // A browser's cookie jar, by path.
  const jar: Array<{ name: string; value: string; path: string }> = [];
  async function browser(path: string, init: RequestInit = {}) {
    const url = new URL(path, o.issuer);
    const cookie = jar.filter((c) => url.pathname.startsWith(c.path)).map((c) => `${c.name}=${c.value}`).join('; ');
    const resp = await fetch(url, { ...init, redirect: 'manual', headers: { ...(init.headers as object), ...(cookie ? { cookie } : {}) } });
    for (const line of resp.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(';').map((s) => s.trim());
      const [name, value] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
      const cookiePath = attrs.find((a) => /^path=/i.test(a))?.slice(5) ?? '/';
      const at = jar.findIndex((c) => c.name === name && c.path === cookiePath);
      if (at >= 0) jar.splice(at, 1);
      if (value) jar.push({ name, value, path: cookiePath });
    }
    return resp;
  }
  return { o, provider, browser, gone, as: (who: string | null) => (signedIn = who), jar, close: () => new Promise((resolve) => server.close(resolve)) };
}

// What an MCP client does: register itself, send the person to authorize, and trade the code for a token.
async function connect(s: Awaited<ReturnType<typeof authServer>>, opts: { decision?: 'allow' | 'deny'; resource?: string } = {}) {
  const redirect = 'https://assistant.example/callback';
  const reg = await fetch(`${s.o.issuer}/oauth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Test Assistant', redirect_uris: [redirect], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }) });
  assert.equal(reg.status, 201, await reg.clone().text());
  const { client_id } = (await reg.json()) as { client_id: string };
  const verifier = randomBytes(32).toString('base64url');
  const q = new URLSearchParams({ client_id, response_type: 'code', redirect_uri: redirect, scope: 'ask', state: 's1', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', resource: opts.resource ?? s.o.resource });
  const start = await s.browser(`/oauth/authorize?${q}`);
  const consent = start.headers.get('location') ?? '';
  return { client_id, redirect, verifier, start, consent };
}

test('sign-in server: an assistant connects, the person allows it, and the token is that account and nothing else', async () => {
  const s = await authServer();
  try {
    const meta = (await (await fetch(`${s.o.issuer}/.well-known/openid-configuration`)).json()) as Record<string, any>;
    assert.equal(meta.issuer, s.o.issuer);
    assert.equal(meta.registration_endpoint, `${s.o.issuer}/oauth/register`);
    assert.deepEqual(meta.code_challenge_methods_supported, ['S256']);
    assert.deepEqual(meta.token_endpoint_auth_methods_supported, ['none']);
    assert.deepEqual(meta.response_types_supported, ['code']);

    const c = await connect(s);
    assert.match(c.consent, /\/connect\/[\w-]+$/, `authorize sends the browser to the consent page: ${c.start.status} ${c.consent}`);
    const uid = c.consent.split('/').pop()!;

    const details = await s.browser(`/connect/${uid}/details`);
    assert.deepEqual(await details.json(), { clientName: 'Test Assistant', clientUri: null, redirectHost: 'assistant.example', scope: 'ask' });
    // Another browser (no cookie) cannot see or finish this request.
    assert.equal((await fetch(`${s.o.issuer}/connect/${uid}/details`)).status, 410);
    assert.equal((await fetch(`${s.o.issuer}/connect/${uid}/confirm`, { method: 'POST', body: JSON.stringify({ decision: 'allow' }) })).status, 410);

    // Allowing without being signed in does nothing.
    s.as(null);
    assert.equal((await s.browser(`/connect/${uid}/confirm`, { method: 'POST', body: JSON.stringify({ decision: 'allow' }) })).status, 401);
    s.as('alice');
    const confirm = await s.browser(`/connect/${uid}/confirm`, { method: 'POST', body: JSON.stringify({ decision: 'allow' }) });
    const { redirectTo } = (await confirm.json()) as { redirectTo: string };
    const back = await s.browser(redirectTo.replace(s.o.issuer, ''));
    const landed = new URL(back.headers.get('location')!);
    assert.equal(landed.origin + landed.pathname, c.redirect);
    assert.equal(landed.searchParams.get('state'), 's1');
    const code = landed.searchParams.get('code')!;
    assert.ok(code);

    const form = (extra: Record<string, string>, client = c.client_id) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: client, ...extra }) });
    // The code is useless without the PKCE verifier.
    const stolen = await fetch(`${s.o.issuer}/oauth/token`, form({ grant_type: 'authorization_code', code, redirect_uri: c.redirect, code_verifier: 'x'.repeat(43) }));
    assert.equal(stolen.status, 400);
    const c2 = await connect(s);
    const uid2 = c2.consent.split('/').pop()!;
    const { redirectTo: r2 } = (await (await s.browser(`/connect/${uid2}/confirm`, { method: 'POST', body: JSON.stringify({ decision: 'allow' }) })).json()) as { redirectTo: string };
    const back2 = await s.browser(r2.replace(s.o.issuer, ''));
    const code2 = new URL(back2.headers.get('location')!).searchParams.get('code')!;
    const tokenResp = await fetch(`${s.o.issuer}/oauth/token`, form({ grant_type: 'authorization_code', code: code2, redirect_uri: c2.redirect, code_verifier: c2.verifier, resource: s.o.resource }, c2.client_id));
    const token = (await tokenResp.json()) as Record<string, any>;
    assert.equal(tokenResp.status, 200, JSON.stringify(token));
    assert.equal(token.token_type, 'Bearer');
    assert.equal(token.scope, 'ask');
    assert.ok(token.expires_in <= 3600);
    assert.ok(!token.access_token.includes('.'), 'the access token is opaque');

    const who = await verifyAskToken(s.provider, s.o, `Bearer ${token.access_token}`);
    assert.equal(who?.tenant, 'alice');
    for (const bad of [undefined, 'Bearer nope', `Basic ${token.access_token}`, `Bearer ${token.access_token}x`]) assert.equal(await verifyAskToken(s.provider, s.o, bad), null);
    assert.equal(await verifyAskToken(s.provider, { ...s.o, resource: 'https://other.example/ask' }, `Bearer ${token.access_token}`), null, 'a token for this endpoint is not a token for another');
    // The same code can't be used twice.
    assert.equal((await fetch(`${s.o.issuer}/oauth/token`, form({ grant_type: 'authorization_code', code: code2, redirect_uri: c2.redirect, code_verifier: c2.verifier }, c2.client_id))).status, 400);

    // The account is deleted: its token stops working at once.
    s.gone.add('alice');
    assert.equal(await verifyAskToken(s.provider, s.o, `Bearer ${token.access_token}`), null);
    s.gone.delete('alice');
    // The person disconnects the assistant: revoked.
    assert.equal((await fetch(`${s.o.issuer}/oauth/revoke`, form({ token: token.access_token }, c2.client_id))).status, 200);
    assert.equal(await verifyAskToken(s.provider, s.o, `Bearer ${token.access_token}`), null);
  } finally {
    await s.close();
  }
});

test('sign-in server: saying no, or asking for another resource, yields no token', async () => {
  const s = await authServer();
  try {
    const c = await connect(s);
    const uid = c.consent.split('/').pop()!;
    const { redirectTo } = (await (await s.browser(`/connect/${uid}/confirm`, { method: 'POST', body: JSON.stringify({ decision: 'deny' }) })).json()) as { redirectTo: string };
    const landed = new URL((await s.browser(redirectTo.replace(s.o.issuer, ''))).headers.get('location')!);
    assert.equal(landed.searchParams.get('error'), 'access_denied');
    assert.equal(landed.searchParams.get('code'), null);

    const other = await connect(s, { resource: 'https://other.example/api' });
    const loc = other.start.headers.get('location') ?? '';
    assert.ok(!/\/connect\//.test(loc) && /invalid_target/.test(loc), `refused before any consent page: ${loc}`);
  } finally {
    await s.close();
  }
});
