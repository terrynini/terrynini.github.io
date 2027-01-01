import type { MDXInstance } from 'astro';
import { postTopics } from './topics';
type Meta={title:string; publishDate:string; description?:string; category?:string; tags?:string[]};
const modules=import.meta.glob<MDXInstance<Meta>>('../pages/posts/*.mdx',{eager:true});
const taipei=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'});
export const dateLabel=(date:Date|string)=>taipei.format(new Date(date));
export const cleanTitle=(title:string)=>title.replace(/^\d{4}::/,'').replace(/^IDA::A Trick for Debugging IDA Plugin$/, 'A Trick for Debugging an IDA Plugin')
  .replace(/VirtulBox/g,'VirtualBox').replace(/Javascript/g,'JavaScript').replace(/Webkit/g,'WebKit').replace(/::/g,' · ');
export function posts(){
  return Object.values(modules).map(({frontmatter:m,url})=>({
    title:cleanTitle(m.title), original:m.title, description:m.description?.trim(),
    url:url!.replace(/\/?$/,'/'), tags:postTopics(m),date:dateLabel(m.publishDate),ts:Date.parse(m.publishDate)
  })).sort((a,b)=>b.ts-a.ts||b.title.localeCompare(a.title));
}
export function topics(all=posts()){
  const counts = new Map<string, number>();
  for (const post of all) {
    for (const name of post.tags) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return Array.from(counts, ([name, count]) => ({name, count}))
    .sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
}
export const topicURL=(name:string)=>'/archive/?topic='+encodeURIComponent(name);
export function excerpt(body:string=''){
  return body.replace(/!\[.*?\]\(.*?\)/g,'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1')
    .replace(/[*#>`_]/g,'').trim().split('\n')[0].slice(0,160);
}
