import { spawnSync } from 'node:child_process';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);

function run(args, extra = {}) {
  const result = spawnSync(process.execPath, args, {
    stdio: 'inherit',
    env: { ...process.env, ...extra },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(['node_modules/vite/bin/vite.js', 'build', '--outDir', '../dist-sites/client'], {
  VITE_REEL_SITES_MEDIA: '1',
});
run(['scripts/package_site.mjs', 'dist-sites/client']);

const index = JSON.parse(await readFile('site/assets/data/video-index.v2.json', 'utf8'));
const keys = new Set(index.map(({ r2Key }) => r2Key));
const validKey = /^(?:ai|participants\/[a-z0-9-]+)\/[a-z0-9]+\.webm$/;
if (keys.size !== index.length || [...keys].some((key) => !validKey.test(key))) {
  throw new Error('Duplicate or invalid archive video keys');
}
await mkdir('dist-sites/server', { recursive: true });
await cp('infra/sites/clip-worker.mjs', 'dist-sites/server/index.js');
await cp('infra/sites/wrangler.json', 'dist-sites/server/wrangler.json');
await writeFile('dist-sites/server/clip-keys.js', 'export default ' + JSON.stringify([...keys], null, 2) + ';\n');
