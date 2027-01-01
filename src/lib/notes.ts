import { getCollection } from 'astro:content';

export const notesUrl = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/notes/`;

export function noteTitle({data,body,id}: import('astro:content').CollectionEntry<'notes'>) {
  const words=(body || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/^[#>*\s]+/,'').split('\n')[0];
  return data.title || (words ? words.slice(0,60)+(words.length>60?'…':'') : 'Note '+id);
}

export async function getNotes() {
  const showDrafts = import.meta.env.DEV && process.env.NINI_SAVED_SITE !== '1';
  const entries = await getCollection('notes', ({ data }) => !data.draft || showDrafts);
  entries.sort((a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime()
    || b.id.localeCompare(a.id));

  const links = new Map(entries.map(entry =>
    [entry.id, { title: noteTitle(entry), url: `${notesUrl}${entry.id}/` }]));
  const replies = new Map<string, { title: string; url: string }[]>();

  for (const { id, data: { replyTo } } of entries) {
    if (!replyTo) continue;
    if (id === replyTo || !links.has(replyTo)) {
      throw new Error(`Note ${id} needs a different, published note for replyTo: ${replyTo}`);
    }
    if (!replies.has(replyTo)) replies.set(replyTo, []);
    replies.get(replyTo)!.push(links.get(id)!);
  }

  return entries.map(entry => ({
    entry, label: noteTitle(entry),
    url: links.get(entry.id)!.url,
    parent: entry.data.replyTo ? links.get(entry.data.replyTo) : undefined,
    replies: replies.get(entry.id) ?? [],
  }));
}

export type Note = Awaited<ReturnType<typeof getNotes>>[number];
