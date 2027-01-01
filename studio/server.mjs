import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { build } from 'esbuild';
import { assets, create, index, media, prepare, read, save, upload } from './store.mjs';
import { check } from './content.mjs';
import { preview, saved, stop } from './preview.mjs';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const port=Number(process.env.STUDIO_PORT||4331);
const host='127.0.0.1:'+port;
const origin='http://'+host;
const token=randomBytes(24).toString('hex');
const {outputFiles}=await build({
  entryPoints:['studio/app.jsx'],bundle:true,write:false,outdir:'out',target:'es2022',
  define:{'process.env.NODE_ENV':'"production"'},minify:true,legalComments:'inline'
});
const bundle=Object.fromEntries(outputFiles.map(f=>['/'+path.basename(f.path),f.contents]));
const html=fs.readFileSync('studio/index.html','utf8').replace('__SESSION__',token);
async function data(req,max) {
  const chunks=[]; let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    check(size<=max,'File exceeds the upload limit ('+Math.round(max/1048576)+' MB).');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const types={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime'};
const server=http.createServer(async (req,res)=>{
  const send=(status,type,body)=>{
    res.writeHead(status,{'Content-Type':type});
    res.end(body);
  };
  const json=(value,status=200)=>send(status,'application/json; charset=utf-8',JSON.stringify(value));
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src http://127.0.0.1:*; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  try {
    if(req.headers.host!==host || (req.headers.origin && req.headers.origin!==origin)) return json({error:'Local requests only.'},403);
    const {pathname,searchParams:q}=new URL(req.url,origin);
    if(req.method==='GET') {
      if(pathname==='/') return send(200,'text/html; charset=utf-8',html);
      if(Object.hasOwn(bundle,pathname)) return send(200,pathname.endsWith('.css')?'text/css':'text/javascript',bundle[pathname]);
      if(pathname==='/media' && q.get('k')===token){
        const name=q.get('name'),file=media(q.get('id'),name);
        if(!fs.existsSync(file))return json({error:'No such attachment.'},404);
        const mime=types[path.extname(name).toLowerCase()];
        if(!mime) res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(name));
        res.setHeader('Content-Type',mime||'application/octet-stream');
        res.setHeader('Content-Length',fs.statSync(file).size);
        fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
        return;
      }
      return json({error:'Not found'},404);
    }
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-studio']!==token) return json({error:'Reload this tab to reconnect.'},403);
    if(pathname==='/upload') return json(upload(q.get('id'),q.get('name'),await data(req,128*1048576)));
    const input=JSON.parse((await data(req,8*1048576)).toString('utf8'));
    switch(pathname) {
      case '/index': return json(index());
      case '/new': return json(create(input.kind));
      case '/read': return json(read(input.id,input.snapshot));
      case '/assets': return json(assets(input.id));
      case '/diff': {
        const {raw,original,outFile}=prepare(input.doc,input.publish);
        return json({raw,original,outFile});
      }
      case '/save': {
        const result=save(input.doc,input.publish);
        try{saved(result);}catch(e){console.warn('Refresh preview:',e.message);}
        return json(result);
      }
      case '/preview': return json({url:await preview(input.doc)});
      default:return json({error:'Unknown operation.'},404);
    }
  } catch(e) {json({error:e.message},400);}
});
server.on('error',err=>{console.error(err.code==='EADDRINUSE'?origin+' is in use. Set STUDIO_PORT to another port.':err.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log('\n  NiNi Studio   '+origin+'/\n  Local files only. Press Ctrl+C to quit.\n'));
for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{stop();process.exit(0);});
