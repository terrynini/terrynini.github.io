import React,{useState} from 'react';
import {ArrowUp,ArrowDown,ChevronDown,ChevronRight,Plus,Trash2,Upload} from 'lucide-react';
import {api,media} from './api';
import {aboutId,fields,sections,grouped,blankRow,separators} from './about.mjs';

const names={research:'report',experience:'position',talks:'talk',honors:'result',certificates:'certificate',images:'image',education:'school'};
const replaceAt=(items,i,value)=>items.map((v,j)=>j===i?value:v);
const summary=row=>[row.label||row.school||row.role||row.alt,row.company||row.detail||row.description||row.zh].filter(Boolean).join(' · ').replace(/\*\*|~~/g,'')||'New entry';

function Picture({src,choose}){
  const local=src.startsWith('/images/about/')?media(aboutId,src.split('/').at(-1)):null;
  return <div className="ab-picture">
    {local&&<img src={local} alt=""/>}
    <label className="outline"><Upload size={15}/>Upload image
      <input type="file" aria-label="Upload image" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        onChange={ev=>{const file=ev.target.files[0];ev.target.value='';if(file)choose(file);}}/>
    </label>
  </div>;
}

function Form({kind,row,set,busy,report}){
  const patch=data=>set({...row,...data});
  async function upload(file,key){
    busy(true);report('');
    try{
      const extra={};
      const bitmap=await createImageBitmap(file);
      if(kind==='images'){extra.width=bitmap.width;extra.height=bitmap.height;}
      bitmap.close();
      const image=await api('upload?'+new URLSearchParams({id:aboutId,name:file.name}),file);
      patch({[key]:image.ref,...extra});
    }catch(err){report(err.message);}finally{busy(false);}
  }
  return <div className="ab-form">
    {Object.entries(fields[kind]).map(([key,label],i)=>{
      const number=key==='width'||key==='height';
      const image=key==='avatar'||key==='src';
      const profileLink=key==='hackerone'||key==='bugcrowd';
      const wide=image||['description','bio','detail','aliases','zh','degree','alt'].includes(key)
        ||(key==='url'&&kind==='experience')||key==='x'||(key==='date'&&['experience','education','certificates'].includes(kind));
      const props={'aria-label':label,required:i===0,value:row[key]??'',
        onChange:ev=>patch({[key]:number&&ev.target.value?Number(ev.target.value):ev.target.value})};
      return <div key={key} className={wide?'ab-wide':''}>
        <label><span>{label}{i===0&&<b aria-hidden="true"> *</b>}</span>
          {key==='separator'?<select {...props}>{Object.entries(separators).map(([val,text])=><option key={val} value={val}>{text}</option>)}</select>:
            key==='bio'||key==='description'||key==='detail'?<textarea {...props} rows={key==='bio'?4:2}/>:
            <input {...props} type={number?'number':profileLink?'url':'text'} min={number?1:undefined}
              placeholder={profileLink?'https://'+key+'.com/'+(key==='bugcrowd'?'h/':'')+'username':key==='x'?'@username':image||key==='url'?'https://…':key==='aliases'?'Additional search terms, separated by spaces':''}/>}
        </label>
        {image&&<Picture src={row[key]} choose={file=>upload(file,key)}/>}
      </div>;
    })}
  </div>;
}

function Tools({items,i,change,name}){
  function move(to){
    const next=items.slice();
    next.splice(to,0,...next.splice(i,1));
    change(next,to);
  }
  function remove(){
    if(confirm('Remove this '+name+'?'+(items[i].entries?' All entries in this group will be removed.':'')))
      change(items.filter((_,j)=>i!==j),-1);
  }
  return <div className="ab-tools">
    <button className="icon" disabled={!i} title="Move up" aria-label={'Move '+name+' up'} onClick={()=>move(i-1)}><ArrowUp/></button>
    <button className="icon" disabled={i===items.length-1} title="Move down" aria-label={'Move '+name+' down'} onClick={()=>move(i+1)}><ArrowDown/></button>
    <button className="icon ab-remove" title="Remove" aria-label={'Remove '+name} onClick={remove}><Trash2/></button>
  </div>;
}

