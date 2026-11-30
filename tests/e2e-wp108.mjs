// WP-108 browser check for PyRunner (run against `astro preview`).
// Usage: node tests/e2e-wp108.mjs [baseUrl] [screenshotDir]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = process.argv[2] ?? 'http://localhost:4408/computer_science_study/dev/py-wp108/';
const shotDir = process.argv[3] ?? '.';
const CDN = /pyodide|jsdelivr/i;
const RUN_TIMEOUT = 240_000;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const lastEnergy = (text) => {
  const m = [...text.matchAll(/E_total = (-?\d+\.\d+) Ha/g)];
  return m.length ? Number(m[m.length - 1][1]) : NaN;
};
const cpythonE = lastEnergy(readFileSync(join(root, 'python/expected/hf_h2_sto3g.txt'), 'utf8'));
const cpythonHeH = lastEnergy(readFileSync(join(root, 'python/expected/hf_heh_sto3g.txt'), 'utf8'));

async function openPage(browser, { blockCdn = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  if (blockCdn) await context.route(CDN, (route) => route.abort('failed'));
  const page = await context.newPage();
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(url, { waitUntil: 'networkidle' });
  // client:visible — scroll so both islands hydrate.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
  return { context, page, requests };
}

const browser = await chromium.launch();
try {
  // ② no Pyodide/CDN requests before "실행".
  const { context, page, requests } = await openPage(browser);
  const runners = page.locator('section.pyrunner');
  check('three PyRunners rendered', (await runners.count()) === 3);
  const first = runners.nth(0);
  const heh = runners.nth(1);
  const second = runners.nth(2);
  await first.getByRole('button', { name: '실행' }).waitFor();
  await page.waitForTimeout(1000);
  const early = requests.filter((u) => CDN.test(u));
  check('② no pyodide/jsdelivr request before run', early.length === 0, `${requests.length} requests total, ${early.length} CDN`);
  check('expected output shown with label before run', (await first.getByText('예상 출력', { exact: true }).count()) === 1 && (await first.getByTestId('pyrunner-expected').innerText()).includes('E_total'));
  await page.screenshot({ path: join(shotDir, 'wp108-before-run.png'), fullPage: true });

  // ③ run H2 SCF and compare with CPython.
  const t0 = Date.now();
  await first.getByRole('button', { name: '실행' }).click();
  const statusSeen = await first.getByRole('status').innerText();
  console.log('status after click:', statusSeen);
  let out = '';
  try {
    await first.getByText(/완료 \(\d+ ms\)/).waitFor({ timeout: RUN_TIMEOUT });
    out = await first.getByTestId('pyrunner-output').innerText();
  } catch (e) {
    console.log('run did not complete:', e.message);
    console.log('status:', await first.getByRole('status').innerText());
    const alert = first.getByRole('alert');
    if (await alert.count()) console.log('notice:', await alert.innerText());
  }
  const cdnAfter = requests.filter((u) => /cdn\.jsdelivr\.net/.test(u));
  console.log(`jsdelivr requests after run: ${cdnAfter.length} (e.g. ${cdnAfter.slice(0, 3).join(', ') || '-'})`);
  const browserE = lastEnergy(out);
  check(
    '③ final E_total matches CPython to 6 decimals',
    Number.isFinite(browserE) && browserE.toFixed(6) === cpythonE.toFixed(6),
    `browser ${browserE} vs CPython ${cpythonE} (${((Date.now() - t0) / 1000).toFixed(1)} s)`,
  );
  if (out) console.log('--- browser output ---\n' + out + '\n----------------------');
  await page.screenshot({ path: join(shotDir, 'wp108-after-run.png'), fullPage: true });

  // ③' HeH+ SCF in the browser vs CPython.
  if (Number.isFinite(browserE)) {
    await heh.getByRole('button', { name: '실행' }).click();
    await heh.getByText(/완료 \(\d+ ms\)/).waitFor({ timeout: RUN_TIMEOUT });
    const hehOut = await heh.getByTestId('pyrunner-output').innerText();
    const hehE = lastEnergy(hehOut);
    check("③' HeH+ final E_total matches CPython to 6 decimals", hehE.toFixed(6) === cpythonHeH.toFixed(6), `browser ${hehE} vs CPython ${cpythonHeH}`);
    console.log('--- HeH+ browser output ---\n' + hehOut + '\n--------------------------');
    await page.screenshot({ path: join(shotDir, 'wp108-heh.png'), fullPage: true });
  }

  // ④ Python exception shown, then fix code and re-run.
  if (Number.isFinite(browserE)) {
    await second.getByRole('button', { name: '실행' }).click();
    await second.getByText('오류로 중단됨').waitFor({ timeout: RUN_TIMEOUT });
    const errText = await second.getByTestId('pyrunner-output').innerText();
    check('④ traceback shown in output area', /Traceback/.test(errText) && /AttributeError/.test(errText), errText.split('\n').slice(-1)[0]);
    await page.screenshot({ path: join(shotDir, 'wp108-exception.png'), fullPage: true });
    const editor = second.locator('textarea');
    await editor.fill((await editor.inputValue()).replace('run_scf_typo', 'run_scf'));
    await second.getByRole('button', { name: '실행' }).click();
    await second.getByText(/완료 \(\d+ ms\)/).waitFor({ timeout: RUN_TIMEOUT });
    const fixed = await second.getByTestId('pyrunner-output').innerText();
    check('④ re-run after fixing code succeeds', lastEnergy(fixed).toFixed(6) === cpythonE.toFixed(6));
  } else {
    check('④ exception/re-run', false, 'skipped: runtime did not load');
  }
  await context.close();

  // ⑤ CDN blocked: notice + expected output kept.
  const blocked = await openPage(browser, { blockCdn: true });
  const b1 = blocked.page.locator('section.pyrunner').nth(0);
  await b1.getByRole('button', { name: '실행' }).click();
  await b1.getByRole('alert').waitFor({ timeout: 60_000 });
  const notice = await b1.getByRole('alert').innerText();
  const keep = await b1.getByTestId('pyrunner-expected').innerText();
  check('⑤ notice shown when CDN blocked', notice.includes('불러오지 못했습니다'), notice);
  check('⑤ expected output kept', keep.includes('E_total') && (await b1.getByText('예상 출력', { exact: true }).count()) === 1);
  check('⑤ run button available again', (await b1.getByRole('button', { name: '실행' }).count()) === 1);
  await blocked.page.screenshot({ path: join(shotDir, 'wp108-cdn-blocked.png'), fullPage: true });
  await blocked.context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
