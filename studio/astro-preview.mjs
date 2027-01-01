import { dev } from 'astro';
try {
  const server = await dev({devToolbar:{enabled:false},server:{host:'127.0.0.1',port:4332,open:false},logLevel:'error',vite:{server:{cors:false}}});
  process.send({port:server.address.port});
  process.on('disconnect',()=>server.stop().finally(()=>process.exit()));
} catch(error) {
  process.send({error:error.message},()=>process.exit(1));
}
