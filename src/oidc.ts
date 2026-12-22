// RAGMap as its own OAuth 2.1 authorization server for MCP clients, the same way LoopRush does it:
// oidc-provider (OpenID Certified) with storage, sign-in and the consent page supplied from outside.
// An assistant asks to connect to https://ragmap.xyz/ask, the person signs in and allows it on
// /connect/{uid}, and the assistant gets a token that can call ragmap_ask as that account: nothing else.
//
// - Public clients only: PKCE S256 required, no client secrets, open Dynamic Client Registration.
// - One resource (the /ask endpoint), one scope ("ask"). Tokens are opaque, bound to that audience,
//   an hour long; refresh tokens rotate.
// - The account and the grant behind a token must still exist each time it is used.
import type { IncomingMessage, ServerResponse } from 'node:http';
import Provider, { errors, type Configuration, type KoaContextWithOIDC } from 'oidc-provider';

export const ASK_SCOPE = 'ask';

export type OidcOptions = {
  issuer: string;
  /** The MCP endpoint tokens are for, e.g. https://ragmap.xyz/ask */
  resource: string;
  jwks: Configuration['jwks'];
  cookieKeys: string[];
  /** Omit for the library's in-memory storage (tests only). */
  adapter?: Configuration['adapter'];
  accountExists: (accountId: string) => Promise<boolean>;
};

