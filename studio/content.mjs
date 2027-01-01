import { aboutFile, aboutId } from './about.mjs';
import { parse } from 'yaml';
import { createHash } from 'node:crypto';
import { basename, extname } from 'node:path';

export const hash = value => createHash('sha256').update(value).digest('hex');
export const layout = '../../layouts/ArticleLayout.astro';
export const slugify = title => title.trim().replace(/[\s!"#$%&'()*+,\-./:;<=>?@\[\\\]^_`{|}~]+/g, '-').replace(/-+$/, '');
export const notes = 'src/notes', posts = 'src/pages/posts', local = '.nini-studio';
export const directories = { note: notes, post: posts, draft: local + '/drafts' };
export const ext = type => type === 'page' ? '.json' : type === 'note' ? '.md' : '.mdx';
export function check(ok, message) { if (!ok) throw new Error(message); }
export function leaf(value) {
  check(typeof value === 'string' && value === basename(value) && value.length <= 180 &&
    !/[\x00-\x1f<>:"/\\|?*]|[. ]$|^\.|^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(value) &&
    value.trim(), 'Invalid or missing file name.');
  return value;
}
export function identify(id) {
  if(id===aboutId)return {type:'page',name:'about',file:aboutFile};
  const [type, name, ...more] = id.split('/');
  check(!more.length && Object.hasOwn(directories, type), 'Unknown type.');
  leaf(name);
  if (type === 'note') check(/^\d+$/.test(name), 'Use a numeric note ID.');
  return { type, name, file: directories[type] + '/' + name + ext(type) };
}
export function unpack(raw) {
  const match = raw.match(/^(\uFEFF?---[ \t]*\r?\n)([\s\S]*?)(^---[ \t]*(?:\r?\n|$)(?:[ \t]*\r?\n)?)/m);
  check(match && !match.index, 'Invalid frontmatter.');
  const [,begin, header,end] = match;
  return { begin, header, end, meta:parse(header), body: raw.slice(match[0].length), nl: begin.includes('\r') ? '\r\n':'\n' };
}
const line = (key,value) => key + ': ' + (Array.isArray(value) ? '[' + value.map(x=>JSON.stringify(x)).join(', ') + ']' : JSON.stringify(value));

// Keep original quoting, newlines, unknown fields and the exact body when unchanged.
export function pack(original, meta, body, type) {
  const old = original ? unpack(original) : undefined;
  const nl = old?.nl || '\n';
  let header = old?.header || '';
  const fields = type === 'note' ? ['title','publishDate','draft','replyTo'] :
    ['title','description','publishDate','tags','layout'];
  for (const key of fields) {
    const value = key === 'layout' ? old?.meta.layout || layout : meta[key];
    if(key==='replyTo'&&!value&&old?.meta[key]==null) continue;
    if (JSON.stringify(value) === JSON.stringify(old?.meta[key])) continue;
    if (old && !(key in old.meta) && (!value || (key==='tags' && !value.length))) continue;
    const field = new RegExp('^' + key + ':[^\\r\\n]*(?:\\r?\\n(?:[ \\t]+[^\\r\\n]*\\r?\\n)*)?', 'm');
    const next = key === 'replyTo' && !value ? '' : line(key,value) + nl;
    if (field.test(header)) header = header.replace(field, () => next);
    else header += next;
  }
  const text = old && old.body.replace(/\r\n/g,'\n')===body.replace(/\r\n/g,'\n') ? old.body : body.replace(/\r?\n/g,nl);
  const result = (old?.begin || '---\n') + header + (old?.end || '---\n\n') + text;
  const verified = unpack(result).meta;
  for (const key of fields) {
    if (key !== 'layout' && JSON.stringify(verified[key] ?? null) !== JSON.stringify(meta[key] ?? null) &&
        (verified[key] || meta[key]) && !(key==='tags' && !meta.tags?.length))
      throw Error('Could not safely update ' + key + '. Check the frontmatter.');
  }
  return result;
}

export const isImage = name => /\.(?:png|jpg|jpeg|gif|avif|webp)$/i.test(name);
export const isVideo = name => /\.(?:mp4|webm|mov)$/i.test(name);
export const directory = (id, name) => id===aboutId ? 'public/images/about' : !isImage(name) ? 'public/files' :
  id.startsWith('note/') ? 'src/notes/images' : 'src/assets/' + identify(id).name;
export function uploadName(name) {
  const ext = extname(leaf(name)).toLowerCase();
  check(isImage(name)||isVideo(name)||/^\.(?:pdf|md|txt|zip|tar|gz|tgz|xz|7z|rar|csv|json|log|pcap|bin|mp3|wav|docx|xlsx|pptx)$/.test(ext), 'Unsupported file type.');
  return (name.slice(0,-ext.length).normalize('NFC').replace(/[^\p{L}\p{N}_.-]+/gu,'-')||'file') + ext;
}
