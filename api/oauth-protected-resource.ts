// GET /.well-known/oauth-protected-resource: tells an MCP client where to sign in for https://ragmap.xyz/ask.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resourceMetadata } from '../dist/hosted.js';
import { hosted, ISSUER, RESOURCE } from './_hosted.js';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (!hosted()) {
    res.statusCode = 404;
    return res.end(JSON.stringify({ error: 'sign-in is not available' }));
  }
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.end(JSON.stringify(resourceMetadata({ resource: RESOURCE, issuer: ISSUER })));
}
