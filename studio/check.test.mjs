import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { create, read, save, prepare, index, upload, assets, media } from './store.mjs';
import { parseBody, baseline, markdown } from './markdown.mjs';
import { pack, unpack } from './content.mjs';

test('saved posts survive a no-op and a paragraph appended in visual mode',()=>{
  const posts=index().filter(d=>d.id.startsWith('post/'));
  assert.ok(posts.length);
  for(const item of posts){
    const d=read(item.id);
    const {original,raw}=prepare(d);
    assert.equal(raw,original,item.id);
    const state=parseBody(d.body,true);
    baseline(state,state.doc);
    assert.equal(markdown(state,state.doc),state.source,item.id);
    const doc={type:'doc',content:[...state.doc.content,{type:'paragraph',content:[{type:'text',text:'Extra paragraph'}]}]};
    assert.ok(markdown(state,doc).startsWith(state.source.trimEnd()),item.id);
  }
});

test('frontmatter retains unknown fields, multiline tags and CRLF',()=>{
  const source='---\r\ntitle: "Title"\r\ntags:\r\n  - Old\r\nother: keep\r\nlayout: "custom"\r\n---\r\n\r\nText\r\n';
  const {meta,body}=unpack(source);
  assert.equal(pack(source,{...meta,tags:['Topic']},body,'post'),source.replace('tags:\r\n  - Old','tags: ["Topic"]'));
});

test('new documents, backups and staged files in a disposable project',()=>{
  const prior=process.cwd(), dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-tests-'));
  try{
    process.chdir(dir);
    const draft=create('post');
    draft.meta.title='Hello studio';
    draft.meta.tags=['CTF'];
    const img=upload(draft.id,'my image.png',Buffer.from('sample'));
    const zip=upload(draft.id,'download.zip',Buffer.from('test'));
    assert.equal(img.ref,'./my-image.png');
    assert.equal(upload(draft.id,'my image.png',Buffer.from('second')).name,'my-image-2.png');
    draft.body='<Image src="./my-image.png" alt="" />\n\n[Download]('+zip.ref+')\n';
    const saved=save(draft,false);
    assert.equal(fs.existsSync('src/pages/posts'),false);
    assert.equal(fs.existsSync('public/files/download.zip'),false);
    const post=save(saved,true);
    assert.equal(post.id,'post/Hello-studio');
    assert.ok(fs.existsSync('src/assets/Hello-studio/my-image.png'));
    assert.ok(fs.existsSync('public/files/download.zip'));
    assert.equal(assets(post.id).find(f=>f.name===img.name).usedBy.length,1);
    const edited=save({...post,meta:{...post.meta,title:'Renamed'}},false);
    assert.equal(edited.id,post.id);
    assert.equal(read(edited.id,edited.history[0]).meta.title,'Hello studio');
    assert.throws(()=>save(post,false),/changed on disk/);
    assert.throws(()=>upload(post.id,'../file.png',Buffer.from('x')));
    assert.throws(()=>media(post.id,'..'));
    assert.throws(()=>upload(post.id,'code.mjs',Buffer.from('x')));
    const a=create('note');
    a.body='A note';
    const parent=save(a,false);
    assert.equal(parent.meta.draft,true);
    const b=create('note');
    assert.notEqual(a.id,b.id);
    b.meta.replyTo=a.id.slice(5);
    b.meta.draft=false;
    assert.throws(()=>save(b,false),/published parent/);
    const published=save({...parent,meta:{...parent.meta,draft:false}},false);
    const reply=save(b,false);
    assert.equal(reply.meta.replyTo,published.id.slice(5));
    assert.throws(()=>save({...published,meta:{...published.meta,draft:true}},false),/published reply/);
    assert.throws(()=>save({...published,meta:{...published.meta,replyTo:reply.id.slice(5)}},false),/cycle/);
  }finally{
    process.chdir(prior);
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
