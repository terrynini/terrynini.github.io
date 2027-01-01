// Render a private copy with the actual Astro routes and integrations. Never
// install a preview route in src/pages or put a draft in the live post tree.
import fs from 'node:fs';
import path from 'node:path';
import { fork } from 'node:child_process';
import { guard, prepare, stagedFiles } from './store.mjs';
import { identify, local } from './content.mjs';

let child, ready, workspace, previous;
function mirror(file) {
  const target=path.join(workspace,file);
  if(!fs.existsSync(file)) return;
  const stat=fs.lstatSync(file);
  if(stat.isSymbolicLink()) return;
  if(stat.isDirectory()) {
    fs.mkdirSync(target,{recursive:true});
    for(const name of fs.readdirSync(file)) mirror(file+'/'+name);
  } else {
    fs.mkdirSync(path.dirname(target),{recursive:true});
    if(file.startsWith('src/assets/')||file.startsWith('public/files/')) {
      if(!fs.existsSync(target)) {
        try {fs.linkSync(file,target);}
        catch {fs.copyFileSync(file,target);}
      }
    } else {
      let source=fs.readFileSync(file);
      if(file==='src/layouts/Layout.astro') source=source.toString().replace(/<script async src="https:\/\/www\.googletagmanager[\s\S]*?<\/script>\s*<script>[\s\S]*?<\/script>/,'');
      if(file==='src/components/Giscus.astro') source='<p>Comments are disabled in local preview.</p>';
      fs.writeFileSync(target,source);
    }
  }
}
function initialize(){
  fs.mkdirSync(guard(local),{recursive:true});
  workspace=fs.mkdtempSync(path.resolve(local,'preview-'));
  for(const item of ['package.json','astro.config.mjs','scripts','tsconfig.json','src','public']) mirror(item);
}
function start() {
  return new Promise((resolve,reject)=>{
    child=fork(path.resolve('studio/astro-preview.mjs'),[],{cwd:workspace,env:{...process.env,ASTRO_TELEMETRY_DISABLED:'1'}});
    child.once('message',msg=>msg.error?reject(Error(msg.error)):resolve(msg.port));
    child.on('error',reject);
    child.once('exit',()=>{ready=null; child=null;reject(Error('Preview stopped. Try again.'));});
  });
}
export async function preview(doc) {
  const {outFile,outId,raw}=prepare(doc,false,true);
  if(!workspace) initialize();
  if(previous && previous!==outFile) {
    if(fs.existsSync(previous)) mirror(previous);
    else fs.rmSync(path.join(workspace,previous),{force:true});
  }
  previous=outFile;
  const {type,name}=identify(outId);
  const target=path.join(workspace,outFile);
  const isNew=!fs.existsSync(target);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  for(const {from,to} of stagedFiles(doc.id,outId,doc.body)) {
    const dest=path.join(workspace,to);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    // Never write through a hard link to a real asset.
    fs.rmSync(dest,{force:true});
    fs.copyFileSync(from,dest);
  }
  fs.writeFileSync(target,raw);
  if(!ready) ready=start();
  const port=await ready;
  const route=type==='page'?'about/':(type==='note'?'notes/':'posts/')+encodeURIComponent(name)+'/';
  const url='http://127.0.0.1:'+port+'/'+route;
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  // The Astro watcher can still be registering a new route on slower disks.
  if(isNew) {
    for(let attempt=0;attempt<25;attempt++){
      if(previous!==outFile) throw Error('Preview changed.');
      const response=await fetch(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(45000)});
      if(response.status!==404)return url;
      await delay(250);
    }
    throw Error('Preview route is still loading. Close Preview and try again.');
  }
  await delay(type==='note'?450:140);
  return url;
}
export function saved(doc) {
  if(!workspace) return;
  const {file,type,name}=identify(doc.id);
  if(type!=='draft') {
    mirror(file);
    if(type==='page'){mirror('public/images/about');return;}
    mirror(type==='note'?'src/notes/images':'src/assets/'+name);
    mirror('public/files');
  }
}
export function stop() {
  child?.kill();
  if(workspace && path.dirname(workspace)===path.resolve(local) && path.basename(workspace).startsWith('preview-')) {
    fs.rmSync(workspace,{force:true,recursive:true,maxRetries:2});
  }
}
