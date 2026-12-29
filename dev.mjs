import { createServer } from 'node:http';
import { openDB } from './dev-db.mjs';
import './build.mjs';
const {default:worker} = await import('./dist/server/index.js');
const db = openDB('local.sqlite');
const args=process.argv.slice(2);
const flag = name => args.includes(name)?args[args.indexOf(name)+1]:undefined;
const port = Number(flag('--port') || process.env.PORT || 5173);
createServer(async (req,res)=>{
  try {
    const body=['GET','HEAD'].includes(req.method)?undefined:req;
    const request=new Request('http://localhost:'+port+req.url,{method:req.method,headers:req.headers,body,duplex:'half'});
    const response=await worker.fetch(request,{DB:db});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch(err) {
    console.error(err.message);
    res.writeHead(500).end('Server error');
  }
}).listen(port,flag('--host') || flag('--hostname') || '0.0.0.0',()=>console.log('Rank Office Snacks running at http://localhost:'+port));
