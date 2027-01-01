import { dev } from 'astro';

const site=process.argv.includes('--site');
const port=site?Number(process.env.STUDIO_SITE_PORT || 4321):4332;
let server;
process.once('disconnect',async()=>{
  try { await server?.stop(); } finally { process.exit(); }
});

try {
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid STUDIO_SITE_PORT.');
  server=await dev({
    devToolbar:{enabled:false},
    server:{host:'127.0.0.1',port,open:false},
    logLevel:'error',
    vite:{
      server:{
        cors:false,
        ...(site ? {
          // Ignore activity from the independent unsaved-document preview.
          watch:{ignored:['**/.nini-studio/**']},
          fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.nini-studio/**']}
        } : {})
      }
    }
  });
  process.send({port:server.address.port});
} catch(error) {
  process.send({error:error.message},()=>process.exit(1));
}
