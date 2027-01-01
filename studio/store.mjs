import fs from 'node:fs';
import { aboutId, packAbout } from './about.mjs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { compileSync } from '@mdx-js/mdx';
import gfm from 'remark-gfm';
import { check, directories, directory, ext, hash, identify, isImage, leaf, local, pack, slugify, unpack, uploadName } from './content.mjs';

const optional = file => fs.existsSync(file) ? fs.readFileSync(file,'utf8') : '';
const entries = dir => fs.existsSync(dir) ? fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()).map(e=>e.name) : [];
const mkdir = dir => fs.mkdirSync(dir,{ recursive:true });
const version = raw => raw ? hash(raw) : '';
const privateDir = (kind,id) => local+'/'+kind+'/'+hash(id);
const pending = id => privateDir('pending',id);
const history = id => privateDir('history',id);
export function guard(file) {
  const base = process.cwd() + path.sep;
  let resolved = path.resolve(file);
  check(resolved.startsWith(base), 'Outside workspace.');
  while (resolved !== process.cwd()) {
    if (fs.existsSync(resolved)) check(!fs.lstatSync(resolved).isSymbolicLink(), 'Linked paths are not supported.');
    resolved=path.dirname(resolved);
  }
  return file;
}
function write(file, value, expected) {
  guard(file);
  mkdir(path.dirname(file));
  const temp=file+'.'+randomUUID()+'.tmp';
  fs.writeFileSync(temp,value,{flag:'wx'});
  try {
    check(version(optional(file))===expected, 'File changed on disk. Copy your edits and reload before saving.');
    fs.renameSync(temp,file);
  } finally { if(fs.existsSync(temp)) fs.unlinkSync(temp); }
}

function documents() {
  const result=[];
  for (const [type,dir] of Object.entries(directories)) {
    guard(dir);
    for (const filename of entries(dir).filter(x=>x.endsWith(ext(type)))) {
      const name=filename.slice(0,-ext(type).length);
      const id=type+'/'+name;
      const {file}=identify(id);
      const {meta,body}=unpack(optional(file));
      result.push({id,meta,body,title:meta.title||body.trim().split('\n')[0].slice(0,75)||'Untitled',draft:type==='draft'||!!meta.draft});
    }
  }
  return result.sort((a,b)=>Date.parse(b.meta.publishDate)-Date.parse(a.meta.publishDate));
}
export function index() {
  return documents().map(({body,...item})=>({...item,excerpt:body.trim().slice(0,125)}));
}
export function create(kind) {
  const note=kind==='note';
  let n=Math.floor(Date.now()/1000);
  while(fs.existsSync(identify('note/'+n).file)) n++;
  const id=note?'note/'+n:'draft/'+randomUUID();
  return {id,version:'',body:'',meta:{title:'',publishDate:new Date().toISOString(),...(note?{draft:true}:{description:'',tags:[]})},history:[]};
}
export function read(id, snapshot) {
  const {file}=identify(id);
  const original=optional(guard(file));
  check(original,'Document no longer exists.');
  const archive=guard(history(id));
  const versions=entries(archive).sort().reverse();
  if(snapshot) check(versions.includes(snapshot),'Unknown backup.');
  const source=snapshot?optional(archive+'/'+snapshot):original;
  const {meta,body}=id===aboutId?{meta:{title:'About'},body:source}:unpack(source);
  return {id,version:version(original),meta,body,history:versions};
}
function validateLinks(id,meta) {
  const related=documents().filter(d=>d.id.startsWith('note/')&&d.id!==id);
  const name=identify(id).name;
  if (meta.replyTo) {
    const parent=related.find(d=>d.id==='note/'+meta.replyTo);
    check(parent && (meta.draft || !parent.draft), 'Choose an existing parent. Public replies need a published parent.');
  }
  if(meta.draft) check(!related.some(d=>!d.draft && String(d.meta.replyTo)===name), 'A published reply still links to this note.');
  const chain=new Set([name]);
  let next=meta.replyTo;
  while(next) {
    check(!chain.has(String(next)), 'Replies cannot form a cycle.');
    chain.add(String(next));
    next=related.find(d=>d.id==='note/'+next)?.meta.replyTo;
  }
}

