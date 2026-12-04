// WP-112 browser crawl: visits the built site (dist/) with a real Chromium and reports
// console errors, failed requests, layout overflow and widget render failures.
// Usage: npm run build && node tests/e2e/crawl.mjs [--only pages,concepts,scf,huckel,map,search,glossary,theme,jssize,guide,dark3d,shots] [--no-shots]
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { cpus } from 'node:os';
import { startServer, BASE } from './serve.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const SHOTS = join(HERE, 'screenshots');
const require = createRequire(import.meta.url);

// ---------- Playwright and YAML resolution (no installs) ----------
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node-tools/node_modules/playwright'));
}
const { parse: parseYaml } = require('yaml');

// ---------- CLI ----------
const argv = process.argv.slice(2);
const ALL = ['pages', 'concepts', 'scf', 'huckel', 'map', 'search', 'glossary', 'theme', 'jssize', 'guide', 'dark3d', 'shots'];
const onlyIdx = argv.indexOf('--only');
const only = onlyIdx >= 0 ? (argv[onlyIdx + 1] ?? '').split(',').filter(Boolean) : ALL;
const unknown = only.filter((n) => !ALL.includes(n));
if (unknown.length) {
  console.error(`unknown --only name(s): ${unknown.join(', ')} (choose from ${ALL.join(', ')})`);
  process.exit(2);
}
const noShots = argv.includes('--no-shots');
const wants = (n) => only.includes(n);
mkdirSync(SHOTS, { recursive: true });

// ---------- Site data ----------
const published = readdirSync(join(ROOT, 'src/content/concepts'))
  .filter((f) => f.endsWith('.mdx'))
  .map((f) => f.replace(/\.mdx$/, ''))
  .sort();
const curriculum = parseYaml(readFileSync(join(ROOT, 'src/data/curriculum.yaml'), 'utf8'));
const trackIds = curriculum.tracks.map((t) => t.id);
const levelNums = curriculum.levels.map((l) => l.level);
const pathIds = readdirSync(join(ROOT, 'src/content/paths'))
  .filter((f) => f.endsWith('.yaml'))
  .map((f) => f.replace(/\.yaml$/, ''))
  .sort();
const plannedAll = curriculum.concepts.map((c) => c.id).filter((id) => !published.includes(id)).sort();
const plannedSample = Array.from({ length: 10 }, (_, i) => plannedAll[Math.floor((i * (plannedAll.length - 1)) / 9)]);
const PIB = 'particle-in-a-box';
const HUCKEL = 'huckel-theory';
const SCF = 'scf-procedure';

// ---------- Reporting ----------
const lines = []; // { order, status, name, detail }
const order = (s) => ALL.indexOf(s);
function rec(section, status, name, detail = '') {
  lines.push({ section, status, name, detail, seq: lines.length });
  console.error(`  [${section}] ${status} ${name}${detail ? ' — ' + detail : ''}`);
}
const pass = (s, n, d) => rec(s, 'PASS', n, d);
const fail = (s, n, d) => rec(s, 'FAIL', n, d);
const skip = (s, n, d) => rec(s, 'SKIP', n, d);
const info = (s, n, d) => rec(s, 'INFO', n, d);
const check = (s, n, ok, d = '') => (ok ? pass(s, n, d) : fail(s, n, d));

// ---------- Helpers ----------
/** Parallel browser contexts per pooled section: CPU count, clamped to 4-6 (override: CRAWL_WORKERS). */
const WORKERS = Number(process.env.CRAWL_WORKERS) || Math.min(6, Math.max(4, cpus().length));

