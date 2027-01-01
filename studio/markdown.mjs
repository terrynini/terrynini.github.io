import { unified } from 'unified';
import parse from 'remark-parse';
import gfm from 'remark-gfm';
import { toMarkdown } from 'mdast-util-to-markdown';
import { gfmToMarkdown } from 'mdast-util-gfm';

const parser=unified().use(parse).use(gfm);
const options={extensions:[gfmToMarkdown()],bullet:'-',emphasis:'*',strong:'*',fences:true};
const marks={strong:'bold',emphasis:'italic',delete:'strike',link:'link'};
const names={paragraph:'paragraph',heading:'heading',blockquote:'blockquote',listItem:'listItem',table:'table',tableRow:'tableRow'};
const txt=(text,marks=[])=>({type:'text',text,marks});
const imageTag=/^<Image\s+src="([^"]+)"\s+alt=(?:"([^"]*)"|'([^']*)')\s*\/>$/;
function imageAttrs(source){
  const image=source.match(imageTag);
  return image && {src:image[1],alt:(image[2]??image[3]).replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&amp;','&')};
}
function from(n,active=[],isHeader=false) {
  if(n.type==='html' && imageAttrs(n.value))return [{type:'image',attrs:imageAttrs(n.value)}];
  if(n.type==='text') return [txt(n.value.replace(/\r?\n/g,' '),active)];
  if(n.type==='inlineCode') return [txt(n.value,[...active,{type:'code'}])];
  if(n.type==='break') return [{type:'hardBreak'}];
  if(n.type==='thematicBreak') return [{type:'horizontalRule'}];
  if(n.type==='image') return [{type:'image',attrs:{src:n.url,alt:n.alt,title:n.title}}];
  if(n.type==='code') return [{type:'codeBlock',attrs:{language:n.lang,meta:n.meta},content:n.value?[txt(n.value)]:[]}];
  if(marks[n.type]){
    const mark={type:marks[n.type]};
    if(n.type==='link') mark.attrs={href:n.url,title:n.title};
    return n.children.flatMap(ch=>from(ch,[...active,mark]));
  }
  if(n.type==='tableCell')return [{type:isHeader?'tableHeader':'tableCell',content:[{type:'paragraph',content:n.children.flatMap(ch=>from(ch))}]}];
  let type=names[n.type],attrs={};
  if(n.type==='heading') attrs.level=n.depth;
  if(n.type==='list') {type=n.ordered?'orderedList':'bulletList'; if(n.ordered)attrs.start=n.start;}
  if(!type||n.checked!=null) throw Error('Source block');
  const content=n.children.flatMap((ch,i)=>from(ch,active,type==='table'?i===0:isHeader));
  if(type==='listItem' && content[0]?.type!=='paragraph')throw Error('Source list');
  if(type==='table') attrs.align=n.align;
  return [{type,attrs,content}];
}
const asImage=(src,alt)=>({type:'paragraph',content:[{type:'image',attrs:{src,alt}}]});
// Keep the existing MDX component syntax on disk. Attribute values are always
// text. Never interpolate the author's annotation as an executable expression.
const importLine="import PersistentHudNote from '../../components/PersistentHudNote.astro';";
const importPattern=/^import\s+PersistentHudNote\s+from\s+['"]\.\.\/\.\.\/components\/PersistentHudNote\.astro['"];?[ \t]*\n+/;
const closeTag='</PersistentHudNote>';
const entities={'&':'amp','"':'quot',"'":'apos','<':'lt','>':'gt','{':'#123','}':'#125','\n':'#10','\r':'#13','|':'#124'};
const byCode=Object.fromEntries(Object.entries(entities).map(([c,name])=>['&'+name+';',c]));
function escape(value){
  return value.replace(/[&"'<>{}\n\r|]/g,c=>'&'+entities[c]+';');
}
function unescape(value){
  return value.replace(/&(?:amp|quot|apos|lt|gt|#123|#125|#10|#13|#124);/g,ref=>byCode[ref]);
}
function openingTag({id,note}){
  return '<PersistentHudNote id="'+escape(id)+'" note="'+escape(note)+'">';
}
function readTag(value){
  const tag=value.match(/^<PersistentHudNote((?:\s+(?:id|note)\s*=\s*(?:"[^"]*"|'[^']*')){2})\s*>$/);
  if(!tag)return;
  const attrs=Object.fromEntries(Array.from(tag[1].matchAll(/(id|note)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
    m=>[m[1],unescape(m[2]??m[3])]));
  if(attrs.id && attrs.note!=null)return attrs;
}

// Match only a complete pair within a paragraph. Unrecognized JSX stays in
// the existing raw source block, so opening an old post cannot strip tags.
function annotatedParagraph(node){
  let current=null,start=0;
  const content=[];
  for(const child of node.children){
    if(child.type==='html' && child.value===closeTag){
      if(!current||content.length===start)throw Error('Unpaired side note');
      current=null;
    }else if(child.type==='html' && child.value.startsWith('<PersistentHudNote')){
      if(current)throw Error('Nested side note');
      current=readTag(child.value);
      if(!current)throw Error('Custom side note syntax');
      start=content.length;
    }else{
      const fragment=from(child,current?[{type:'sideNote',attrs:current}]:[]);
      if(current&&fragment.some(n=>n.type!=='text'||n.marks.some(m=>m.type==='code')))throw Error('Unsupported side note content');
      content.push(...fragment);
    }
  }
  if(current)throw Error('Missing side note end');
  return {type:'paragraph',content};
}

const annotation=n=>n.marks?.find(m=>m.type==='sideNote')?.attrs;
function paragraphChildren(node,post){
  const children=[];
  let active;
  for(const n of node.content||[]){
    const next=post&&annotation(n);
    if(active?.id!==next?.id||active?.note!==next?.note){
      if(active)children.push({type:'html',value:closeTag});
      if(next)children.push({type:'html',value:openingTag(next)});
      active=next;
    }
    children.push(tree(n,post));
  }
  if(active)children.push({type:'html',value:closeTag});
  return children;
}

function convert(node,source,post) {
  const image=imageAttrs(source);
  if(image) return asImage(image.src,image.alt);
  try {
    if(post && node.type==='paragraph' && source.includes('<PersistentHudNote') && !/[{}]/.test(source)){
      return annotatedParagraph(node);
    }
    if(node.type!=='code' && (post && /^(?:import|export)\s|[{}]/m.test(source) || /<(?!Image\s)[\/A-Za-z!]/.test(source)))throw Error('MDX');
    return from(node)[0];
  }catch{return {type:'sourceBlock',content:[txt(source)]};}
}
export function parseBody(input,post) {
  const original=input.replace(/\r\n/g,'\n');
  const preamble=post?original.match(importPattern)?.[0]||'':'';
  const source=original.slice(preamble.length);
  let end=0;
  const parts=[];
  const ranges=parser.parse(source).children.flatMap(node=>{
    const a=node.position.start.offset,b=node.position.end.offset;
    if(!post||!['paragraph','html'].includes(node.type))return [{node,a,b}];
    const result=[];
    let start=a;
    function add(lo,hi){
      const raw=source.slice(lo,hi);
      for(const child of parser.parse(raw).children)
        result.push({node:child,a:lo+child.position.start.offset,b:lo+child.position.end.offset});
    }
    for(const hit of source.slice(a,b).matchAll(/^<Image\s+src="[^"]+"\s+alt=(?:"[^"]*"|'[^']*')\s*\/>[ \t]*$/gm)){
      const offset=a+hit.index;
      add(start,offset);
      start=offset+hit[0].trimEnd().length;
      result.push({node,a:offset,b:start});
    }
    if(!result.length)return [{node,a,b}];
    add(start,b);
    return result;
  });
  const content=ranges.map(({node,a,b},i)=>{
    const raw=source.slice(a,b);
    parts.push({raw,before:source.slice(end,a)});
    end=b;
    const block=convert(node,raw,post);
    block.attrs={...block.attrs,origin:i};
    return block;
  });
  if(!content.length)content.push({type:'paragraph'});
  return {doc:{type:'doc',content},source:original,preamble,parts,tail:source.slice(end),post};
}
function tree(n,post) {
  const a=n.attrs||{},children=()=> (n.content||[]).map(ch=>tree(ch,post));
  switch(n.type) {
    case 'paragraph':return {type:'paragraph',children:paragraphChildren(n,post)};
    case 'text': {
      let value={type:n.marks?.some(m=>m.type==='code')?'inlineCode':'text',value:n.text};
      for(const m of n.marks||[]) {
        if(m.type==='code'||m.type==='sideNote')continue;
        const type={bold:'strong',italic:'emphasis',strike:'delete',link:'link'}[m.type];
        if(!type)throw Error('Unknown formatting. Use source mode.');
        value={type,children:[value],...(type==='link'?{url:m.attrs.href,title:m.attrs.title}: {})};
      }
      return value;
    }
    case 'image': {
      const esc=s=>String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
      if(post && a.src.startsWith('./'))return {type:'html',value:'<Image src="'+esc(a.src)+'" alt="'+esc(a.alt)+'" />'};
      return {type:'image',url:a.src,alt:a.alt||'',title:a.title};
    }
    case 'hardBreak':return {type:'break'};
    case 'horizontalRule':return {type:'thematicBreak'};
    case 'bulletList':case 'orderedList':return {type:'list',ordered:n.type==='orderedList',start:a.start||1,spread:false,children:children()};
    case 'heading':return {type:'heading',depth:a.level,children:children()};
    case 'codeBlock':return {type:'code',lang:a.language||null,meta:a.meta||null,value:n.content?.[0]?.text||''};
    case 'tableHeader':case 'tableCell':return {type:'tableCell',children:children().flatMap((p,i)=>[...(i?[{type:'text',value:' '}]:[]),...(p.children||[])])};
    case 'table':return {type:'table',align:a.align||[],children:children()};
    default:return {type:n.type,children:children()};
  }
}
// When only the annotation changes, edit just that attribute. This keeps
// Markdown punctuation, manual line wrapping and trailing spaces intact.
function reviseNote(part,block){
  const idToNote=new Map();
  const signature=node=>JSON.stringify(node,(key,value)=>key==='note'?null:value);
  if(signature(JSON.parse(part.json))!==signature(block))return;
  for(const child of block.content||[]){
    const mark=annotation(child);
    if(mark)idToNote.set(mark.id,mark.note);
  }
  let raw=part.raw;
  const nodes=parser.parse(raw).children[0]?.children||[];
  for(const node of nodes.reverse()){
    if(node.type!=='html')continue;
    const attrs=readTag(node.value);
    if(!attrs||!idToNote.has(attrs.id)||idToNote.get(attrs.id)===attrs.note)continue;
    const tag=node.value.replace(/(\snote\s*=\s*)(?:"[^"]*"|'[^']*')/,(_,prefix)=>prefix+'"'+escape(idToNote.get(attrs.id))+'"');
    raw=raw.slice(0,node.position.start.offset)+tag+raw.slice(node.position.end.offset);
  }
  return raw;
}
function hasAnnotation(node){
  return !!annotation(node)||node.content?.some(hasAnnotation);
}

function serialize(block,post){
  if(block.type==='sourceBlock')return block.content?.[0]?.text||'';
  return toMarkdown(tree(block,post),options).replace(/\n$/,'');
}

// Store the normalized ProseMirror nodes from initial load. Splice unchanged
// blocks back verbatim, including custom MDX, code fences and whitespace.
export function baseline(state,doc) {
  state.initial=JSON.stringify(doc);
  for(const b of doc.content) if(b.attrs?.origin!=null)state.parts[b.attrs.origin].json=JSON.stringify(b);
  return state;
}
export function markdown(state,doc){
  if(JSON.stringify(doc)===state.initial)return state.source;
  const blocks=doc.content.slice();
  while(blocks.length>1 && blocks.at(-1).type==='paragraph' && !blocks.at(-1).content)blocks.pop();
  let prev=-2;
  const body=blocks.map((b,i)=>{
    const id=b.attrs?.origin,old=state.parts[id];
    const join=old && (i===0&&id===0||i>0&&prev+1===id) ? old.before : (i?'\n\n':'');
    prev=id??-2;
    if(old && old.json===JSON.stringify(b))return join+old.raw;
    if(old?.json && b.type==='paragraph' && old.raw.includes('<PersistentHudNote')){
      const updated=reviseNote(old,b);
      if(updated!=null)return join+updated;
    }
    return join+serialize(b,state.post);
  }).join('')+(state.parts.length?state.tail:'\n');
  if(!state.post)return body;
  const annotated=blocks.some(hasAnnotation);
  const imported=blocks.some(b=>b.type==='sourceBlock'&&/^import\s+PersistentHudNote\s+from\s/m.test(b.content?.[0]?.text||''));
  if(state.preamble && /\bPersistentHudNote\b/.test(body))return state.preamble+body;
  return annotated&&!imported ? importLine+'\n\n'+body : body;
}
