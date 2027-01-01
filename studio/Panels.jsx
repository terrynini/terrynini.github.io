import React,{useState,useEffect} from 'react';
import { aboutId } from './about.mjs';
import { UserRound, BookOpenText, Plus, Search, X, Paperclip, Upload, FileText, StickyNote, ArrowUpRight, FileClock, RotateCcw, Trash2, ExternalLink, Images, ChevronDown, NotebookPen, Image as Picture, Paperclip as Clip } from 'lucide-react';
import {diffLines} from 'diff';
import {api,media} from './api';
export const dateTime=value=>new Date(Date.parse(value)+28800000).toISOString().slice(0,16);
const day=value=>dateTime(value).slice(0,10).replaceAll('-','.');
export const titleOf=doc=>doc.meta.title||doc.body?.trim().split('\n')[0].slice(0,64)||doc.title||'Untitled';
export const noteOf=doc=>doc.id.startsWith('note/');
export const isDraft=doc=>doc.id.startsWith('draft/')||!!doc.meta.draft;
export function Library({docs,doc,open,create,recovery,close}){
  const [filter,setFilter]=useState('All'),[search,setSearch]=useState('');
  const unsaved=recovery.filter(d=>d.id!==aboutId);
  const matches=x=>(titleOf(x)+' '+(x.meta.tags||[]).join(' ')+' '+(x.excerpt||x.body||'')).toLowerCase().includes(search.trim().toLowerCase());
  const shown=docs.filter(x=>matches(x)&&(filter==='All'||(filter==='Drafts'?x.draft:noteOf(x)===(filter==='Notes'))));
  return <aside className="library">
    <header><strong className="brand"><BookOpenText size={23} strokeWidth={1.75}/> NiNi <span>Studio</span></strong><button aria-label="Close library" className="icon mobile" onClick={close}><X size={16}/></button></header>
    <div className="library-inner">
      <div className="new"><button className="primary" onClick={()=>create('note')}><Plus/> Note</button><button className="outline" onClick={()=>create('post')}><Plus/> Post</button></div>
      <button className="ab-open" aria-label="About" aria-pressed={doc?.id===aboutId} onClick={()=>open(aboutId)}>
        <UserRound/> About <span className="spacer"/>{recovery.some(d=>d.id===aboutId)&&<small>Local edits</small>}
      </button>
      <div className="search"><Search size={16}/><input type="search" aria-label="Search library" placeholder="Search library" value={search} onChange={ev=>setSearch(ev.target.value)}/></div>
      <nav>{['All','Notes','Posts','Drafts'].map(key=><button key={key} className={filter===key?'active':''} onClick={()=>setFilter(key)}>{key}</button>)}</nav>
    </div>
    <div className="doc-list">
      {unsaved.length>0&&<><div className="label">Local edits</div>{unsaved.map(row=><button key={row.id} onClick={()=>open(row.id)}><RotateCcw size={14}/><span>{titleOf(row)}</span></button>)}</>}
      <div className="label">Library <span>{shown.length}</span></div>
      {shown.map(row=><button key={row.id} className={doc?.id===row.id?'chosen':''} onClick={()=>open(row.id)}>
        {noteOf(row)?<StickyNote/>:<FileText/>}<div><span>{titleOf(row)}</span>
        <small>{day(row.meta.publishDate)}{row.draft&&<em>Draft</em>}</small></div>
      </button>)}
      {!shown.length&&<p className="hint">{search?'No matches':'No '+filter.toLowerCase()+' yet.'}</p>}
    </div>
  </aside>;
}
function Tags({tags,all,set}){
  const [text,edit]=useState('');
  function add(){
    const tag=text.trim();
    if(tag&&!tags.includes(tag))set([...tags,tag]);
    edit('');
  }
  return <div><span className="label">Tags</span>
    <div className="chips">{tags.map(tag=><button key={tag} title={'Remove '+tag} onClick={()=>set(tags.filter(t=>t!==tag))}>{tag}<X size={12}/></button>)}</div>
    <input aria-label="Add tag" list="all-tags" value={text} onChange={ev=>edit(ev.target.value)} onBlur={add} onKeyDown={ev=>{if(['Enter',','].includes(ev.key)){ev.preventDefault();add();}}} placeholder="Add a tag…"/>
    <datalist id="all-tags">{all.filter(t=>!tags.includes(t)).map(t=><option key={t} value={t}/>)}</datalist>
  </div>;
}
export function Properties({doc,docs,patch,files,insert,pick,modal,restore,close}){
  const m=doc.meta,note=noteOf(doc);
  const linked=files.filter(f=>doc.body.includes(f.ref));
  return <aside className="props">
    <header>Properties<button className="icon" onClick={close} aria-label="Close properties"><X size={16}/></button></header>
    <div className="properties">
      <section>
        {note?<label><span className="label">Status</span><select value={m.draft?'draft':'ready'} onChange={ev=>patch({draft:ev.target.value==='draft'})}>
          <option value="draft">Draft</option><option value="ready">Ready for build</option>
        </select></label>:<div className="status"><span className="label">Status</span>{isDraft(doc)?'Local draft':'In blog'}</div>}
        <label><span className="label">Date <small>UTC+8</small></span><input type="datetime-local" value={dateTime(m.publishDate)} onChange={ev=>{if(ev.target.value)patch({publishDate:new Date(ev.target.value+':00+08:00').toISOString()});}}/></label>
        {note?<label><span className="label">Reply to</span><select value={m.replyTo||''} onChange={ev=>patch({replyTo:ev.target.value||undefined})}>
          <option value="">None</option>{docs.filter(x=>x.id!==doc.id&&noteOf(x)&&(m.draft||!x.draft)).map(x=><option key={x.id} value={x.id.slice(5)}>{titleOf(x)}</option>)}
        </select></label>:<>
          <label><span className="label">Description</span><textarea rows="3" placeholder="Short summary" value={m.description||''} onChange={ev=>patch({description:ev.target.value})}/></label>
          <Tags tags={m.tags||[]} all={[...new Set(docs.flatMap(x=>x.meta.tags||[]))].sort()} set={tags=>patch({tags})}/>
        </>}
      </section>
      <section>
        <button className="label" onClick={()=>modal('assets')}>Attachments · {linked.length}<ArrowUpRight size={15}/></button>
        <button className="drop" onClick={pick}><Upload size={19}/><b>Upload files</b><span>Drop files or paste an image</span></button>
        {linked.map(f=><button className="file" key={f.name} title="Insert again" onClick={()=>insert(f)}>{f.ref.startsWith('./')?<img src={media(doc.id,f.name)}/>:<Paperclip size={14}/>}<span>{f.name}</span><Plus size={14}/></button>)}
        <button className="browse" onClick={()=>modal('assets')}><Images size={15}/> Browse files</button>
      </section>
      <section>
        <button className="label" onClick={()=>modal('history')}>Version history <FileClock size={16}/></button>
        <div className="filename">{doc.id.startsWith('draft/')?'Local post · excluded from build':note?'src/notes/'+doc.id.slice(5)+'.md':'src/pages/posts/'+doc.id.slice(5)+'.mdx'}</div>
      </section>
    </div>
  </aside>;
}
export function Overlay({title,children,close,wide=false}){
  return <div className="backdrop" onMouseDown={ev=>{if(ev.target===ev.currentTarget)close();}}>
    <section className={'dialog'+(wide?' wide':'')} role="dialog" aria-label={title} aria-modal="true">
      <header>{title}<button className="icon" aria-label="Close dialog" onClick={close}><X size={18}/></button></header>
      {children}
    </section>
  </div>;
}
export function Assets({doc,files,insert,close,pick}){
  const [q,search]=useState('');
  return <Overlay title="Attachments" close={close}>
    <div className="dialog-tools"><input type="search" placeholder="Find a file" aria-label="Find a file" value={q} onChange={ev=>search(ev.target.value)}/><button className="primary" onClick={pick}><Upload size={16}/>Upload</button></div>
    <div className="files">{files.filter(x=>x.name.toLowerCase().includes(q.toLowerCase())).map(f=><div className="asset" key={f.name}>
      {f.ref.startsWith('./')?<img loading="lazy" src={media(doc.id,f.name)}/>:<Paperclip/>}
      <div><a href={media(doc.id,f.name)} download={f.name}>{f.name}</a><small title={f.usedBy?.join('\n')}>{f.pending?'Staged locally':f.usedBy?.length?'Used in '+f.usedBy.length+' saved document(s)':'No saved references'}{doc.body.includes(f.ref)?' · In editor':''}</small></div>
      <button className="outline" onClick={()=>{insert(f);close();}}><Plus size={15}/>Insert</button>
    </div>)}{!files.length&&<p className="hint">Upload your first file here.</p>}</div>
  </Overlay>;
}
export function Diff({preview,close,save}){
  const {original,raw,outFile,publish}=preview;
  const changes=diffLines(original.replace(/\r\n/g,'\n'),raw.replace(/\r\n/g,'\n'));
  return <Overlay title={publish?'Add post to blog':'Review changes'} close={close}>
    <div className="file-path">{outFile}</div>
    {publish&&<p className="hint">This moves the draft into the blog source for the next build. It does not push to GitHub.</p>}
    <pre className="diff">{!publish&&original===raw&&'No changes to the text or metadata.'}
      {(original!==raw||publish) && changes.map((h,i)=>{
        const lines=h.value.split('\n'); if(lines.at(-1)==='')lines.pop();
        if(!h.added&&!h.removed&&lines.length>10)lines.splice(4,lines.length-8,'…');
        return <span key={i} className={h.added?'added':h.removed?'removed':''}>{lines.map(l=>(h.added?'+ ':h.removed?'- ':'  ')+l).join('\n')+'\n'}</span>;
      })}
    </pre>
    <footer><button onClick={close}>Cancel</button><button className="primary" onClick={()=>save(publish)}>{publish?'Add to blog':'Save changes'}</button></footer>
  </Overlay>;
}
