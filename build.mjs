// Compile the browser files and HTTP API into a single Worker ES module.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync } from 'node:fs';
import { extname } from 'node:path';
import { createHash } from 'node:crypto';

const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'application/javascript; charset=utf-8', '.webp':'image/webp',
  '.svg':'image/svg+xml', '.ttf':'font/ttf'
};
// Ship the styles in the document so icons and overlays have their final
// size, fill and visibility even on the first paint of a slow connection.
let html = readFileSync('index.html','utf8').replace(
  '<link rel="stylesheet" href="style.css">',
  () => '<style>' + readFileSync('style.css','utf8') + '</style>'
);
const assets = {};
for (const file of ['app.js','export.js','catalog.js',
  ...readdirSync('assets',{recursive:true}).map(name=>'assets/'+name.replaceAll('\\','/'))]) {
  const mime = types[extname(file)];
  if (!mime) continue;
  const bytes = readFileSync(file);
  const asset = [mime, bytes.toString('base64')];
  assets['/'+file] = asset;
  // Never reuse a previous script with markup from a newer release.
  if (file.endsWith('.js')) {
    const rev = createHash('sha256').update(bytes).digest('hex').slice(0,16);
    const versioned = file.slice(0,-3)+'.'+rev+'.js';
    assets['/'+versioned] = asset;
    html = html.replace('src="'+file+'"','src="'+versioned+'"');
  }
}
assets['/index.html'] = [types['.html'], Buffer.from(html).toString('base64')];
const catalog = readFileSync('catalog.js','utf8');
const api = readFileSync('api.mjs','utf8').replace('export async function handleApi','async function handleApi');
const worker = readFileSync('worker.mjs','utf8');
rmSync('dist',{recursive:true,force:true});
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js', [catalog,api,'const files = '+JSON.stringify(assets)+';',worker].join('\n'));
if(existsSync('.openai/hosting.json')) cpSync('.openai/hosting.json','dist/.openai/hosting.json');
cpSync('drizzle','dist/drizzle',{recursive:true});
console.log('Built Rank Office Snacks with '+Object.keys(assets).length+' local assets.');

