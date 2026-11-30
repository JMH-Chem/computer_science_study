import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { VFile } from 'vfile';
import remarkConceptLinks, { type RemarkConceptLinksOptions } from '../src/plugins/remark-concept-links';
import { loadConceptIndexSync } from '../src/lib/concept-index';

const dataDir = 'tests/fixtures/links';
const BASE = '/computer_science_study';

async function render(md: string, opts: RemarkConceptLinksOptions = {}, path = 'src/content/concepts/sample.mdx'): Promise<string> {
  const file = new VFile({ path, value: md });
  const out = await unified()
    .use(remarkParse)
    .use(remarkMath)
    .use(remarkConceptLinks, { dataDir, base: BASE, ...opts })
    .use(remarkRehype)
    .use(rehypeStringify)
    .process(file);
  return String(out);
}

describe('remark-concept-links', () => {
  it('converts [[id]] into a concept link using the concept title', async () => {
    const html = await render('[[hartree-fock]]');
    expect(html).toBe(
      `<p><a href="${BASE}/concepts/hartree-fock/" class="concept-link" data-concept="hartree-fock" data-status="draft" data-level="3">하트리-폭 방법</a></p>`,
    );
  });

  it('uses the display text of [[id|text]]', async () => {
    const html = await render('[[hartree-fock|HF 방법]]');
    expect(html).toContain('>HF 방법</a>');
    expect(html).toContain('data-concept="hartree-fock"');
    expect(html).not.toContain('하트리-폭 방법');
  });

  it('converts several links in one paragraph and handles adjacent punctuation', async () => {
    const html = await render('먼저 [[eigenvalue-problem]], 그다음 ([[hartree-fock|HF]]). 끝: [[scf-procedure]]!');
    expect(html.match(/class="concept-link"/g)).toHaveLength(3);
    expect(html).toContain('</a>, 그다음 (<a');
    expect(html).toContain('</a>). 끝: <a');
    expect(html).toMatch(/SCF 절차<\/a>!<\/p>$/);
  });

  it('allows whitespace around the id and the label', async () => {
    const html = await render('[[ hartree-fock | HF ]] and [[  eigenvalue-problem  ]]');
    expect(html).toContain('data-concept="hartree-fock"');
    expect(html).toContain('>HF</a>');
    expect(html).toContain('>고유값 문제</a>');
  });

  it('does not convert inside code blocks, inline code, or math', async () => {
    const md = [
      '```',
      '[[hartree-fock]]',
      '```',
      '',
      '인라인 `[[hartree-fock]]` 코드와 수식 $[[hartree-fock]]$ 그리고',
      '',
      '$$',
      '[[hartree-fock]]',
      '$$',
    ].join('\n');
    const html = await render(md);
    expect(html).not.toContain('concept-link');
    expect(html).toContain('[[hartree-fock]]');
  });

  it('does not convert inside an existing link', async () => {
    const html = await render('[참고 [[hartree-fock]]](https://example.com)');
    expect(html).not.toContain('concept-link');
  });

  it('fails on an unknown id with file path, line and column', async () => {
    const md = '첫 줄\n\n둘째 줄 [[no-such-concept]] 끝';
    await expect(render(md, {}, 'src/content/concepts/foo.mdx')).rejects.toThrow(
      /src\/content\/concepts\/foo\.mdx:3:6 .*no-such-concept/,
    );
  });

  it('fails on an empty id', async () => {
    await expect(render('x [[ ]] y')).rejects.toThrow(/sample\.mdx:1:3/);
  });

  it('sets data-status to planned for concepts without MDX', async () => {
    const html = await render('[[scf-procedure]]');
    expect(html).toContain('data-status="planned"');
    expect(html).toContain('data-level="3"');
  });

  it('sets data-status published/draft from the MDX status', async () => {
    const html = await render('[[eigenvalue-problem]] [[hartree-fock]]');
    expect(html).toContain('data-concept="eigenvalue-problem" data-status="published" data-level="1"');
    expect(html).toContain('data-concept="hartree-fock" data-status="draft"');
  });

  it('applies the base path without duplicate slashes', async () => {
    expect(await render('[[hartree-fock]]', { base: '/' })).toContain('href="/concepts/hartree-fock/"');
    expect(await render('[[hartree-fock]]', { base: '/site/' })).toContain('href="/site/concepts/hartree-fock/"');
    expect(await render('[[hartree-fock]]', { base: '' })).toContain('href="/concepts/hartree-fock/"');
  });

  it('falls back to BASE_PATH, then the default base', async () => {
    const saved = process.env.BASE_PATH;
    try {
      process.env.BASE_PATH = '/from-env';
      expect(await render('[[hartree-fock]]', { base: undefined })).toContain('href="/from-env/concepts/hartree-fock/"');
      delete process.env.BASE_PATH;
      expect(await render('[[hartree-fock]]', { base: undefined })).toContain(`href="${BASE}/concepts/hartree-fock/"`);
    } finally {
      if (saved === undefined) delete process.env.BASE_PATH;
      else process.env.BASE_PATH = saved;
    }
  });

  it('accepts an explicit index option', async () => {
    const index = new Map([
      ['abc', { title: '가나다', titleEn: 'Abc', level: 2 as const, summary: 's', status: 'published' as const, tracks: ['math'] }],
    ]);
    const html = await render('[[abc]]', { index });
    expect(html).toContain('>가나다</a>');
  });
});

describe('concept-index', () => {
  it('merges curriculum and MDX (MDX wins, no MDX -> planned)', () => {
    const idx = loadConceptIndexSync({ dataDir });
    expect(idx.get('hartree-fock')?.status).toBe('draft');
    expect(idx.get('eigenvalue-problem')?.status).toBe('published');
    expect(idx.get('scf-procedure')?.status).toBe('planned');
    expect(idx.get('hartree-fock')?.summary).toBe('평균장 근사로 다전자 파동함수를 구하는 방법.');
  });

  it('returns an empty index when the data dir does not exist', () => {
    expect(loadConceptIndexSync({ dataDir: 'tests/fixtures/links/nonexistent' }).size).toBe(0);
  });
});
