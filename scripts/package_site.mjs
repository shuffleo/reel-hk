import { cpSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const output = process.argv[2] ?? 'dist';
for (const name of ['data', 'images', 'css', 'js', 'vendor'])
  cpSync('site/assets/' + name, join(output, 'assets', name), { recursive: true });
cpSync('site/index.html', join(output, 'legacy.html'));
const file = process.env.REEL_MACHINE_LABELS;
if (file) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const ids = new Set(
    JSON.parse(
      readFileSync('site/assets/data/video-index.v2.json', 'utf8'),
    ).map((x) => x.id),
  );
  if (
    data.run?.schema !== 1 ||
    !data.clips ||
    Object.keys(data.clips).some((id) => !ids.has(id))
  )
    throw Error('Invalid machine label release');
  writeFileSync(join(output, 'assets', 'machine.json'), JSON.stringify(data));
} else writeFileSync(join(output, 'assets', 'machine.json'), 'null');
const associationPath = process.env.REEL_ASSOCIATIONS;
const labelIds = new Set(JSON.parse(readFileSync('site/assets/data/label-index.v1.json', 'utf8')).map(row => row.id));
const association = associationPath ? JSON.parse(readFileSync(associationPath, 'utf8')) : null;
if (association && (
  association.version !== 1 || association.directed !== true ||
  typeof association.source !== 'string' || typeof association.release !== 'string' ||
  typeof association.language !== 'string' || !Array.isArray(association.edges) ||
  association.edges.some(edge => !labelIds.has(edge.sourceId) || !labelIds.has(edge.targetId) ||
    !Number.isFinite(edge.weight) || edge.weight <= 0 || edge.weight > 1)
)) throw Error('Association graph must contain directed edges for the active label index');
writeFileSync(join(output, 'assets', 'associations.json'), JSON.stringify(association));
writeFileSync(
  join(output, '_headers'),
  '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/assets/data/*\n  Cache-Control: no-cache\n',
);

// Direct-file browsers block this build's module imports and asset fetches.
// The single-file preview is built separately and does not get this notice.
const entry = join(output, 'index.html');
const help = `<style>
.reel-file-help{display:none;padding:clamp(24px,8vw,96px);max-width:54rem;font:16px/1.6 system-ui}
html.reel-file-preview .reel-file-help{display:block}
.reel-file-help code{font-size:0.93em}
</style>
<script>if(location.protocol==="file:")document.documentElement.classList.add("reel-file-preview")</script>
<main class="reel-file-help">
  <h1>Réel 油麻地</h1>
  <p>This build opens over HTTP. For a preview you can double-click, use <strong>Reel_Offline_Preview.html</strong> from the offline ZIP.</p>
  <p>To serve this folder locally, run <code>python3 -m http.server 8000</code> here, then visit <a href="http://localhost:8000/">http://localhost:8000/</a>.</p>
</main>`;
const page = readFileSync(entry, 'utf8');
if (!page.includes('</body>')) throw new Error('Missing HTML entry body');
writeFileSync(entry, page.replace('</body>', help + '\n</body>'));