function Entries({kind,items,set,...props}){
  const [open,expand]=useState(-1);
  const name=names[kind];
  function change(rows,selected){
    set(rows);expand(selected);
  }
  return <div className="ab-list">
    <div className="ab-heading"><h3>{kind==='images'?'Certificate images':grouped(kind)?'Entries':sections[kind]} <small>{items.length}</small></h3>
      <button className="outline" onClick={()=>change([blankRow(kind),...items],0)}><Plus/>Add {name}</button>
    </div>
    {items.map((row,i)=><div className={'ab-row'+(i===open?' expanded':'')} key={i}>
      <div className="ab-line">
        <button className="ab-name" aria-expanded={open===i} onClick={()=>expand(open===i?-1:i)}>
          {open===i?<ChevronDown/>:<ChevronRight/>}
          <span>{summary(row)}</span>
          {row.date&&<small>{row.date}</small>}
        </button>
        <Tools {...{items,i,change,name}}/>
      </div>
      {open===i&&<Form kind={kind} row={row} set={next=>set(replaceAt(items,i,next))} {...props}/>}
    </div>)}
  </div>;
}

function Groups({kind,items,set,...props}){
  const [index,select]=useState(0);
  const i=Math.min(index,items.length-1);
  const group=items[i];
  function change(next,n){set(next);select(Math.max(0,n));}
  function patch(data){set(replaceAt(items,i,{...group,...data}));}
  function add(){
    const row={heading:'',...(kind==='honors'?{subheading:''}:{}),entries:[]};
    change([...items,row],items.length);
  }
  return <>
    <div className="ab-group">
      {group&&<select aria-label="Group" value={i} onChange={ev=>select(Number(ev.target.value))}>
        {items.map((g,n)=><option key={n} value={n}>{g.subheading||g.heading||'Untitled group'} ({g.entries.length})</option>)}
      </select>}
      <button className="outline" onClick={add}><Plus/>Add group</button>
    </div>
    {group&&<>
      <div className="ab-group-fields">
        <label><span>Heading</span><input aria-label="Heading" value={group.heading} onChange={ev=>patch({heading:ev.target.value})}/></label>
        {kind==='honors'&&<label><span>Subheading</span><input aria-label="Subheading" value={group.subheading} onChange={ev=>patch({subheading:ev.target.value})}/></label>}
        <Tools items={items} i={i} name="group" change={change}/>
      </div>
      <Entries key={i} kind={kind} items={group.entries} set={entries=>patch({entries})} {...props}/>
    </>}
  </>;
}

export function AboutEditor({doc,change,section,go,busy,report}){
  const data=JSON.parse(doc.body);
  const set=key=>value=>change(JSON.stringify({...data,[key]:value},null,2)+'\n');
  const props={busy,report},list={kind:section,items:data[section],set:set(section),...props};
  return <>
    <div className="ab-tabs" role="group" aria-label="About sections">
      {Object.entries(sections).map(([id,title])=>
        <button key={id} aria-pressed={section===id} onClick={()=>go(id)}>{title}</button>)}
    </div>
    <div className="ab-content" key={section}>
      {section==='profile'?<>
        <h3>Profile</h3>
        <p>These details appear on the About page only. Leave optional fields blank to hide them.</p>
        <Form kind="profile" row={data.profile} set={set('profile')} {...props}/>
      </>:grouped(section)?<Groups {...list}/>:<Entries {...list}/>}
      {section==='certificates'&&<Entries kind="images" items={data.images} set={set('images')} {...props}/>}
      {section==='education'&&<p>Chinese names appear below each school. Search aliases help visitors find you without appearing on the page.</p>}
      {section==='honors'&&<p>Use **bold** to highlight a result. Leave a group heading blank to continue the previous heading.</p>}
    </div>
  </>;
}
