// Compile the browser files and HTTP API into a single Worker ES module.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync } from 'node:fs';
import { extname } from 'node:path';

const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'application/javascript; charset=utf-8', '.webp':'image/webp',
  '.svg':'image/svg+xml', '.ttf':'font/ttf'
};
const assets = {};
for (const file of ['index.html','app.js','export.js','style.css','catalog.js',
  ...readdirSync('assets',{recursive:true}).map(name=>'assets/'+name.replaceAll('\\','/'))]) {
  const mime = types[extname(file)];
  if (!mime) continue;
  assets['/'+file] = [mime,readFileSync(file).toString('base64')];
}
const catalog = readFileSync('catalog.js','utf8');
const api = readFileSync('api.mjs','utf8').replace('export async function handleApi','async function handleApi');
const worker = readFileSync('worker.mjs','utf8');
rmSync('dist',{recursive:true,force:true});
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js', [catalog,api,'const files = '+JSON.stringify(assets)+';',worker].join('\n'));
if(existsSync('.openai/hosting.json')) cpSync('.openai/hosting.json','dist/.openai/hosting.json');
cpSync('drizzle','dist/drizzle',{recursive:true});
console.log('Built Rank Office Snacks with '+Object.keys(assets).length+' local assets.');

