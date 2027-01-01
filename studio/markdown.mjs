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
function convert(node,source,post) {
  const image=imageAttrs(source);
  if(image) return asImage(image.src,image.alt);
  try {
    if(node.type!=='code' && (post && /^(?:import|export)\s|[{}]/m.test(source) || /<(?!Image\s)[\/A-Za-z!]/.test(source)))throw Error('MDX');
    return from(node)[0];
  }catch{return {type:'sourceBlock',content:[txt(source)]};}
}
export function parseBody(input,post) {
  const source=input.replace(/\r\n/g,'\n');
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
  return {doc:{type:'doc',content},source,parts,tail:source.slice(end),post};
}
function tree(n,post) {
  const a=n.attrs||{},children=()=> (n.content||[]).map(ch=>tree(ch,post));
  switch(n.type) {
    case 'text': {
      let value={type:n.marks?.some(m=>m.type==='code')?'inlineCode':'text',value:n.text};
      for(const m of n.marks||[]) {
        if(m.type==='code')continue;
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
  return blocks.map((b,i)=>{
    const id=b.attrs?.origin,old=state.parts[id];
    const join=old && (i===0&&id===0||i>0&&prev+1===id) ? old.before : (i?'\n\n':'');
    prev=id??-2;
    return join+(old && old.json===JSON.stringify(b)?old.raw:serialize(b,state.post));
  }).join('')+(state.tail||'\n');
}
