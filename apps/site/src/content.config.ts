import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

/** The full text of each guide. File name = slug in src/data/resources.ts. */
export const collections = {
  guides: defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/guides' }) }),
};
