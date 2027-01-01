// Keep old frontmatter and bookmarked Archive links working after renames.
const aliases = new Map([
  ['Algorithm', 'Algorithms'],
  ['TodayILearn', 'TIL'],
  ['Records', 'Certifications'],
  ['Dev', 'Development'],
  ['OS', 'Operating Systems'],
  ['Reversing', 'Reverse Engineering'],
  ['VirtulBox', 'VirtualBox'],
]);

export function canonicalTopic(value: string) {
  const name = value.trim();
  return aliases.get(name) ?? name;
}

export function postTopics({tags = [], category}: {tags?: string[]; category?: string}) {
  const names = category ? [category, ...tags] : tags;
  return [...new Set(names.map(canonicalTopic).filter(Boolean))];
}
