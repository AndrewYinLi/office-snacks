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
// Preserve script order and each file's strict-mode directives. A failed
// follow-up network request can no longer prevent the shelf from rendering.
const scripts = [];
const hashes = [];
html = html.replace(/<script\s+defer\s+src=["']([\w.-]+\.js)["']\s*>\s*<\/script>/gi, (_, file) => {
  const bytes = readFileSync(file);
  // CSP hashes the parsed text, including whitespace, after newline conversion.
  const source = bytes.toString('utf8').replace(/\r\n?/g,'\n')
    .replace(/<(?=\/script\b|!--)/gi, '\\x3c');
  scripts.push('<script>' + source + '</script>');
  hashes.push("'sha256-" + createHash('sha256').update(source).digest('base64') + "'");

  // Preserve direct and versioned URLs for older clients.
  const asset = [types['.js'], bytes.toString('base64')];
  const rev = createHash('sha256').update(bytes).digest('hex').slice(0,16);
  assets['/'+file] = asset;
  assets['/'+file.slice(0,-3)+'.'+rev+'.js'] = asset;
  return '';
});
if (!scripts.length || /<script\b/i.test(html) || !html.includes('</body>')) {
  throw new Error('Expected deferred local scripts and a closing body tag in index.html.');
}
html = html.replace('</body>', () => scripts.join('\n')+'\n</body>');
for (const name of readdirSync('assets',{recursive:true})) {
  const file = 'assets/'+name.replaceAll('\\','/');
  const mime = types[extname(file)];
  if (!mime) continue;
  const bytes = readFileSync(file);
  const asset = [mime, bytes.toString('base64')];
  assets['/'+file] = asset;
}
assets['/index.html'] = [types['.html'], Buffer.from(html).toString('base64')];
const catalog = readFileSync('catalog.js','utf8');
const api = readFileSync('api.mjs','utf8').replace('export async function handleApi','async function handleApi');
const worker = readFileSync('worker.mjs','utf8');
rmSync('dist',{recursive:true,force:true});
mkdirSync('dist/server',{recursive:true});
const policy = 'const scriptHashes = '+JSON.stringify(hashes.join(' '))+';';
writeFileSync('dist/server/index.js', [catalog,api,'const files = '+JSON.stringify(assets)+';',policy,worker].join('\n'));
if(existsSync('.openai/hosting.json')) cpSync('.openai/hosting.json','dist/.openai/hosting.json');
cpSync('drizzle','dist/drizzle',{recursive:true});
console.log('Built Rank Office Snacks with '+Object.keys(assets).length+' local assets.');