/** Run `fn(item, index)` over `items` with at most `n` in flight; results keep the input order. */
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      for (;;) {
        const i = next++;
        if (i >= items.length) return;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let origin = '';
const url = (p) => `${origin}${BASE}/${p.replace(/^\//, '')}`;
const PROXY = process.env.HTTPS_PROXY || process.env.https_proxy || '';

function attach(page) {
  const log = { console: [], pageerrors: [], badRequests: [], failed: [] };
  page.on('console', (m) => {
    if (m.type() === 'error') log.console.push(m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => log.pageerrors.push(String(e.message).slice(0, 200)));
  page.on('response', (r) => {
    if (r.status() >= 400) log.badRequests.push(`${r.status()} ${r.url()}`);
  });
  page.on('requestfailed', (r) => log.failed.push(`${r.failure()?.errorText ?? 'failed'} ${r.url()}`));
  return log;
}

/** Scroll slowly to the bottom (fires client:visible), then back to top. */
async function scrollThrough(page, step = 0.7, delay = 200) {
  await page.evaluate(
    async ({ step, delay }) => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      let y = 0;
      for (let i = 0; i < 200; i++) {
        window.scrollTo(0, y);
        await wait(delay);
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (y >= max) break;
        y = Math.min(y + window.innerHeight * step, max);
      }
      await wait(600);
    },
    { step, delay },
  );
}
const toTop = (page) => page.evaluate(() => window.scrollTo(0, 0));

async function newPage(browser, { width = 1280, height = 900, dsf = 1, dark = false, extra = {} } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dsf,
    colorScheme: dark ? 'dark' : 'light',
    ...extra,
  });
  if (dark) await ctx.addInitScript(() => { try { localStorage.setItem('cca:theme', 'dark'); } catch { /* ignore */ } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  return { ctx, page, log: attach(page) };
}

/** Wait until the Astro island that contains `locator` has hydrated (no `ssr` attribute left). */
async function hydrated(locator, timeout = 30_000) {
  await locator.evaluate(
    (el, t) =>
      new Promise((resolve, reject) => {
        const isl = el.closest('astro-island');
        const t0 = Date.now();
        const tick = () => {
          if (!isl || !isl.hasAttribute('ssr')) resolve(true);
          else if (Date.now() - t0 > t) reject(new Error('island did not hydrate'));
          else setTimeout(tick, 100);
        };
        tick();
      }),
    timeout,
  );
}

/**
 * A widget counts as rendered when its .viz-frame holds a canvas or svg, or when the frame declares
 * data-viz-kind="html" (drawn with HTML controls only, e.g. JacobsLadder) and, after hydration, has at least one
 * enabled control and enough body text. Source text so it can run inside the page (waitForFunction / evaluate).
 */
const FRAME_RENDERED_SRC = `(f) => {
  if (f.querySelector('canvas, svg')) return true;
  if (f.getAttribute('data-viz-kind') !== 'html') return false;
  const isl = f.closest('astro-island');
  if (isl && isl.hasAttribute('ssr')) return false;
  const controls = f.querySelectorAll('input:not([disabled]), select:not([disabled]), button:not([disabled]), textarea:not([disabled])').length;
  const text = (f.innerText || '').replace(/\\s+/g, '').length;
  return controls >= 1 && text >= 200;
}`;

/** Wait until every .viz-frame inside .prose is rendered (see FRAME_RENDERED_SRC). Returns titles of frames that never rendered. */
async function waitWidgets(page, timeout = 60_000) {
  // A page with no .viz-frame has nothing to wait for (frames are server-rendered); the result is the same empty list.
  if ((await page.locator('.prose .viz-frame').count()) === 0) return [];
  try {
    await page.waitForFunction(
      `(() => { const ok = ${FRAME_RENDERED_SRC}; const frames = [...document.querySelectorAll('.prose .viz-frame')]; return frames.length > 0 && frames.every(ok); })()`,
      null,
      { timeout },
    );
  } catch {
    /* fall through to report */
  }
  return page.evaluate(
    `(() => { const ok = ${FRAME_RENDERED_SRC}; return [...document.querySelectorAll('.prose .viz-frame')].filter((f) => !ok(f)).map((f) => f.querySelector('.viz-title')?.textContent ?? '(untitled)'); })()`,
  );
}

/** Full-page screenshot after slow scroll; limits device pixels so Chromium does not truncate tall pages. */
async function fullShot(page, file) {
  await scrollThrough(page, 0.6, 350);
  await toTop(page);
  await sleep(1500);
  await page.screenshot({ path: join(SHOTS, file), fullPage: true });
}

// ---------- a/b. page crawl ----------
async function sectionPages(browser) {
  const S = 'pages';
  const paths = [
    '', 'concepts/', 'map/', 'glossary/', 'search/', 'about/', 'tracks/', 'levels/',
    'paths/', ...pathIds.map((p) => `paths/${p}/`), 'placement/', 'progress/', 'guide/', 'guide/conventions/', 'guide/method-selection/',
    ...trackIds.map((t) => `tracks/${t}/`),
    ...levelNums.map((l) => `levels/${l}/`),
    ...published.map((c) => `concepts/${c}/`),
    ...plannedSample.map((c) => `concepts/${c}/`),
  ];
  const jobs = [];
  for (const p of paths) for (const w of [1280, 390]) jobs.push({ p, w });
  const results = await pool(jobs, WORKERS, async ({ p, w }) => {
    const { ctx, page, log } = await newPage(browser, { width: w, height: w === 390 ? 844 : 900 });
    const problems = [];
    try {
      const resp = await page.goto(url(p), { waitUntil: 'load' });
      if (!resp || resp.status() !== 200) problems.push(`HTTP ${resp?.status()}`);
      await scrollThrough(page, 0.8, 120);
      await sleep(800);
      const dom = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        h1: document.querySelectorAll('h1').length,
        broken: [...document.images].filter((im) => im.complete && im.naturalWidth === 0 && im.currentSrc).map((im) => im.currentSrc),
      }));
      if (dom.overflow > 1) problems.push(`horizontal scroll +${dom.overflow}px`);
      if (dom.h1 < 1) problems.push('no h1');
      if (dom.broken.length) problems.push(`broken images: ${dom.broken.slice(0, 3).join(', ')}`);
      if (log.console.length) problems.push(`console errors: ${log.console.slice(0, 2).join(' | ')}`);
      if (log.pageerrors.length) problems.push(`pageerror: ${log.pageerrors.slice(0, 2).join(' | ')}`);
      if (log.badRequests.length) problems.push(`bad responses: ${log.badRequests.slice(0, 3).join(', ')}`);
      if (log.failed.length) problems.push(`failed requests: ${log.failed.slice(0, 3).join(', ')}`);
    } catch (e) {
      problems.push(`exception: ${String(e.message).split('\n')[0]}`);
    } finally {
      await ctx.close();
    }
    return { name: `page /${p} @${w}`, problems };
  });
  for (const r of results) check(S, r.name, r.problems.length === 0, r.problems.join('; '));
}

