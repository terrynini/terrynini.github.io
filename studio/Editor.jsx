import React,{forwardRef,useRef,useEffect,useState,useLayoutEffect,useImperativeHandle} from 'react';
import {useEditor,EditorContent} from '@tiptap/react';
import {Node,Extension} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import {TableKit} from '@tiptap/extension-table';
import CodeBlock from '@tiptap/extension-code-block-lowlight';
import {common,createLowlight} from 'lowlight';
import {EditorView,basicSetup} from 'codemirror';
import {markdown as mdLanguage} from '@codemirror/lang-markdown';
import {oneDark} from '@codemirror/theme-one-dark';
import {Bold,Italic,Strikethrough,CodeXml,SquareCode,Link2,Quote,List,ListOrdered,Table2,Minus,Undo2,Redo2,Paperclip,Workflow,Plus,X} from 'lucide-react';
import {parseBody,baseline,markdown} from './markdown.mjs';
import {imageURL,snippet,video} from './api';
import {SideNote,targetNote,NoteButton,NoteDialog} from './SideNote';

const lowlight=createLowlight(common);
lowlight.registerAlias({'cpp':['cpp='],'python':['python='],'c':['c=']});
const sourceBlock=Node.create({
  name:'sourceBlock',group:'block',content:'text*',marks:'',code:true,defining:true,
  parseHTML:()=>[{tag:'pre[data-source]'}],renderHTML:()=>['pre',{'data-source':'true'},['code',0]]
});
const original=Extension.create({name:'original',addGlobalAttributes(){
  return [
    {types:['paragraph','heading','blockquote','bulletList','orderedList','codeBlock','sourceBlock','horizontalRule','table'],
      attributes:{origin:{default:null,rendered:false,keepOnSplit:false}}},
    {types:['table'],attributes:{align:{default:null,rendered:false}}},
    {types:['codeBlock'],attributes:{meta:{default:null,rendered:false}}}
  ];
}});
function picture(id){
  return Image.extend({
    renderHTML({node}){
      const {src,alt}=node.attrs;
      const url=imageURL(id,src);
      return url?['img',{src:url,alt:alt||'',title:'Select to edit image description'}]:
        ['span',{class:'external-picture'},'Image · '+(alt||src)];
    }
  }).configure({inline:true});
}
function getLink(editor){
  const url=window.prompt('Link URL',editor.getAttributes('link').href||'https://');
  if(url==null)return;
  if(!url)return editor.chain().focus().extendMarkRange('link').unsetLink().run();
  if(editor.state.selection.empty&&!editor.isActive('link'))return editor.chain().focus().insertContent({type:'text',text:url,marks:[{type:'link',attrs:{href:url}}]}).run();
  editor.chain().focus().extendMarkRange('link').setLink({href:url}).run();
}
function Toolbar({editor:e,pick,annotate}){
  const button=(Icon,title,fn,active)=> <button key={title} type="button" aria-label={title} title={title}
    className={'icon '+(active?'on':'')} onMouseDown={ev=>ev.preventDefault()} onClick={fn}><Icon size={16}/></button>;
  const run=(cmd,...args)=>()=>e.chain().focus()[cmd](...args).run();
  const lang=e.getAttributes('codeBlock').language||'';
  return <>
    <div className="toolbar">
      <select value={e.getAttributes('heading').level||0} aria-label="Heading" onChange={ev=>+ev.target.value?e.chain().focus().setHeading({level:+ev.target.value}).run():e.chain().focus().setParagraph().run()}>
        <option value={0}>Text</option>{[1,2,3,4,5,6].map(i=><option key={i} value={i}>H{i}</option>)}
      </select>
      <i/>
      {button(Bold,'Bold · Ctrl+B',run('toggleBold'),e.isActive('bold'))}
      {button(Italic,'Italic · Ctrl+I',run('toggleItalic'),e.isActive('italic'))}
      {button(Strikethrough,'Strikethrough',run('toggleStrike'),e.isActive('strike'))}
      {button(Link2,'Link · Ctrl+K',()=>getLink(e),e.isActive('link'))}
      {annotate&&<NoteButton editor={e} open={annotate}/>}
      <i/>
      {button(CodeXml,'Inline code',run('toggleCode'),e.isActive('code'))}
      {button(SquareCode,'Code block',run('toggleCodeBlock'),e.isActive('codeBlock'))}
      {button(Quote,'Quote',run('toggleBlockquote'),e.isActive('blockquote'))}
      {button(List,'Bullet list',run('toggleBulletList'),e.isActive('bulletList'))}
      {button(ListOrdered,'Ordered list',run('toggleOrderedList'),e.isActive('orderedList'))}
      {button(Table2,'Insert table',run('insertTable',{rows:3,cols:3,withHeaderRow:true}))}
      {button(Workflow,'Mermaid diagram',run('insertContent',[{type:'codeBlock',attrs:{language:'mermaid'},content:[{type:'text',text:'flowchart LR\n  A --> B'}]},{type:'paragraph'}]))}
      {button(Minus,'Divider',run('setHorizontalRule'))}
      {button(Paperclip,'Upload attachment',pick)}
      <i/>{button(Undo2,'Undo',run('undo'))}{button(Redo2,'Redo',run('redo'))}
    </div>
    {e.isActive('codeBlock') && <div className="inline-bar">Language
      <input aria-label="Language" list="languages" placeholder="text" key={lang} defaultValue={lang}
        onBlur={ev=>e.commands.updateAttributes('codeBlock',{language:ev.target.value.trim()||null})} onKeyDown={ev=>{if(ev.key==='Enter')ev.target.blur();}}/>
      <datalist id="languages">{[...lowlight.listLanguages(),'mermaid','x86asm','pseudo','autoit','brainfuck','hexdump'].map(x=><option key={x}>{x}</option>)}</datalist></div>}
    {e.isActive('image') && <div className="inline-bar">Alt text <input aria-label="Image description" key={e.getAttributes('image').src} defaultValue={e.getAttributes('image').alt||''} onBlur={ev=>e.commands.updateAttributes('image',{alt:ev.target.value})} onKeyDown={ev=>{if(ev.key==='Enter')ev.target.blur();}}/></div>}
    {e.isActive('table') && <div className="inline-bar">{[['addRowAfter','Row'],['addColumnAfter','Column'],['deleteRow','Remove row'],['deleteColumn','Remove column'],['deleteTable','Remove table']].map(([cmd,label])=><button key={cmd} onClick={run(cmd)}>{cmd.startsWith('add')?<Plus size={13}/>:<X size={13}/>}{label}</button>)}</div>}
  </>;
}
export const Visual=forwardRef(function Visual({doc,change,pick,upload,report},ref){
  const post=!doc.id.startsWith('note/');
  const [state]=useState(()=>parseBody(doc.body,post));
  const [target,selectNote]=useState(null);
  function annotate(editorState,clicked){
    const selection=targetNote(editorState,clicked);
    report(selection.error||'');
    if(!selection.error)selectNote(selection);
  }
  const latest=useRef();latest.current={change,upload};
  const e=useEditor({
    extensions:[StarterKit.configure({codeBlock:false,underline:false,trailingNode:false,link:{openOnClick:false,autolink:false}}),
      CodeBlock.configure({lowlight}),TableKit,sourceBlock,original,picture(doc.id),...(post?[SideNote]:[])],
    content:state.doc,shouldRerenderOnTransaction:true,
    editorProps:{
      attributes:{'aria-label':'Visual editor',spellcheck:'false'},
      handleKeyDown(view,ev){
        if(post&&(ev.metaKey||ev.ctrlKey)&&ev.altKey&&ev.key.toLowerCase()==='m'){
          ev.preventDefault();annotate(view.state);return true;
        }
        if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){ev.preventDefault();getLink(e);return true;}
        return false;
      },
      handlePaste(view,ev){
        if(ev.clipboardData?.files.length){latest.current.upload([...ev.clipboardData.files]);return true;}
        // Paste plain text rather than executing arbitrary HTML or loading remote images.
        return false;
      },
      transformPastedHTML(html){
        const root=new DOMParser().parseFromString(html,'text/html');
        root.querySelectorAll('img,iframe,script,style,object').forEach(node=>node.remove());
        return root.body.innerHTML;
      },
      handleDrop(view,ev){
        if(!ev.dataTransfer?.files.length)return false;
        const p=view.posAtCoords({left:ev.clientX,top:ev.clientY});
        if(p)e.commands.setTextSelection(p.pos);
        latest.current.upload([...ev.dataTransfer.files]);return true;
      }
    },
    onUpdate:({editor})=>{
      try { latest.current.change(markdown(state,editor.getJSON())); }
      catch(err){report(err.message);}
    }
  });
  useLayoutEffect(()=>{if(e)baseline(state,e.getJSON());},[e,state]);
  useImperativeHandle(ref,()=>({
    insert(file){
      if(file.ref.startsWith('./'))e.chain().focus().insertContent([{type:'paragraph',content:[{type:'image',attrs:{src:file.ref,alt:''}}]},{type:'paragraph'}]).run();
      else if(video(file.name))e.chain().focus().insertContent([{type:'sourceBlock',content:[{type:'text',text:snippet(file,post)}]},{type:'paragraph'}]).run();
      else e.chain().focus().insertContent({type:'text',text:file.name,marks:[{type:'link',attrs:{href:file.ref}}]}).run();
    }
  }),[e,post]);
  return e&&<>
    <Toolbar editor={e} pick={pick} annotate={post?annotate:null}/>
    <div className="canvas"><EditorContent editor={e} onClick={ev=>{
      const marked=ev.target.closest('[data-side-note]');
      if(post&&marked&&window.getSelection()?.isCollapsed)annotate(e.state,e.view.posAtDOM(marked,0));
    }}/></div>
    {target&&<NoteDialog editor={e} target={target} onClose={()=>selectNote(null)}/>}
  </>;
});