export function buildProvider(o: OidcOptions): Provider {
  const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const configuration: Configuration = {
    ...(o.adapter ? { adapter: o.adapter } : {}),
    jwks: o.jwks,
    cookies: { keys: o.cookieKeys },
    clients: [],
    clientDefaults: { grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', id_token_signed_response_alg: 'ES256' },
    responseTypes: ['code'],
    clientAuthMethods: ['none'],
    clientBasedCORS: () => true,
    pkce: { required: () => true },
    scopes: [ASK_SCOPE, 'offline_access'],
    claims: { openid: ['sub'] },
    features: {
      devInteractions: { enabled: false },
      registration: { enabled: true, initialAccessToken: false, issueRegistrationAccessToken: false },
      revocation: { enabled: true },
      userinfo: { enabled: false },
      resourceIndicators: {
        enabled: true,
        defaultResource: () => o.resource,
        useGrantedResource: () => true,
        getResourceServerInfo: (_ctx: KoaContextWithOIDC, resource: string) => {
          if (resource !== o.resource) throw new errors.InvalidTarget();
          return { scope: ASK_SCOPE, audience: o.resource, accessTokenTTL: 60 * 60, accessTokenFormat: 'opaque' };
        }
      }
    },
    issueRefreshToken: async (_ctx, client) => client.grantTypeAllowed('refresh_token'),
    rotateRefreshToken: true,
    ttl: { AccessToken: 60 * 60, AuthorizationCode: 60, Interaction: 60 * 60, Session: 14 * 24 * 60 * 60, Grant: 365 * 24 * 60 * 60, RefreshToken: 30 * 24 * 60 * 60 },
    interactions: { url: (_ctx, interaction) => `/connect/${interaction.uid}` },
    routes: { authorization: '/oauth/authorize', token: '/oauth/token', registration: '/oauth/register', revocation: '/oauth/revoke', jwks: '/oauth/jwks', end_session: '/oauth/logout', introspection: '/oauth/introspect' },
    findAccount: async (_ctx, sub) => ((await o.accountExists(sub)) ? { accountId: sub, claims: async () => ({ sub }) } : undefined),
    renderError: async (ctx, out) => {
      ctx.type = 'html';
      ctx.body = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>RAGMap: couldn't connect</title><body style="font:16px system-ui;padding:32px"><h1 style="font-size:22px">Couldn't connect</h1><p>${esc(out.error_description || out.error)}</p><p><a href="/">Back to RAGMap</a></p></body>`;
    }
  };
  const provider = new Provider(o.issuer, configuration);
  // The host terminates TLS; trust its forwarded protocol and host.
  provider.proxy = true;
  provider.on('server_error', (_ctx, err) => console.error('[oauth] server_error', err));
  if (process.env.OIDC_DEBUG) provider.on('grant.error', (_ctx, err) => console.error('[oauth] grant.error', err));
  return provider;
}

/** The account a bearer token stands for, or null: unknown, expired, for another resource, revoked, or the account is gone. */
export async function verifyAskToken(provider: Provider, o: Pick<OidcOptions, 'resource' | 'accountExists'>, authorization: string | undefined): Promise<{ tenant: string; grantId: string } | null> {
  const token = /^Bearer\s+(\S+)$/i.exec(authorization ?? '')?.[1];
  if (!token) return null;
  const at = await provider.AccessToken.find(token).catch(() => undefined);
  if (!at || at.isExpired) return null;
  const aud = Array.isArray(at.aud) ? at.aud : [at.aud];
  if (!aud.includes(o.resource) || !at.scopes.has(ASK_SCOPE) || !at.accountId || !at.grantId) return null;
  const grant = await provider.Grant.find(at.grantId).catch(() => undefined);
  if (!grant || grant.accountId !== at.accountId || grant.clientId !== at.clientId) return null;
  if (!(await o.accountExists(at.accountId))) return null;
  return { tenant: at.accountId, grantId: at.grantId };
}

type Reply = { status: number; body: unknown };

/**
 * The consent page's two calls. Only the browser that started the authorization has its cookie, and
 * the person proves who they are with `signedInAs` (their own sign-in, checked by the caller of this
 * function), never with anything the assistant sent.
 */
export async function interaction(
  provider: Provider,
  o: Pick<OidcOptions, 'resource'>,
  req: IncomingMessage,
  res: ServerResponse,
  input: { uid: string; action: string; decision?: string; signedInAs: () => Promise<string | null> }
): Promise<Reply> {
  let details;
  try {
    details = await provider.interactionDetails(req, res);
  } catch {
    return { status: 410, body: { error: 'expired', message: 'This connection request has expired. Start again from your assistant.' } };
  }
  if (details.uid !== input.uid) return { status: 400, body: { error: 'mismatch' } };
  const clientId = String(details.params.client_id ?? '');
  const client = await provider.Client.find(clientId);
  if (!client) return { status: 400, body: { error: 'unknown_client' } };

  if (input.action === 'details' && req.method === 'GET') {
    const redirect = String(details.params.redirect_uri ?? client.redirectUris?.[0] ?? '');
    let redirectHost = redirect.slice(0, 80);
    try {
      redirectHost = new URL(redirect).host;
    } catch {
      // shown as written
    }
    // The app's name is its own claim; where the approval is sent is what matters.
    return { status: 200, body: { clientName: client.clientName ?? null, clientUri: client.clientUri ?? null, redirectHost, scope: ASK_SCOPE } };
  }
  if (input.action === 'confirm' && req.method === 'POST') {
    if (input.decision !== 'allow') {
      const redirectTo = await provider.interactionResult(req, res, { error: 'access_denied', error_description: 'Access was not allowed.' }, { mergeWithLastSubmission: false });
      return { status: 200, body: { redirectTo } };
    }
    const accountId = await input.signedInAs();
    if (!accountId) return { status: 401, body: { error: 'sign_in_required' } };
    const existing = details.grantId ? await provider.Grant.find(details.grantId) : undefined;
    const grant = existing && existing.accountId === accountId ? existing : new provider.Grant({ accountId, clientId });
    const requested = String(details.params.scope ?? '').split(/\s+/).filter(Boolean);
    const allowed = new Set([ASK_SCOPE, 'offline_access', 'openid']);
    const oidcScopes = requested.filter((s) => allowed.has(s));
    if (oidcScopes.length) grant.addOIDCScope(oidcScopes.join(' '));
    if (requested.includes('openid')) grant.addOIDCClaims(['sub']);
    grant.addResourceScope(o.resource, ASK_SCOPE);
    const grantId = await grant.save();
    const redirectTo = await provider.interactionResult(req, res, { login: { accountId }, consent: { grantId } }, { mergeWithLastSubmission: false });
    return { status: 200, body: { redirectTo } };
  }
  return { status: 405, body: { error: 'method_not_allowed' } };
}
