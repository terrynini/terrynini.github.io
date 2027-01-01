import React,{useEffect,useRef,useState} from 'react';
import {Mark,getMarkRange} from '@tiptap/core';
import {MessageSquarePlus,Trash2,X} from 'lucide-react';

export const SideNote=Mark.create({
  name:'sideNote',
  priority:1100,
  inclusive:false,
  keepOnSplit:false,
  addAttributes(){return {id:{default:null},note:{default:''}};},
  renderHTML({mark}){
    return ['span',{'data-side-note':mark.attrs.id,title:mark.attrs.note},0];
  }
});

// Editing any part of a highlighted phrase edits that whole note. Never
// silently replace a second annotation or extend over another paragraph.
export function targetNote(state,clicked){
  const {from,to,$from,$to}=state.selection;
  const type=state.schema.marks.sideNote;
  const at=clicked==null?$from:state.doc.resolve(clicked);
  const range=getMarkRange(at,type);
  if(range && (clicked!=null || (from>=range.from&&to<=range.to && (from===to||from<range.to)))){
    const {id,note}=type.isInSet(state.doc.nodeAt(range.from).marks).attrs;
    return {...range,id,note,text:state.doc.textBetween(range.from,range.to)};
  }
  if(from===to)return {error:'Select text in a paragraph first, or click an existing side note.'};
  if(!$from.sameParent($to)||$from.parent.type.name!=='paragraph'||$from.depth!==1)
    return {error:'Select text within one body paragraph.'};
  let invalid;
  state.doc.nodesBetween(from,to,node=>{
    if(!node.isInline)return;
    if(type.isInSet(node.marks))invalid='Edit the existing side note or select text outside it.';
    else if(!node.isText||node.marks.some(m=>m.type.name==='code'))invalid='Select prose without images, line breaks or inline code.';
  });
  const text=state.doc.textBetween(from,to);
  if(invalid||!text.trim())return {error:invalid||'Select some text first.'};
  const left=text.length-text.trimStart().length;
  return {from:from+left,to:from+text.trimEnd().length,text:text.trim(),note:''};
}

export function NoteButton({editor,open}){
  return <button type="button" title="Side note · Ctrl+Alt+M" aria-label="Side note"
    className={'side-note-btn '+(editor.isActive('sideNote')?'on':'')}
    onMouseDown={ev=>ev.preventDefault()} onClick={()=>open(editor.state)}>
    <MessageSquarePlus size={16}/> Side note
  </button>;
}

export function NoteDialog({target,editor,onClose}){
  const dialog=useRef(null);
  const [text,setText]=useState(target.note);
  const editing=!!target.id;
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    el.querySelector('textarea').focus();
    return ()=>el.close();
  },[]);
  function close(){
    dialog.current.close();
    onClose();
    editor.view.focus();
  }
  function apply(remove=false){
    if(!remove&&!text.trim())return;
    const {from,to}=target;
    const command=editor.chain().setTextSelection({from,to});
    if(remove)command.unsetMark('sideNote');
    else command.setMark('sideNote',{id:target.id||'note-'+crypto.randomUUID(),note:text.trim()});
    command.setTextSelection(to).run();
    close();
  }
  return <dialog className="note-dialog" ref={dialog} aria-labelledby="side-note-heading"
    onCancel={ev=>{ev.preventDefault();close();}} onPaste={ev=>ev.stopPropagation()}
    onKeyDown={ev=>{
      ev.stopPropagation();
      if(!ev.nativeEvent.isComposing&&(ev.ctrlKey||ev.metaKey)&&['Enter','s'].includes(ev.key)){
        ev.preventDefault();apply();
      }
    }}>
    <form onSubmit={ev=>{ev.preventDefault();apply();}}>
      <header><h2 id="side-note-heading">{editing?'Edit side note':'Add side note'}</h2>
        <button type="button" className="icon" aria-label="Close side note" onClick={close}><X/></button>
      </header>
      <blockquote>{target.text}</blockquote>
      <div className="note-text">
        <label htmlFor="side-note-body">Side note text</label>
        <textarea id="side-note-body" rows="4" value={text} onChange={ev=>setText(ev.target.value)} placeholder="Add context for your reader…" />
      </div>
      <p>Appears in the margin on wide screens and below the paragraph on smaller screens.</p>
      <footer>
        {editing&&<button type="button" className="remove-note" onClick={()=>apply(true)}><Trash2/>Remove note</button>}
        <span className="spacer"/>
        <button type="button" onClick={close}>Cancel</button>
        <button type="submit" className="primary" disabled={!text.trim()}>{editing?'Save note':'Add note'}</button>
      </footer>
    </form>
  </dialog>;
}
