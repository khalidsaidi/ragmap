// The site's build, after `npm run build`: put the data the pages read where they can fetch it, stamp
// the scripts with their versions, and fetch the embedding model the hosted function ships.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
for (const file of ['servers.json', 'keyed.json', 'providers.json']) fs.copyFileSync(new URL(`data/${file}`, root), new URL(`public/${file}`, root));
execFileSync(process.execPath, [new URL('scripts/stamp-assets.mjs', root).pathname], { stdio: 'inherit' });
try {
  execFileSync(process.execPath, [new URL('scripts/fetch-model.mjs', root).pathname], { stdio: 'inherit' });
} catch {
  console.log('embedding model not fetched: hosted matching falls back to words');
}