// ---------- c. published concept extras ----------
async function sectionConcepts(browser) {
  const S = 'concepts';
  // Each concept runs in its own context; results are buffered and recorded in concept order afterwards.
  const per = await pool(published, WORKERS, async (id) => {
    const tag = `[${id}]`;
    const out = [];
    const chk = (name, ok, d = '') => out.push([ok ? 'PASS' : 'FAIL', name, d]);
    const bad_ = (name, d = '') => out.push(['FAIL', name, d]);
    let hasFrame = false;
    let hasRunner = false;
    const { ctx, page, log } = await newPage(browser);
    try {
      await page.goto(url(`concepts/${id}/`), { waitUntil: 'load' });
      await scrollThrough(page, 0.5, 400);
      const missing = await waitWidgets(page);
      const frameCount = await page.locator('.prose .viz-frame').count();
      hasFrame = frameCount > 0;
      hasRunner = (await page.locator('.prose section.pyrunner').count()) > 0;
      chk(`${tag} widgets render (canvas/svg, or html-only widget with controls and text)`, missing.length === 0, `${frameCount} .viz-frame${missing.length ? `, empty: ${missing.join(', ')}` : ''}`);

      // local graph canvas
      let lg = false;
      try {
        await page.locator('.lg-canvas canvas').first().waitFor({ state: 'attached', timeout: 20_000 });
        lg = true;
      } catch { /* reported below */ }
      chk(`${tag} local graph canvas`, lg);

      const kx = await page.locator('.katex-error').count();
      chk(`${tag} no .katex-error`, kx === 0, `${kx} found`);

      const links = await page.evaluate(() => [...new Set([...document.querySelectorAll('a.concept-link')].map((a) => a.href))]);
      const bad = [];
      for (const h of links) {
        const r = await ctx.request.get(h.split('#')[0]);
        if (r.status() !== 200) bad.push(`${r.status()} ${h}`);
      }
      chk(`${tag} wikilinks all 200`, links.length > 0 && bad.length === 0, `${links.length} links${bad.length ? `, bad: ${bad.slice(0, 3).join(', ')}` : ''}`);

      // Deeper
      const deeper = page.locator('details.deeper').first();
      if ((await deeper.count()) === 0) {
        bad_(`${tag} Deeper opens on click`, 'no details.deeper found');
      } else {
        await deeper.scrollIntoViewIfNeeded();
        const before = await deeper.evaluate((d) => d.open);
        await deeper.locator('summary').click();
        const after = await deeper.evaluate((d) => d.open);
        chk(`${tag} Deeper opens on click`, !before && after, `before=${before} after=${after}`);
      }

      // Quiz
      const quiz = page.locator('section.quiz').first();
      if ((await quiz.count()) === 0) {
        bad_(`${tag} Quiz select → check → result`, 'no section.quiz found');
      } else {
        await quiz.scrollIntoViewIfNeeded();
        await hydrated(quiz);
        await quiz.locator('.quiz__option label').first().click();
        await quiz.getByRole('button', { name: '확인' }).click();
        let verdict = '';
        try {
          verdict = (await quiz.locator('.quiz__verdict').first().innerText({ timeout: 5000 })).trim();
        } catch { /* empty */ }
        chk(`${tag} Quiz select → check → result`, /정답입니다|오답입니다/.test(verdict), `result: "${verdict}"`);
      }

      await sleep(300);
      const noise = [...log.console, ...log.pageerrors];
      chk(`${tag} no console/page errors during interactions`, noise.length === 0, noise.slice(0, 2).join(' | '));
    } catch (e) {
      bad_(`${tag} exception`, String(e.message).split('\n')[0]);
    } finally {
      await ctx.close();
    }
    return { id, out, hasFrame, hasRunner };
  });
  for (const r of per) for (const [st, name, d] of r.out) rec(S, st, name, d);
  // Pages that have neither an interactive widget nor a PyRunner (informational; not graded).
  const plain = per.filter((r) => !r.hasFrame && !r.hasRunner).map((r) => r.id);
  info(S, 'published concepts with neither a widget (.viz-frame) nor a PyRunner', plain.length ? `${plain.length}: ${plain.join(', ')}` : 'none');
}

