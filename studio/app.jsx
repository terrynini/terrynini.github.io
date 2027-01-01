import React,{useState,useRef,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {Moon,Sun,PanelLeft,PanelRight,Eye,Save,FileDiff,Check,RotateCcw,X,Plus,ArrowUpRight,ExternalLink,ArrowLeft,Maximize2,Minimize2,LoaderCircle,CloudOff,NotebookPen} from 'lucide-react';
import {api} from './api';
import {Visual,Source} from './Editor';
import {Library,Properties,Assets,Diff,Overlay,noteOf,isDraft,titleOf} from './Panels';
import {AboutEditor} from './AboutEditor';
import {aboutId,aboutFile} from './about.mjs';
import './style.css';
import './about.css';

const key='nini-working:';
function recoveries(){
  return Object.keys(localStorage).filter(k=>k.startsWith(key)).flatMap(k=>{
    try{return [JSON.parse(localStorage.getItem(k))];}catch{return [];}
  });
}
function SiteLink({saved}){
  const [site,setSite]=useState({state:'starting'});
  const [attempt,retrySite]=useState(0);
  useEffect(()=>{
    let mounted=true,timer;
    async function check(retry=false){
      clearTimeout(timer);
      try{
        const result=await api('site',{retry});
        if(!mounted)return;
        setSite(result);
        if(result.state==='starting')timer=setTimeout(check,1200);
      }catch(error){
        if(mounted)setSite({state:'failed',error:error.message});
      }
    }
    const refresh=()=>check();
    check(attempt>0);
    window.addEventListener('focus',refresh);
    return ()=>{mounted=false;clearTimeout(timer);window.removeEventListener('focus',refresh);};
  },[attempt]);
  if(site.state==='off')return null;
  if(site.state==='starting')return <button className="outline site-link" aria-label="Starting site" disabled>
    <LoaderCircle className="spin"/><span>Starting site</span>
  </button>;
  if(site.state==='failed')return <button className="outline site-link" title={site.error} aria-label="Retry site"
    onClick={()=>{setSite({state:'starting'});retrySite(n=>n+1);}}>
    <RotateCcw/><span>Retry site</span>
  </button>;
  const page=saved&&!saved.draft;
  const path=saved?.id===aboutId?'about/':page?(noteOf(saved)?'notes/':'posts/')+encodeURIComponent(saved.id.split('/')[1])+'/':'';
  return <a href={site.url+path} className="outline site-link" aria-label="Open site"
      title={page?'Open the last saved version in a new tab':'Open the blog homepage in a new tab'}
      target="_blank" rel="noopener noreferrer"><ExternalLink/><span>Open site</span></a>;
}

function App(){
  const [docs,list]=useState([]),[doc,select]=useState(null),[files,attach]=useState([]);
  const [mode,setMode]=useState('visual'),[mount,bump]=useState(0),[dirty,mark]=useState(false);
  const [modal,show]=useState(''),[diff,review]=useState(null),[error,report]=useState('');
  const [busy,wait]=useState(false),[uploading,transferring]=useState(false),[notice,tell]=useState('');
  const [dark,theme]=useState(()=>localStorage.getItem('studio-theme')==='dark'||(!localStorage.getItem('studio-theme')&&matchMedia('(prefers-color-scheme:dark)').matches));
  const [left,library]=useState(innerWidth>960),[right,properties]=useState(innerWidth>1150);
  // When resizing into the mobile layout, keep the editor visible rather
  // than opening two drawers on top of the text selection.
  useEffect(()=>{
    const small=matchMedia('(max-width:960px)'),narrow=matchMedia('(max-width:1150px)');
    const hideLibrary=()=>{if(small.matches)library(false);};
    const hideProperties=()=>{if(narrow.matches)properties(false);};
    small.addEventListener('change',hideLibrary);
    narrow.addEventListener('change',hideProperties);
    return ()=>{
      small.removeEventListener('change',hideLibrary);
      narrow.removeEventListener('change',hideProperties);
    };
  },[]);
  const [recovery,refresh]=useState(recoveries),[url,previewURL]=useState(''),[split,preview]=useState(false),[full,maximize]=useState(false),[loading,rendering]=useState(false);
  const [drag,dragging]=useState(false);
  const [section,go]=useState('profile');
  const about=doc?.id===aboutId;
  const sidebar=right&&!about;
  const previewSrc=url&&about&&section!=='profile'?url+'#'+section:url;
  const edit=useRef(),input=useRef(),active=useRef(),current=useRef(),serial=useRef(0);
  current.current=doc;
  const message=e=>report(e.message||String(e));
  const pick=()=>input.current?.click();
  function load(doc,modified=false){
    current.current=doc; select(doc); mark(modified); bump(n=>n+1);show('');report('');tell('');previewURL('');
    if(innerWidth<=960)library(false);
    if(innerWidth<=1150)properties(false);
    localStorage.setItem('studio-last',doc.id);
    refresh(recoveries().filter(d=>d.id!==doc.id));
    attach([]);
    if(doc.id!==aboutId)api('assets',{id:doc.id}).then(f=>{if(current.current?.id===doc.id)attach(f);}).catch(message);
  }
  function update(fn) {
    const next=fn(current.current);
    current.current=next;select(next);mark(true);tell('');
    try{localStorage.setItem(key+next.id,JSON.stringify(next));}
    catch{report('Local recovery storage is full. Save to disk before leaving.');}
  }
  const patch=data=>update(d=>({...d,meta:{...d.meta,...data}}));
  const change=body=>{if(about)report('');update(d=>({...d,body}));};
  async function open(id) {
    if(uploading||busy)return;
    try{
      const restored=localStorage.getItem(key+id);
      const d=restored?JSON.parse(restored):await api('read',{id});
      load(d,!!restored);
      if(restored)tell('Recovered edits');
    } catch(e){message(e);}
  }
  async function create(kind) {
    if(uploading||busy)return;
    try{
      const fresh=await api('new',{kind});
      if(kind==='note')while(localStorage.getItem(key+fresh.id))fresh.id='note/'+(Number(fresh.id.slice(5))+1);
      load(fresh);
      setMode('visual');
      requestAnimationFrame(()=>active.current?.focus());
    }catch(e){message(e);}
  }
  useEffect(()=>{
    (async()=>{
      const rows=await api('index');list(rows);
      const id=localStorage.getItem('studio-last');
      if(id&&(id===aboutId||rows.some(row=>row.id===id)||localStorage.getItem(key+id)))await open(id);
      else await create('note');
    })().catch(message);
  },[]);
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';localStorage.setItem('studio-theme',dark?'dark':'light');},[dark]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>tell(''),3500);return ()=>clearTimeout(t);},[notice]);
  async function save(publish=false){
    if(!doc||busy||uploading)return;
    wait(true);report('');
    try {
      const saved=await api('save',{doc,publish});
      localStorage.removeItem(key+doc.id);
      load(saved);tell(publish?'Added to blog':'Saved to disk');
      list(await api('index'));
    } catch(e){message(e);} finally{wait(false);}
  }
  async function changes(publish){
    try{review({...await api('diff',{doc,publish}),publish});show('diff');}
    catch(e){message(e);}
  }
  async function restore(snapshot){
    try{
      const older=await api('read',{id:doc.id,snapshot});
      load(older,true);
      update(d=>d);tell('Version restored · review before saving');
    }catch(e){message(e);}
  }
  async function discard(){
    if(!confirm('Discard local edits and return to the saved version?'))return;
    try{
      const saved=doc.version?await api('read',{id:doc.id}):await api('new',{kind:noteOf(doc)?'note':'post'});
      localStorage.removeItem(key+doc.id);load(saved);
    }catch(e){message(e);}
  }
  async function upload(batch){
    if(about||uploading||busy||!batch.length)return;
    const id=doc.id;
    transferring(true);show('');report('');dragging(false);
    try{
      for(const file of batch){
        const asset=await api('upload?'+new URLSearchParams({id,name:file.name}),file);
        if(current.current.id===id)edit.current?.insert(asset);
      }
      attach(await api('assets',{id}));
    }catch(e){message(e);} finally{transferring(false);}
  }
  useEffect(()=>{
    const n=++serial.current;
    if(!split||!doc)return;
    const timer=setTimeout(async()=>{
      rendering(true);
      try{
        const result=await api('preview',{doc});
        if(n===serial.current)previewURL(result.url+'?preview='+n);
      }catch(e){if(n===serial.current){previewURL('');message(e);}}
      finally{if(n===serial.current)rendering(false);}
    },url?800:80);
    return ()=>clearTimeout(timer);
  },[doc,split]);
  useEffect(()=>{
    function keyDown(ev){
      if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='s'){
        ev.preventDefault();document.activeElement?.blur();
        if(!modal)requestAnimationFrame(()=>document.querySelector('#save')?.click());
      }
      if(ev.key==='Escape'){if(modal)show('');else if(split){preview(false);maximize(false);}else if(innerWidth<=960){properties(false);library(false);}}
    }
    function pasted(ev){
      if(about||ev.defaultPrevented||!ev.clipboardData.files.length)return;
      ev.preventDefault(); upload([...ev.clipboardData.files]);
    }
    window.addEventListener('keydown',keyDown);window.addEventListener('paste',pasted);
    return ()=>{window.removeEventListener('keydown',keyDown);window.removeEventListener('paste',pasted);};
  });
  const togglePreview=()=>{if(split){preview(false);maximize(false);}else{report('');preview(true);if(innerWidth<1000)maximize(true);}};
  const editorProps={ref:edit,doc,change,pick,upload,report,dark};
  const note=doc&&noteOf(doc);
  const postDraft=doc?.id.startsWith('draft/');
  const insert=f=>edit.current?.insert(f);
  return <div className={'app'+(left?' left':'')+(sidebar?' right':'')+(split?' split':'')+(split&&full?' full':'')}
    onDragOver={ev=>{if(ev.dataTransfer.types.includes('Files')){ev.preventDefault();if(!about)dragging(true);}}}
    onDragLeave={ev=>{if(!ev.relatedTarget)dragging(false);}}
    onDrop={ev=>{dragging(false);if(ev.defaultPrevented)return;ev.preventDefault();upload([...ev.dataTransfer.files]);}}>
    <input hidden ref={input} type="file" multiple onChange={ev=>{upload([...ev.target.files]);ev.target.value='';}}/>
    {left&&<Library {...{docs,doc,open,create,recovery}} close={()=>library(false)}/>}
    {(left||sidebar)&&<div className="small-screen" onClick={()=>{library(false);properties(false);}}/>}
    <div className="desk">
      <header className="top">
        <button title="Toggle library" aria-label="Toggle library" className="icon" onClick={()=>library(!left)}><PanelLeft/></button>
        <span className="crumb">{about?'About':note?'Note':'Post'}</span>
        {doc&&isDraft(doc)&&<span className="badge">Draft</span>}
        <span className="spacer"/>
        {dirty&&<button className="icon" title="Discard local edits" aria-label="Discard local edits" onClick={discard}><RotateCcw/></button>}
        <button className="icon" aria-label="Switch theme" title="Switch theme" onClick={()=>theme(!dark)}>{dark?<Sun/>:<Moon/>}</button>
        <button className="icon" aria-label="Review changes" title="Review changes" disabled={!doc||busy||uploading} onClick={()=>changes(false)}><FileDiff/></button>
        <SiteLink saved={about?doc:docs.find(row=>row.id===doc?.id)}/>
        <button className={'outline '+(split?'on':'')} aria-label="Preview" disabled={!doc} onClick={togglePreview}><Eye/><span>Preview</span></button>
        <button className="primary" id="save" title="Save to disk · Ctrl+S" disabled={!doc||busy||uploading} onClick={()=>save(false)}><Save/>Save</button>
        {postDraft&&<button className="outline add-post" disabled={busy||uploading} onClick={()=>changes(true)}>Add to blog<ArrowUpRight/></button>}
        {!about&&<button title="Toggle properties" aria-label="Toggle properties" className={'icon '+(right?'on':'')} onClick={()=>properties(!right)}><PanelRight/></button>}
      </header>
      {doc&&<div className="workspace" inert={busy||about&&uploading||undefined}>
        <main>
          <div className="mode">{about?<h1 className="ab-title">About</h1>:<div className="tabs">{['visual','source'].map(t=><button key={t} disabled={uploading} onClick={()=>setMode(t)} className={mode===t?'current':''}>{t==='visual'?'Visual':'Source'}</button>)}</div>}
            <span className="save-state">{busy||uploading?<LoaderCircle className="spin"/>:<Check/>}{busy?'Saving':uploading?'Uploading':notice||(dirty?'Saved in browser':doc.version?'Saved to disk':'New '+(note?'note':'post'))}</span>
          </div>
          {about?<AboutEditor {...{doc,change,section,go,report}} busy={transferring}/>:<>
          <textarea rows="1" ref={active} onPaste={ev=>{if(ev.clipboardData.files.length)return;const text=ev.clipboardData.getData('text');if(text.includes('\n')){ev.preventDefault();patch({title:text.replace(/\s+/g,' ').trim()});}}} className="title" onKeyDown={ev=>{if(ev.key==="Enter"&&!ev.nativeEvent.isComposing){ev.preventDefault();document.querySelector(".tiptap,.cm-content")?.focus();}}} aria-label="Title" placeholder={note?'Untitled note':'Post title'} value={doc.meta.title||''} onChange={ev=>patch({title:ev.target.value})}/>
          {mode==='visual'?<Visual key={mount} {...editorProps}/>:<Source key={mount} {...editorProps}/>}
          </>}
          <footer className="foot">{about?<span>{aboutFile}</span>:<><span>{note?'Markdown':'MDX'}</span><span>{Array.from(doc.body.trim()).length.toLocaleString()} characters</span></>}<span className="spacer"/><button onClick={()=>show('history')}>History</button>{!about&&<button onClick={()=>show('assets')}>Attachments</button>}</footer>
        </main>
        {split&&<section className="preview">
          <header>{loading&&<LoaderCircle className="spin"/>}Preview<span className="spacer"/>
            {url&&<a href={previewSrc} target="_blank" rel="noreferrer" title="Open preview in new tab"><ExternalLink size={16}/></a>}
            <button className="icon" title="Expand" onClick={()=>maximize(!full)}>{full?<Minimize2/>:<Maximize2/>}</button>
            <button className="icon" aria-label="Close preview" onClick={togglePreview}><X/></button>
          </header>
          {url?<iframe key={url} src={previewSrc} title="Astro preview"/>:<p className="hint">{loading?'Rendering with Astro…':'Preview will appear here.'}</p>}
        </section>}
      </div>}
    </div>
    {doc&&sidebar&&<Properties key={doc.id} {...{doc,docs,patch,files,insert,pick,restore}} modal={show} close={()=>properties(false)}/>}
    {modal==='assets'&&<Assets {...{doc,files,insert,pick}} close={()=>show('')}/>}
    {modal==='diff'&&<Diff preview={diff} close={()=>show('')} save={save}/>}
    {modal==='history'&&<Overlay title="Version history" close={()=>show('')}>
      <div className="history">{doc.history.map(x=><button key={x} onClick={()=>restore(x)}><RotateCcw size={15}/>{new Date(parseInt(x)).toLocaleString()}<span className="spacer"/> Restore to editor</button>)}{!doc.history.length&&<p className="hint">Earlier versions appear here after you save changes.</p>}</div>
    </Overlay>}
    {error&&<div role="alert" className="error">{error}<button className="icon" onClick={()=>report('')}><X/></button></div>}
    {drag&&<div className="drag">Drop to attach</div>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
