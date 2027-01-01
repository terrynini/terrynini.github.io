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

test('side notes round-trip with formatting, escaped text and a single component import',()=>{
  const state=parseBody('An **important** detail.\n\nAnother paragraph.\n',true);
  baseline(state,state.doc);
  const text='引號 "test" & <tag> {x} | second\nline';
  const marks=i=>({type:'sideNote',attrs:{id:'note-'+i,note:text}});
  const [paragraph,next]=state.doc.content;
  paragraph.content[1].marks=[marks(1),...paragraph.content[1].marks];
  next.content[0].marks=[marks(2)];
  const body=markdown(state,state.doc);
  assert.equal(body.match(/import PersistentHudNote /g).length,1);
  assert.equal(body.match(/<PersistentHudNote /g).length,2);
  assert.match(body,/\*\*important\*\*<\/PersistentHudNote>/);
  assert.match(body,/&quot;test&quot; &amp; &lt;tag&gt;/);
  const doc=create('post');
  doc.meta.title='Annotation check';
  doc.body=body;
  assert.doesNotThrow(()=>prepare(doc,false,true));
  const reopened=parseBody(body,true);
  baseline(reopened,reopened.doc);
  const note=reopened.doc.content[0].content[1].marks[0];
  assert.equal(note.attrs.note,text);
  assert.equal(note.attrs.id,'note-1');
  assert.equal(markdown(reopened,reopened.doc),body);
  for(const p of reopened.doc.content)
    for(const n of p.content)n.marks=n.marks.filter(m=>m.type!=='sideNote');
  assert.equal(markdown(reopened,reopened.doc),state.source);
});

test('editing an existing side note only changes its annotation',()=>{
  const source="import PersistentHudNote from '../../components/PersistentHudNote.astro';\n\n\n"+
    '<PersistentHudNote id="note-original" note="original">一段文字 **with emphasis**</PersistentHudNote> \n\n'+
    'Last paragraph.';
  const state=parseBody(source,true);
  baseline(state,state.doc);
  const p=state.doc.content[0];
  assert.equal(p.type,'paragraph');
  for(const ch of p.content)ch.marks[0].attrs.note='updated';
  assert.equal(markdown(state,state.doc),source.replace('note="original"','note="updated"'));
  assert.equal(parseBody(source,false).doc.content[1].type,'sourceBlock');
  assert.equal(parseBody('<PersistentHudNote note={custom}>test</PersistentHudNote>',true).doc.content[0].type,'sourceBlock');
  const code='~~~mdx\n'+source+'~~~\n';
  assert.equal(parseBody(code,true).doc.content[0].type,'codeBlock');
});

test('About keeps the original data and limits edits to the fixed page',()=>{
  const doc=read('page/about');
  const {outFile,original,raw}=prepare(doc);
  assert.equal(outFile,'src/config/about.json');
  assert.equal(raw,original);
  assert.throws(()=>read('page/other'));
  assert.throws(()=>prepare(doc,true));
  const data=JSON.parse(doc.body);
  data.profile.avatar='javascript:bad';
  assert.throws(()=>prepare({...doc,body:JSON.stringify(data)}),/Avatar URL/);
  data.profile.avatar='';
  data.images=[{src:'',alt:'',width:600,height:464}];
  const incomplete={...doc,body:JSON.stringify(data)};
  assert.throws(()=>prepare(incomplete),/Image URL is required/);
  assert.deepEqual(JSON.parse(prepare(incomplete,false,true).raw).images,[]);
});

test('About profile links are optional and use the selected platform',()=>{
  const doc=read('page/about');
  const data=JSON.parse(doc.body);
  const render=()=>prepare({...doc,body:JSON.stringify(data)}).raw;
  delete data.profile.hackerone;
  delete data.profile.bugcrowd;
  assert.doesNotThrow(render);
  data.profile.hackerone='https://hackerone.com/example';
  data.profile.bugcrowd='https://bugcrowd.com/h/example';
  assert.deepEqual(JSON.parse(render()).profile,data.profile);
  data.profile.bugcrowd='https://bugcrowd.com.example.org/h/example';
  assert.throws(render,/Bugcrowd URL/);
  data.profile.bugcrowd='';
  data.profile.hackerone='javascript:bad';
  assert.throws(render,/HackerOne URL/);
});

test('About supports history, conflicting changes and staged images',()=>{
  const prior=process.cwd(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-about-'));
  const id='page/about',file='src/config/about.json';
  const source=fs.readFileSync(file,'utf8').replace(/\r?\n/g,'\r\n');
  try{
    process.chdir(dir);
    fs.mkdirSync('src/config',{recursive:true});
    fs.writeFileSync(file,source);
    const doc=read(id);
    const data=JSON.parse(doc.body);
    assert.throws(()=>upload(id,'file.pdf',Buffer.from('file')),/image/);
    const {ref}=upload(id,'my avatar.png',Buffer.from('example'));
    const other=upload(id,'unused.png',Buffer.from('unused'));
    data.profile.avatar=ref;
    data.profile.bio='測試 <文字> & "quotes"';
    const edited={...doc,body:JSON.stringify(data)};
    assert.equal(JSON.parse(prepare(edited,false,true).raw).profile.avatar,ref);
    assert.equal(fs.existsSync('public'+ref),false);
    const saved=save(edited);
    assert.equal(fs.existsSync('public'+ref),true);
    assert.equal(fs.existsSync('public'+other.ref),false);
    assert.equal(fs.readFileSync(media(id,'my-avatar.png'),'utf8'),'example');
    assert.deepEqual(JSON.parse(saved.body),data);
    assert.match(saved.body,/\r\n/);
    assert.equal(read(id,saved.history[0]).body,source);
    assert.throws(()=>save(doc),/changed on disk/);
    assert.equal(save(saved).history.length,1);
  }finally{
    process.chdir(prior);
    fs.rmSync(dir,{recursive:true,force:true});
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
