import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { conceptFrontmatterSchema, learningPathSchema } from './lib/curriculum';

/** Entry id = file name without extension (no slugging), so ids match §2-1 exactly. */
const idFromFile = ({ entry }: { entry: string }) => entry.replace(/\.[^./]+$/, '');

const concepts = defineCollection({
  loader: glob({ pattern: '*.mdx', base: './src/content/concepts', generateId: idFromFile }),
  schema: conceptFrontmatterSchema,
});

const paths = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/paths', generateId: idFromFile }),
  schema: learningPathSchema,
});

export const collections = { concepts, paths };