export function prepare(doc, publish=false, preview=false) {
  const {id,body,meta}=doc;
  const {file,type}=identify(id);
  const original=optional(guard(file));
  check(version(original)===doc.version,'File changed on disk. Review your edits before reloading.');
  if(id===aboutId){
    check(original&&!publish,'Use Save to update the About page.');
    return {raw:packAbout(body,original,preview),original,outId:id,outFile:file,live:true};
  }
  check(typeof body==='string' && (typeof meta.title==='string'||(type==='note'&&meta.title==null)) && Number.isFinite(Date.parse(meta.publishDate)),'Check title and publication date.');
  if (type==='note') {
    check(typeof (meta.draft??false)==='boolean','Invalid draft setting.');
    validateLinks(id,meta);
  } else {
    check(meta.title.trim()||type==='draft'&&!publish,'Add a post title first.');
    check(Array.isArray(meta.tags) && meta.tags.every(t=>typeof t==='string'&&t.trim()),'Invalid tags.');
    if(publish)check(slugify(meta.title),'Choose a title with letters or numbers.');
    if(type==='post'||publish||preview) {
      try {compileSync(body,{remarkPlugins:[gfm]});}
      catch(e) { throw Error('MDX line '+(e.line||'?')+' · '+e.message); }
    }
  }
  const outId=type==='draft'&&(publish||preview)?'post/'+leaf(slugify(meta.title)||'Untitled'):id;
  const outFile=guard(identify(outId).file);
  if(outId!==id) check(!fs.existsSync(outFile), 'That post URL already exists. Choose a different title.');
  const raw=pack(original,meta,body,type);
  return {raw,original,outId,outFile,live:outId.startsWith('post/') || (type==='note'&&!meta.draft)};
}

export function stagedFiles(id, outId, body) {
  let used=ref=>body.includes(ref);
  if(id===aboutId){
    const {profile,images}=JSON.parse(body);
    const sources=new Set([profile.avatar,...images.map(i=>i.src)]);
    used=ref=>sources.has(ref);
  }
  return entries(guard(pending(id))).filter(name=>used(reference(id,name))).map(name=>({
    from: pending(id)+'/'+name, to:guard(directory(outId,name)+'/'+leaf(name))
  }));
}
export function save(doc, publish) {
  const {id,body}=doc;
  const {raw,original,outId,outFile,live}=prepare(doc,publish);
  const file=identify(id).file;
  if(original && raw===original && outId===id && !stagedFiles(id,id,body).length) return read(id);
  if(original) {
    const dir=guard(history(outId));
    mkdir(dir);
    fs.writeFileSync(dir+'/'+Date.now()+ext(identify(id).type),original,{flag:'wx'});
  }
  const created=[];
  try {
    for(const {from,to} of stagedFiles(id,outId,body)) {
      // Images referenced by Markdown notes must exist during Astro content sync.
      if(!live && !(id.startsWith('note/') && isImage(to))) continue;
      mkdir(path.dirname(to));
      if(fs.existsSync(to)) {
        check(hash(fs.readFileSync(from))===hash(fs.readFileSync(to)), 'Attachment already exists: '+path.basename(to));
      } else {
        fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);
        created.push(to);
      }
    }
    write(outFile,raw,id===outId?doc.version:'');
  } catch(e) {
    for(const to of created) fs.unlinkSync(to);
    throw e;
  }
  if(outId!==id && original) fs.unlinkSync(file);
  for(const {from,to} of stagedFiles(id,outId,body)) if(live||isImage(to)&&id.startsWith('note/')) fs.unlinkSync(from);
  return read(outId);
}
export const reference=(id,name)=>id===aboutId ? '/images/about/'+name : isImage(name) ? (id.startsWith('note/')?'./images/':'./')+name : '/files/'+name;
export function upload(id, original, data) {
  identify(id);
  check(data.length,'Empty upload.');
  const name=uploadName(original);
  if(id===aboutId)check(isImage(name),'Choose a PNG, JPEG, GIF, WebP or AVIF image.');
  const suffix=path.extname(name);
  const dir=guard(pending(id));
  mkdir(dir);
  let dest=name,i=1;
  while(fs.existsSync(dir+'/'+dest) || fs.existsSync(guard(directory(id,dest)+'/'+dest))) {
    dest=name.slice(0,-suffix.length)+'-'+(++i)+suffix;
  }
  fs.writeFileSync(dir+'/'+dest,data,{flag:'wx'});
  return {name:dest,ref:reference(id,dest),pending:true};
}
export function media(id,name) {
  identify(id);
  leaf(name);
  const file=guard(pending(id)+'/'+name);
  return fs.existsSync(file)?file:guard(directory(id,name)+'/'+name);
}
export function assets(id) {
  identify(id);
  const files=documents();
  const imageDir=guard(directory(id,'example.png'));
  const all=new Set([...entries(guard(pending(id))),...entries(imageDir).filter(isImage),...entries(guard('public/files'))]);
  return [...all].map(name=>{
    const ref=reference(id,name);
    const usedBy=files.filter(d=>(!isImage(name)||directory(d.id,name)===imageDir)&&d.body.includes(ref)).map(d=>d.title);
    return {name,ref,usedBy,pending:fs.existsSync(pending(id)+'/'+name)};
  });
}
