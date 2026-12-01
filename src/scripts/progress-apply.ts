/**
 * Applies the learner's progress and level to server-rendered markup (WP-204).
 * Loaded once from Base.astro, so it runs on every page. Pure DOM work, no framework.
 *
 *  - details.deeper[data-level]  opens when level <= "내 레벨" (unless the reader toggled it).
 *  - [data-concept]              gets data-done="true" and a visible "✓ 완료" mark when completed.
 *  - .prereq-progress / .path-remaining  summary lines on concept pages.
 */
import { loadLevel, loadProgress, onLevelChange, onProgressChange, type ProgressMap } from '../lib/progress';

/* ---------------------------------------------------------------- Deeper blocks */

function applyLevel(): void {
  const level = loadLevel();
  const blocks = document.querySelectorAll<HTMLDetailsElement>('details.deeper[data-level]');
  for (const d of blocks) {
    if (d.dataset.userToggled === '1') continue; // the reader's own choice wins on this page
    const want = level !== null && Number(d.dataset.level) <= level;
    if (want) {
      if (!d.open) {
        d.open = true;
        d.dataset.auto = '1';
      }
    } else if (d.dataset.auto === '1') {
      // Opened by us for a higher level that is no longer selected.
      d.open = false;
      delete d.dataset.auto;
    }
  }
}

document.addEventListener('click', (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const summary = t.closest('details.deeper > summary');
  if (summary?.parentElement) (summary.parentElement as HTMLElement).dataset.userToggled = '1';
});

/* ---------------------------------------------------------------- Done marks */

function markHost(el: HTMLElement): HTMLElement {
  if (el.classList.contains('ccard')) return el.querySelector<HTMLElement>('.ccard-badges') ?? el;
  if (el.classList.contains('crow')) return el.querySelector<HTMLElement>('.crow-meta') ?? el;
  return el;
}

function makeMark(): HTMLElement {
  const mark = document.createElement('span');
  mark.className = 'done-mark';
  const check = document.createElement('span');
  check.setAttribute('aria-hidden', 'true');
  check.textContent = '✓';
  mark.append(check, document.createTextNode(' 완료'));
  return mark;
}

function setMarked(el: HTMLElement, done: boolean): void {
  const isDone = el.dataset.done === 'true';
  if (isDone === done) return;
  if (done) el.dataset.done = 'true';
  else delete el.dataset.done;
  // List items only carry the attribute (used for filtering); links and cards get the visible mark.
  if (el.tagName === 'LI') return;
  const host = markHost(el);
  if (done) {
    host.prepend(makeMark());
  } else {
    el.querySelectorAll(':scope .done-mark').forEach((m) => m.remove());
  }
}

function applyDone(progress: ProgressMap): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-concept]')) {
    // Wikilinks inside the prose keep their plain look; the path list also uses a.concept-link.
    if (el.closest('.prose')) continue;
    setMarked(el, !!progress[el.dataset.concept ?? '']?.done);
  }
}

/* ---------------------------------------------------------------- Concept page summaries */

function ids(el: HTMLElement, attr: string): string[] {
  return (el.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean);
}

function applySummaries(progress: ProgressMap): void {
  const pre = document.querySelector<HTMLElement>('.prereq-progress');
  if (pre) {
    const list = ids(pre, 'data-ready-ids');
    const skipped = Number(pre.getAttribute('data-planned') ?? '0');
    if (list.length === 0) {
      pre.hidden = true;
    } else {
      const done = list.filter((id) => progress[id]?.done).length;
      pre.textContent = `선수 개념 ${list.length}개 중 ${done}개 완료${skipped > 0 ? ` (본문 준비 중인 ${skipped}개는 제외)` : ''}`;
      pre.dataset.complete = done === list.length ? 'true' : 'false';
      pre.hidden = false;
    }
  }
  const rest = document.querySelector<HTMLElement>('.path-remaining');
  if (rest) {
    const list = ids(rest, 'data-ready-ids');
    const left = list.filter((id) => !progress[id]?.done).length;
    rest.textContent = `남은 단계 ${left}개`;
    rest.title = '본문이 있는 개념만 센 값입니다';
    rest.hidden = false;
  }
}

/* ---------------------------------------------------------------- wiring */

function refreshProgress(): void {
  const p = loadProgress();
  applyDone(p);
  applySummaries(p);
}

function init(): void {
  applyLevel();
  refreshProgress();
  onProgressChange(refreshProgress);
  onLevelChange(applyLevel);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();