// ---------- d. scf PyRunner ----------
async function sectionScf(browser) {
  const S = 'scf';
  const { ctx, page } = await newPage(browser, { dsf: noShots ? 1 : 2, extra: PROXY ? { ignoreHTTPSErrors: false } : {} });
  try {
    await page.goto(url(`concepts/${SCF}/`), { waitUntil: 'load' });
    // CDN reachability probe from inside the browser.
    const reach = await page.evaluate(async () => {
      try {
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 10_000);
        const r = await fetch('https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide-lock.json', { method: 'HEAD', signal: c.signal });
        clearTimeout(t);
        return r.ok ? 'ok' : `HTTP ${r.status}`;
      } catch (e) {
        return String(e.message ?? e);
      }
    });
    if (reach !== 'ok') {
      skip(S, 'first PyRunner prints E_total = -2.8606587171', `Pyodide CDN (cdn.jsdelivr.net) unreachable from the browser: ${reach}`);
      return;
    }
    const runner = page.locator('section.pyrunner').first();
    await runner.scrollIntoViewIfNeeded();
    await runner.getByRole('button', { name: '실행' }).click();
    const t0 = Date.now();
    let text = '';
    try {
      await page.waitForFunction(
        () => (document.querySelector('section.pyrunner [data-testid="pyrunner-output"]')?.textContent ?? '').includes('E_total = -2.8606587171'),
        null,
        { timeout: 90_000 },
      );
      text = await runner.getByTestId('pyrunner-output').innerText();
    } catch {
      text = await runner.getByTestId('pyrunner-output').innerText().catch(() => '');
    }
    const ok = text.includes('E_total = -2.8606587171');
    check(S, 'first PyRunner prints E_total = -2.8606587171', ok, ok ? `${((Date.now() - t0) / 1000).toFixed(1)}s` : `output tail: ${text.slice(-200).replace(/\n/g, ' / ')}`);
    if (ok && !noShots) {
      await runner.scrollIntoViewIfNeeded();
      await sleep(500);
      await runner.screenshot({ path: join(SHOTS, 'concept-scf-pyrunner.png') });
    }
  } catch (e) {
    fail(S, 'first PyRunner prints E_total = -2.8606587171', String(e.message).split('\n')[0]);
  } finally {
    await ctx.close();
  }
}

// ---------- e. huckel ----------
async function sectionHuckel(browser) {
  const S = 'huckel';
  const { ctx, page, log } = await newPage(browser, { dsf: noShots ? 1 : 2 });
  try {
    await page.goto(url(`concepts/${HUCKEL}/`), { waitUntil: 'load' });
    const frame = page.locator('.viz-frame', { has: page.locator('.viz-title', { hasText: '휘켈 분자 오비탈 풀이기' }) }).first();
    await frame.scrollIntoViewIfNeeded();
    await frame.locator('svg.viz-svg').first().waitFor({ state: 'attached', timeout: 30_000 });
    await hydrated(frame);
    const molSel = frame.locator('select').first();
    const benzene = await molSel.evaluate((s) => [...s.options].find((o) => /벤젠|benzene/i.test(o.textContent))?.value ?? null);
    if (!benzene) {
      fail(S, 'benzene option exists in HuckelSolver', 'no 벤젠 option');
      return;
    }
    await molSel.selectOption(benzene);
    const readout = frame.locator('dl.viz-readout');
    await sleep(300);
    const rt = await readout.innerText();
    check(S, 'benzene shows "2.000" in readout', rt.includes('2.000'), rt.replace(/\s+/g, ' ').slice(0, 120));

    // Click level lines in the energy-level SVG and watch the radio selection follow.
    const levelSvg = frame.locator('svg.viz-svg').first();
    const groups = levelSvg.locator('g[style*="cursor"]');
    const n = await groups.count();
    const selected = async () => frame.locator('fieldset.viz-toggle input:checked').evaluate((i) => i.closest('label').textContent.trim().split(/\s/)[0]);
    const initial = await selected();
    const seen = [];
    let allOk = n === 6;
    for (const k of [3, 1, 5, 0, 4, 2]) {
      if (k >= n) { allOk = false; continue; }
      await groups.nth(k).click({ position: undefined });
      await sleep(80);
      const got = await selected();
      seen.push(`${k + 1}→${got}`);
      if (got !== `ψ${k + 1}`) allOk = false;
    }
    check(S, 'clicking level-diagram lines changes MO selection', allOk, `groups=${n}, initial=${initial}, clicks: ${seen.join(' ')}`);

    // Negative-phase (dashed/orange) circles for ψ2…ψ6.
    const phase = [];
    for (let k = 1; k < 6 && k < n; k++) {
      await groups.nth(k).click();
      await sleep(60);
      const neg = await frame.locator('svg.viz-svg').nth(1).locator('circle[stroke-dasharray]').count();
      const orange = await frame.locator('svg.viz-svg').nth(1).locator('circle[fill="var(--track-simulation)"]').count();
      phase.push({ k: k + 1, neg, orange });
    }
    check(S, 'benzene ψ2–ψ6 show negative-phase dashed/orange circles', phase.length === 5 && phase.every((p) => p.neg > 0 && p.orange > 0), phase.map((p) => `ψ${p.k}:${p.neg}`).join(' '));

    // MOViewer region (3D) screenshot.
    const mo = page.locator('.viz-frame', { has: page.locator('.mol3d-canvas') }).first();
    await mo.scrollIntoViewIfNeeded();
    let moCanvas = false;
    try {
      await mo.locator('canvas').first().waitFor({ state: 'attached', timeout: 60_000 });
      moCanvas = true;
    } catch { /* reported */ }
    check(S, 'MOViewer renders a canvas', moCanvas);
    if (!noShots && moCanvas) {
      // Pick π2 (a node-bearing, clearly two-signed orbital) is not required; default is the benzene π3 isosurface.
      await sleep(6000);
      await mo.scrollIntoViewIfNeeded();
      await mo.screenshot({ path: join(SHOTS, 'concept-huckel-mo.png') });
    }
    const noise = [...log.console, ...log.pageerrors];
    check(S, 'no console/page errors during huckel interactions', noise.length === 0, noise.slice(0, 2).join(' | '));
  } catch (e) {
    fail(S, 'huckel exception', String(e.message).split('\n')[0]);
  } finally {
    await ctx.close();
  }
}

