import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import pagefind from 'astro-pagefind';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkConceptLinks from './src/plugins/remark-concept-links.ts';

// rehype-katex only records a non-fatal vfile message when KaTeX fails (and renders an error span).
// Turn those messages into a hard build error with file and line information.
function rehypeKatexFailOnError() {
  return (_tree, file) => {
    const failures = file.messages.filter((m) => m.source === 'rehype-katex');
    if (failures.length > 0) {
      const f = failures[0];
      const where = f.line ? `:${f.line}:${f.column ?? 0}` : '';
      throw new Error(`KaTeX error in ${file.path ?? '(unknown file)'}${where}: ${f.cause?.message ?? f.reason}`);
    }
  };
}

const site = process.env.SITE_URL || 'https://jmh-chem.github.io';
const base = process.env.BASE_PATH || '/computer_science_study';

// https://astro.build/config
export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  markdown: {
    // MDX inherits this processor. remark-math / rehype-katex are unified plugins,
    // so the unified processor is required (the default processor does not run them).
    processor: unified({
      remarkPlugins: [remarkMath, remarkConceptLinks],
      // strict: KaTeX strict mode; rehypeKatexFailOnError makes any KaTeX error fail the build.
      rehypePlugins: [[rehypeKatex, { strict: true }], rehypeKatexFailOnError],
    }),
  },
  integrations: [mdx(), react(), pagefind()],
});
