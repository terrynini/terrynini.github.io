import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const title = process.argv.slice(2).join(' ').trim();

const now = new Date();
const id = Math.floor(now.getTime() / 1000);
const file = join('src', 'notes', `${id}.md`);
const template = `---
title: ${JSON.stringify(title)}
publishDate: "${now.toISOString()}"
draft: true
---

`;

mkdirSync(join('src', 'notes'), { recursive: true });
writeFileSync(file, template, { flag: 'wx' });
console.log(`Created ${file}. Write your note, then set draft: false to publish it.`);