export const Source=forwardRef(function Source({doc,change,pick,upload,dark},ref){
  const el=useRef(),view=useRef(),latest=useRef();
  latest.current={change,upload};
  useEffect(()=>{
    const v=new EditorView({parent:el.current,doc:doc.body,extensions:[
      basicSetup,mdLanguage(),EditorView.lineWrapping,...(dark?[oneDark]:[]),
      EditorView.contentAttributes.of({'aria-label':'Source editor'}),
      EditorView.updateListener.of(update=>{if(update.docChanged)latest.current.change(update.state.doc.toString());}),
      EditorView.domEventHandlers(Object.fromEntries(['paste','drop'].map(event=>[event,ev=>{
        const files=(ev.clipboardData||ev.dataTransfer)?.files;
        if(files?.length){ev.preventDefault();latest.current.upload([...files]);return true;}
        return false;
      }])))
    ]});
    view.current=v;
    return ()=>v.destroy();
  },[dark]);
  useImperativeHandle(ref,()=>({insert(file){
    const v=view.current;
    v.dispatch(v.state.replaceSelection(snippet(file,!doc.id.startsWith('note/'))));
    v.focus();
  }}),[doc.id]);
  return <><div className="toolbar source"><span>{doc.id.startsWith('note/')?'Markdown':'MDX'} · Body</span><button onClick={pick}><Paperclip size={15}/> Attach file</button></div><div className="source-view" ref={el}/></>;
});