// ---------- f. map ----------
async function sectionMap(browser) {
  const S = 'map';
  // desktop
  {
    const { ctx, page, log } = await newPage(browser, { dsf: noShots ? 1 : 2 });
    try {
      await page.goto(url('map/'), { waitUntil: 'load' });
      let canvas = false;
      try {
        await page.locator('.cg-canvas canvas').first().waitFor({ state: 'attached', timeout: 60_000 });
        canvas = true;
      } catch { /* reported */ }
      check(S, 'map graph canvas renders (1280)', canvas);
      let laidOut = false;
      try {
        await page.waitForSelector('.cg-root[data-layout-ms]', { timeout: 60_000 });
        laidOut = true;
      } catch { /* reported */ }
      check(S, 'map layout completes (1280)', laidOut, laidOut ? `${await page.locator('.cg-root').getAttribute('data-layout-ms')} ms` : 'data-layout-ms never set');
      await sleep(1500);
      if (!noShots) await page.screenshot({ path: join(SHOTS, 'map-1280-light.png') });
      const q = page.locator('#cg-q');
      await q.fill('하트리');
      await q.press('Enter');
      let title = '';
      try {
        await page.waitForFunction(() => /하트리–폭/.test(document.querySelector('.cg-panel h2')?.textContent ?? ''), null, { timeout: 15_000 });
      } catch { /* reported */ }
      title = (await page.locator('.cg-panel h2').first().innerText().catch(() => '')).trim();
      check(S, 'search "하트리" + Enter selects 하트리–폭', title.includes('하트리–폭'), `panel title: "${title}"`);
      await sleep(1200);
      if (!noShots) await page.screenshot({ path: join(SHOTS, 'map-1280-selected.png') });
      const noise = [...log.console, ...log.pageerrors];
      check(S, 'no console/page errors on map (1280)', noise.length === 0, noise.slice(0, 2).join(' | '));
    } catch (e) {
      fail(S, 'map 1280 exception', String(e.message).split('\n')[0]);
    } finally {
      await ctx.close();
    }
  }
  // mobile
  {
    const { ctx, page } = await newPage(browser, { width: 390, height: 844, dsf: noShots ? 1 : 2 });
    const reqs = [];
    page.on('request', (r) => reqs.push(r.url()));
    try {
      await page.goto(url('map/'), { waitUntil: 'load' });
      await sleep(2500);
      const gm = await page.locator('.gm').first().isVisible();
      const gate = await page.getByRole('button', { name: '그래프로 보기' }).isVisible();
      const heavy = reqs.filter((u) => /cytoscape|fcose|cose-base|layout-base|graph\.json/i.test(u));
      check(S, 'map 390: GridMap visible', gm);
      check(S, 'map 390: "그래프로 보기" gate shown, no canvas yet', gate && (await page.locator('.cg-canvas canvas').count()) === 0);
      check(S, 'map 390: 0 cytoscape/graph requests before button', heavy.length === 0, heavy.length ? heavy.slice(0, 3).join(', ') : `${reqs.length} requests total`);
      if (!noShots) await page.screenshot({ path: join(SHOTS, 'map-390.png'), fullPage: true });
      await page.getByRole('button', { name: '그래프로 보기' }).click();
      let ok = false;
      try {
        await page.locator('.cg-canvas canvas').first().waitFor({ state: 'attached', timeout: 60_000 });
        ok = true;
      } catch { /* reported */ }
      check(S, 'map 390: graph renders after pressing button', ok);
    } catch (e) {
      fail(S, 'map 390 exception', String(e.message).split('\n')[0]);
    } finally {
      await ctx.close();
    }
  }
}

// ---------- g. search ----------
async function sectionSearch(browser) {
  const S = 'search';
  const cases = [
    ['하트리', 'hartree-fock'],
    ['HF', 'hartree-fock'],
    ['밀도범함수', 'density-functional-theory'],
    ['SCF', 'scf-procedure'],
    ['상자', 'particle-in-a-box'],
  ];
  const { ctx, page } = await newPage(browser);
  try {
    for (const [q, expect, isInfo] of [...cases, ['DFT', 'density-functional-theory', true]]) {
      await page.goto(url(`search/?q=${encodeURIComponent(q)}`), { waitUntil: 'load' });
      try {
        await page.waitForFunction(() => /개 결과|검색 결과가 없습니다|불러오지 못했습니다/.test(document.getElementById('s-status')?.textContent ?? ''), null, { timeout: 20_000 });
      } catch { /* evaluated below */ }
      const status = (await page.locator('#s-status').innerText()).trim();
      const hrefs = await page.locator('a.search-hit').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      const has = hrefs.some((h) => h.includes(`/concepts/${expect}/`));
      const mode = await page.locator('#search-root').getAttribute('data-mode');
      const detail = `${status}; mode=${mode}; ${has ? 'contains' : 'missing'} ${expect}; top: ${hrefs.slice(0, 3).map((h) => h.split('/').filter(Boolean).pop()).join(', ')}`;
      if (isInfo) info(S, `"${q}" → ${expect} (informational)`, detail);
      else check(S, `"${q}" has ≥1 result including ${expect}`, hrefs.length >= 1 && has, detail);
    }
  } catch (e) {
    fail(S, 'search exception', String(e.message).split('\n')[0]);
  } finally {
    await ctx.close();
  }
}

