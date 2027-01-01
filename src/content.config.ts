import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const notes = defineCollection({
  loader: glob({ base: './src/notes', pattern: '*.md' }),
  schema: z.object({
    title: z.string().trim().optional(),
    publishDate: z.coerce.date(),
    replyTo: z.coerce.string().optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { notes };
