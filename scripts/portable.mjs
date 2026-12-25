// Build a file:// viewing copy of exactly the same application. The deploy
// build does not ship a resolver, inline data or a second rendering path.
import { build } from 'vite';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
let patches = 0;
await build({
  plugins: [
    {
      name: 'portable-paths',
      enforce: 'pre',
      transform(source, id) {
        if (id.endsWith('/site/assets/js/main.js')) {
          patches++;
          return source
            .replace(
              'await fetch(path)',
              'await fetch(globalThis.reelAsset(path))',
            )
            .replace(
              "fetch('assets/data/index-manifest.json')",
              "fetch(globalThis.reelAsset('assets/data/index-manifest.json'))",
            )
            .replace(
              'videoPath: buildMediaUrl(SITE_CONFIG.r2BaseUrl, video.r2Key),',
              'videoPath: globalThis.reelAsset("offline-clips/" + video.r2Key, true),',
            )
            .replace(
              'thumbnailPath: cacheBustedThumbnailPath(',
              'thumbnailPath: globalThis.reelAsset(video.thumbnail) || cacheBustedThumbnailPath(',
            );
        }
        if (id.endsWith('/app/main.jsx')) {
          patches++;
          return source.replace(
            "fetch('assets/machine.json')",
            "fetch(globalThis.reelAsset('assets/machine.json'))",
          );
        }
        if (id.endsWith('/app/Landing.jsx')) {
          patches++;
          return source.replace(
            '"assets/images/thumbnails/participants/" + id + ".jpg"',
            'globalThis.reelAsset("assets/images/thumbnails/participants/" + id + ".jpg")',
          ).replace(
            '"assets/images/workshop/" + filename',
            'globalThis.reelAsset("assets/images/workshop/" + filename)',
          );
        }
      },
    },
  ],
  build: {
    assetsInlineLimit: 300000,
    outDir: '../portable',
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
if (patches !== 3) throw Error('Asset imports changed');
const files = await readdir('portable/assets');
async function content(name) {
  return readFile(join('portable/assets', name), 'utf8');
}
let js = await content(files.find((n) => /^index-.*\.js$/.test(n)));
const css = await content(files.find((n) => /^index-.*\.css$/.test(n)));
const data = {};
for (const entry of await readdir('site/assets', { recursive: true })) {
  const file = entry.replaceAll('\\', '/');
  if (/^(?:images|data)\/.*\.(jpg|webp|json)$/.test(file))
    data['assets/' + file] = (await readFile('site/assets/' + file)).toString(
      'base64',
    );
}
data['assets/machine.json'] = Buffer.from('null').toString('base64');
const clips = JSON.parse(await readFile('site/assets/data/video-index.v2.json', 'utf8'));
const sample = clips.find(({ id }) => id === 'gai0001');
data['offline-clips/' + sample.r2Key] = (
  await readFile('site/assets/experiments/clips/gai0001.webm')
).toString('base64');

for (const name of files.filter(
  (n) => n.includes('worker-') && n.endsWith('.js'),
)) {
  const ref = 'new URL(`' + name + '`,import.meta.url)';
  if (!js.includes(ref)) throw Error('Worker path changed: ' + name);
  data[name] = Buffer.from(await content(name)).toString('base64');
  js = js.replaceAll(ref, 'new URL(globalThis.reelAsset("' + name + '"))');
}
const setup = `const embedded=${JSON.stringify(data)};
const urls=new Map();
globalThis.reelAsset=(path,optional=false)=>{
 if(urls.has(path)) return urls.get(path);
 if(!embedded[path]){if(optional)return undefined;throw Error('Missing local asset '+path)}
 const type=path.endsWith('.js')?'text/javascript':path.endsWith('.jpg')?'image/jpeg':path.endsWith('.webp')?'image/webp':path.endsWith('.webm')?'video/webm':'application/json';
 const bytes=Uint8Array.from(atob(embedded[path]),c=>c.charCodeAt(0));
 const url=URL.createObjectURL(new Blob([bytes],{type}));
 urls.set(path,url);delete embedded[path];return url
};`;
const html = (await readFile('portable/index.html', 'utf8'))
  .replace(
    /<link rel="stylesheet"[^>]* href="[^"]+">/,
    () => '<style>' + css + '</style>',
  )
  .replace(
    /<script type="module"[^>]* src="[^"]+"><\/script>/,
    () =>
      '<script type="module">' +
      (setup + js).replace(/<\/script/gi, '<\\/script') +
      '</script>',
  );
await writeFile('portable/Reel_Lenso.html', html);
