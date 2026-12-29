// build.mjs prepends the snack catalog, API handler, static files and script hashes.
const validIds = snacks.map(s=>s.id);
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if(path.startsWith('/api/'))return handleApi(request,env.DB,validIds);
    const file = files[path==='/'?'/index.html':path];
    if(!file)return new Response('Not found',{status:404});
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    const [mime,encoded]=file;
    const bytes = request.method==='HEAD' ? null : Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return new Response(bytes,{headers:{
      'Content-Type':mime,
      'Cache-Control':path.startsWith('/assets/')?'public, max-age=86400':'no-cache',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
      'Content-Security-Policy':`default-src 'self'; script-src ${scriptHashes}; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'`
    }});
  }
};

