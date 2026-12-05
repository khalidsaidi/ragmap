// Deploy step: version /webmcp.js and /ga.js by content hash in every page, so a change reaches visitors at once.
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const dir = new URL('../public/', import.meta.url);
const assets = ['webmcp.js', 'ga.js', 'app.js'];
const version = Object.fromEntries(
  assets.map((a) => [a, createHash('sha256').update(fs.readFileSync(new URL(a, dir))).digest('hex').slice(0, 10)])
);
for (const page of fs.readdirSync(dir).filter((f) => f.endsWith('.html'))) {
  const file = new URL(page, dir);
  let html = fs.readFileSync(file, 'utf8');
  for (const a of assets) html = html.replace(new RegExp(`/${a.replace('.', '\\.')}(\\?v=[a-z0-9]+)?"`, 'g'), `/${a}?v=${version[a]}"`);
  fs.writeFileSync(file, html);
}
console.log('stamped', version);