// ---------- h. glossary ----------
async function sectionGlossary(browser) {
  const S = 'glossary';
  const { ctx, page } = await newPage(browser);
  try {
    await page.goto(url('glossary/'), { waitUntil: 'load' });
    const visible = () => page.evaluate(() => [...document.querySelectorAll('.gl-mode:not([hidden]) .gl-term')].filter((t) => !t.hidden && !t.closest('[hidden]')).length);
    const before = await visible();
    await page.locator('#gl-q').fill('오비탈');
    await sleep(300);
    const after = await visible();
    check(S, 'filter "오비탈" reduces visible terms to ≥1', after >= 1 && after < before, `${before} → ${after}`);
  } catch (e) {
    fail(S, 'glossary exception', String(e.message).split('\n')[0]);
  } finally {
    await ctx.close();
  }
}

// ---------- i. theme ----------
async function sectionTheme(browser) {
  const S = 'theme';
  const { ctx, page } = await newPage(browser);
  try {
    await page.goto(url(''), { waitUntil: 'load' });
    const start = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await page.locator('#theme-toggle').click();
    const now = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    check(S, 'toggle sets html[data-theme="dark"]', now === 'dark', `before=${start} after=${now}`);
    await page.reload({ waitUntil: 'load' });
    const kept = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    check(S, 'dark theme persists after reload', kept === 'dark', `after reload=${kept}`);
  } catch (e) {
    fail(S, 'theme exception', String(e.message).split('\n')[0]);
  } finally {
    await ctx.close();
  }
}

// ---------- j. initial JS size ----------
async function sectionJsSize(browser) {
  const S = 'jssize';
  const BUDGET = 200;
  const gz = async (list) => {
    let total = 0;
    for (const r of list) {
      const body = await r.body().catch(() => Buffer.alloc(0));
      const enc = r.headers()['content-encoding'];
      total += enc ? Number(r.headers()['content-length'] ?? body.length) : gzipSync(body).length;
    }
    return total / 1024;
  };
  const per = await pool(published, WORKERS, async (id) => {
    const out = [];
    const { ctx, page } = await newPage(browser);
    const atLoad = [];
    const later = [];
    let loaded = false;
    page.on('response', (r) => {
      if (!/\.m?js$/.test(new URL(r.url()).pathname) || !r.url().startsWith(origin)) return;
      (loaded ? later : atLoad).push(r);
    });
    page.on('load', () => { loaded = true; });
    try {
      await page.goto(url(`concepts/${id}/`), { waitUntil: 'load' });
      const kbLoad = await gz(atLoad);
      out.push(['INFO', `[${id}] JS received by load event (before scroll/interaction)`, `${atLoad.length} files, ${kbLoad.toFixed(1)} KB gzip (${kbLoad <= BUDGET ? 'within' : 'OVER'} ${BUDGET} KB budget)`]);
      await scrollThrough(page, 0.5, 300);
      await waitWidgets(page);
      await sleep(1500);
      const all = [...atLoad, ...later];
      const kbAll = await gz(all);
      out.push(['INFO', `[${id}] JS after full scroll (every island hydrated, lazy 3Dmol/cytoscape/uPlot included)`, `${all.length} files, ${kbAll.toFixed(1)} KB gzip (${kbAll <= BUDGET ? 'within' : 'OVER'} ${BUDGET} KB budget)`]);
    } catch (e) {
      out.push(['FAIL', `[${id}] js size exception`, String(e.message).split('\n')[0]]);
    } finally {
      await ctx.close();
    }
    return out;
  });
  for (const out of per) for (const [st, name, d] of out) rec(S, st, name, d);
}

// ---------- k. method selection guide ----------
async function sectionGuide(browser) {
  const S = 'guide';
  const { ctx, page, log } = await newPage(browser);
  try {
    await page.goto(url('guide/method-selection/'), { waitUntil: 'load' });
    await page.waitForSelector('.mg[data-ready]', { timeout: 30_000 });
    const title = async () => (await page.locator('.mg-card[data-variant="primary"] .mg-card__title').first().innerText()).trim();
    const first = await title();
    // Change one answer at a time (every option of every question) until the primary recommendation changes.
    const radios = page.locator('.mg-q input[type="radio"]');
    const n = await radios.count();
    let changed = null;
    for (let i = 0; i < n && !changed; i++) {
      await page.getByRole('button', { name: '처음부터 다시' }).click();
      const base = await title();
      const r = radios.nth(i);
      if (await r.isChecked()) continue;
      await r.check({ force: true });
      await sleep(150);
      const now = await title();
      if (now !== base) changed = `${base} → ${now}`;
    }
    check(S, 'method guide: primary recommendation present', first.length > 0, `"${first}"`);
    check(S, 'method guide: changing an answer changes the recommendation', !!changed, changed ?? `no change over ${n} options`);
    const noise = [...log.console, ...log.pageerrors];
    check(S, 'method guide: no console/page errors', noise.length === 0, noise.slice(0, 2).join(' | '));
  } catch (e) {
    fail(S, 'method guide exception', String(e.message).split('\n')[0]);
  } finally {
    await ctx.close();
  }
}

// ---------- l. 3D viewers and Plotly follow the theme ----------
/** Mean luminance (0-1) of the top-left corner of an element, read from a real screenshot (works for WebGL canvases). */
async function cornerLuma(page, locator) {
  const buf = await locator.screenshot({ timeout: 15_000 });
  return page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = document.createElement('canvas');
    c.width = 12; c.height = 12;
    const g = c.getContext('2d');
    g.drawImage(bmp, 4, 4, 12, 12, 0, 0, 12, 12);
    const d = g.getImageData(0, 0, 12, 12).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    return sum / (d.length / 4);
  }, buf.toString('base64'));
}

async function sectionDark3d(browser) {
  const S = 'dark3d';
  // [concept, element selector, widget]. 3D viewers draw on a WebGL canvas (3Dmol); PES3D is a Plotly plot.
  const cases = [
    ['huckel-theory', '.mol3d-canvas', 'MOViewer'],
    ['hydrogen-atom', '.mol3d-canvas', 'OrbitalViewer'],
    ['molecular-symmetry', '.mol3d-canvas', 'SymmetryViewer'],
    ['vibrational-analysis', '.mol3d-canvas', 'NormalModeViewer'],
    ['potential-energy-surface', '.pes3d-plot', 'PES3D (Plotly)'],
  ].filter(([id]) => published.includes(id));
  await pool(cases, Math.min(WORKERS, 3), async ([id, sel, name]) => {
    const tag = `[${id}] ${name}`;
    const { ctx, page, log } = await newPage(browser);
    try {
      await page.goto(url(`concepts/${id}/`), { waitUntil: 'load' });
      const el = page.locator(sel).first();
      await el.scrollIntoViewIfNeeded();
      await el.locator(sel === '.pes3d-plot' ? '.main-svg, canvas' : 'canvas').first().waitFor({ state: 'attached', timeout: 60_000 });
      await sleep(2500);
      const light = await cornerLuma(page, el);
      const plotlyText = () =>
        page.evaluate(() => {
          // Plotly draws the 3D axis labels in WebGL, so read the colour it was configured with (layout), not the DOM.
          const gd = document.querySelector('.js-plotly-plot');
          const l = gd && gd._fullLayout;
          const c = (l && ((l.scene && l.scene.xaxis && l.scene.xaxis.tickfont && l.scene.xaxis.tickfont.color) || (l.font && l.font.color))) || '';
          const probe = document.createElement('span');
          probe.style.color = c;
          document.body.appendChild(probe);
          const m = (getComputedStyle(probe).color.match(/\d+/g) || [0, 0, 0]).map(Number);
          probe.remove();
          return { c, luma: (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 };
        });
      const lightText = sel === '.pes3d-plot' ? await plotlyText() : null;
      await page.locator('#theme-toggle').click(); // live switch: the viewer must follow without a reload
      await sleep(2500);
      await el.scrollIntoViewIfNeeded();
      const dark = await cornerLuma(page, el);
      const darkText = sel === '.pes3d-plot' ? await plotlyText() : null;
      const ok = light > 0.8 && dark < 0.3;
      let detail = `corner luminance light=${light.toFixed(2)} dark=${dark.toFixed(2)}`;
      let textOk = true;
      if (sel === '.pes3d-plot') {
        textOk = !!lightText && !!darkText && lightText.luma < 0.5 && darkText.luma > 0.5;
        detail += `; axis text colour light=${lightText?.c} dark=${darkText?.c}`;
      }
      check(S, `${tag} background${sel === '.pes3d-plot' ? ' and text' : ''} follow the theme (live toggle)`, ok && textOk, detail);
      const noise = [...log.console, ...log.pageerrors];
      if (noise.length) fail(S, `${tag} console errors during theme switch`, noise.slice(0, 2).join(' | '));
    } catch (e) {
      fail(S, `${tag} exception`, String(e.message).split('\n')[0]);
    } finally {
      await ctx.close();
    }
  });
}

// ---------- 3. remaining screenshots ----------
async function sectionShots(browser) {
  const S = 'shots';
  if (noShots) { skip(S, 'screenshots', '--no-shots'); return; }
  const jobs = [
    ['home-1280-light.png', { path: '' }],
    ['home-390-light.png', { path: '', width: 390, height: 844 }],
    ['home-1280-dark.png', { path: '', dark: true }],
    ['concept-pib-1280-light.png', { path: `concepts/${PIB}/`, widgets: true }],
    ['concept-huckel-1280-light.png', { path: `concepts/${HUCKEL}/`, widgets: true }],
    ['concept-scf-1280-light.png', { path: `concepts/${SCF}/`, widgets: true }],
    ['concept-scf-390-light.png', { path: `concepts/${SCF}/`, widgets: true, width: 390, height: 844 }],
    ['concept-huckel-1280-dark.png', { path: `concepts/${HUCKEL}/`, widgets: true, dark: true }],
    ['concept-planned.png', { path: 'concepts/hartree-fock/', widgets: false }],
    ['glossary-1280.png', { path: 'glossary/', widgets: false }],
    ['search-1280.png', { path: `search/?q=${encodeURIComponent('하트리')}`, search: true }],
  ];
  for (const [file, o] of jobs) {
    const width = o.width ?? 1280;
    const { ctx, page } = await newPage(browser, { width, height: o.height ?? 900, dsf: 2, dark: !!o.dark });
    try {
      await page.goto(url(o.path), { waitUntil: 'load' });
      if (o.search) {
        await page.waitForFunction(() => /개 결과/.test(document.getElementById('s-status')?.textContent ?? ''), null, { timeout: 20_000 });
        await sleep(500);
        await page.screenshot({ path: join(SHOTS, file), fullPage: true });
      } else if (o.widgets) {
        await scrollThrough(page, 0.5, 400);
        await waitWidgets(page);
        // wait for 3D / local graph canvases
        await page.locator('.lg-canvas canvas').first().waitFor({ state: 'attached', timeout: 20_000 }).catch(() => {});
        await sleep(4000);
        await toTop(page);
        await sleep(1200);
        await page.screenshot({ path: join(SHOTS, file), fullPage: true });
      } else {
        await scrollThrough(page, 0.8, 150);
        await toTop(page);
        await sleep(600);
        await page.screenshot({ path: join(SHOTS, file), fullPage: true });
      }
      pass(S, `screenshot ${file}`);
    } catch (e) {
      fail(S, `screenshot ${file}`, String(e.message).split('\n')[0]);
    } finally {
      await ctx.close().catch(() => {});
    }
  }
}

// ---------- main ----------
const started = Date.now();
const srv = await startServer(0);
origin = `http://localhost:${srv.port}`;
const launchOpts = { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] };
if (PROXY) {
  // Only the external Pyodide CDN needs the proxy; the local server is bypassed.
  launchOpts.proxy = { server: PROXY, bypass: 'localhost,127.0.0.1' };
}
const browser = await chromium.launch(launchOpts);
let exitCode = 0;
try {
  console.error(`crawl: ${origin}${BASE}/  published=${published.join(',')}  planned sample=${plannedSample.join(',')}`);
  const tasks = [];
  const lane = (names) =>
    (async () => {
      for (const n of names) {
        if (!wants(n)) continue;
        const t = Date.now();
        try {
          await { pages: sectionPages, concepts: sectionConcepts, scf: sectionScf, huckel: sectionHuckel, map: sectionMap, search: sectionSearch, glossary: sectionGlossary, theme: sectionTheme, jssize: sectionJsSize, guide: sectionGuide, dark3d: sectionDark3d, shots: sectionShots }[n](browser);
        } catch (e) {
          fail(n, `section ${n} crashed`, String(e.stack ?? e).split('\n').slice(0, 2).join(' '));
        }
        console.error(`[${n}] done in ${((Date.now() - t) / 1000).toFixed(1)}s`);
      }
    })();
  tasks.push(lane(['pages']));
  tasks.push(lane(['search', 'glossary', 'theme', 'jssize']));
  tasks.push(lane(['concepts']));
  tasks.push(lane(['scf']));
  tasks.push(lane(['huckel', 'map']));
  tasks.push(lane(['guide', 'dark3d']));
  tasks.push(lane(['shots']));
  await Promise.all(tasks);
} finally {
  await browser.close().catch(() => {});
  await srv.close();
}

// ---------- summary ----------
lines.sort((a, b) => order(a.section) - order(b.section) || a.seq - b.seq);
console.log('');
let cur = '';
for (const l of lines) {
  if (l.section !== cur) { cur = l.section; console.log(`\n## ${cur}`); }
  console.log(`${l.status.padEnd(4)}  ${l.name}${l.detail ? `  — ${l.detail}` : ''}`);
}
const count = (s) => lines.filter((l) => l.status === s).length;
const graded = count('PASS') + count('FAIL') + count('SKIP');
console.log(`\n요약: 총 ${graded}개 중 통과 ${count('PASS')}, 실패 ${count('FAIL')}, 건너뜀 ${count('SKIP')} (정보 항목 ${count('INFO')}개 별도) — ${((Date.now() - started) / 1000).toFixed(0)}초`);
for (const l of lines.filter((x) => x.status === 'SKIP')) console.log(`SKIP 사유: ${l.name} — ${l.detail}`);
if (count('FAIL') > 0) exitCode = 1;
process.exit(exitCode);
