import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { withBase } from '../../lib/paths';
import './concept-links.css';

interface CardData {
  title: string;
  titleEn: string;
  level: number;
  summary: string;
  status: string;
}
type Index = Record<string, CardData>;

const LEVEL_NAMES: Record<number, string> = { 1: '입문', 2: '중수', 3: '고수', 4: '전문가', 5: '교수' };
const CARD_ID = 'concept-hover-card';
const SHOW_DELAY_MS = 120;
const GAP = 8;
const MARGIN = 8;

let indexPromise: Promise<Index> | undefined;
/** Fetched on first hover and cached (a failure is not cached, so the next hover retries). */
function loadIndex(): Promise<Index> {
  if (!indexPromise) {
    indexPromise = fetch(withBase('/concept-index.json'))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<Index>;
      })
      .catch((e) => {
        indexPromise = undefined;
        throw e;
      });
  }
  return indexPromise;
}

function conceptLinkOf(target: EventTarget | null): HTMLAnchorElement | null {
  const el = target instanceof Element ? target.closest('a.concept-link') : null;
  return el instanceof HTMLAnchorElement ? el : null;
}

/** Mount once per page: `<ConceptHoverCard client:idle />`. Uses event delegation on the document. */
export default function ConceptHoverCard() {
  const [shown, setShown] = useState<{ anchor: HTMLAnchorElement; data: CardData } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current: HTMLAnchorElement | null = null;
    let timer: number | undefined;
    let lastPointerType = '';
    let describedAnchor: HTMLAnchorElement | null = null;

    const hide = () => {
      window.clearTimeout(timer);
      current = null;
      if (describedAnchor) {
        describedAnchor.removeAttribute('aria-describedby');
        describedAnchor = null;
      }
      setShown(null);
      setPos(null);
    };

    const canHover = () => !window.matchMedia('(hover: none)').matches;

    const open = (anchor: HTMLAnchorElement, delay: number) => {
      if (current === anchor) return;
      hide();
      current = anchor;
      const id = anchor.dataset.concept ?? '';
      timer = window.setTimeout(() => {
        loadIndex()
          .then((index) => {
            const data = index[id];
            if (!data || current !== anchor) return;
            anchor.setAttribute('aria-describedby', CARD_ID);
            describedAnchor = anchor;
            setPos(null);
            setShown({ anchor, data });
          })
          .catch(() => {
            /* index unavailable: the link still works without a card */
          });
      }, delay);
    };

    const onPointerDown = (e: PointerEvent) => {
      lastPointerType = e.pointerType;
      if (e.pointerType === 'touch') hide();
    };
    const onOver = (e: MouseEvent) => {
      const a = conceptLinkOf(e.target);
      if (!a || lastPointerType === 'touch' || !canHover()) return;
      open(a, SHOW_DELAY_MS);
    };
    const onOut = (e: MouseEvent) => {
      const a = conceptLinkOf(e.target);
      if (!a || (e.relatedTarget instanceof Node && a.contains(e.relatedTarget))) return;
      if (current === a) hide();
    };
    const onFocusIn = (e: FocusEvent) => {
      const a = conceptLinkOf(e.target);
      if (!a || lastPointerType === 'touch') return;
      // Mouse/tap focus also fires focusin; only keyboard focus (:focus-visible) opens the card.
      let visible = true;
      try {
        visible = a.matches(':focus-visible');
      } catch {
        /* old engine without :focus-visible: treat as keyboard focus */
      }
      if (visible) open(a, 0);
    };
    const onFocusOut = (e: FocusEvent) => {
      const a = conceptLinkOf(e.target);
      if (a && current === a) hide();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    const onScroll = () => hide();

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('mouseover', onOver);
    document.addEventListener('mouseout', onOut);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('mouseover', onOver);
      document.removeEventListener('mouseout', onOut);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
  }, []);

  // Position below the link (above if there is no room), clamped to the viewport.
  useLayoutEffect(() => {
    if (!shown || !cardRef.current) return;
    const a = shown.anchor.getBoundingClientRect();
    const c = cardRef.current.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    let left = a.left;
    left = Math.max(MARGIN, Math.min(left, vw - c.width - MARGIN));
    let top = a.bottom + GAP;
    if (top + c.height > vh - MARGIN && a.top - GAP - c.height >= MARGIN) top = a.top - GAP - c.height;
    top = Math.max(MARGIN, Math.min(top, vh - c.height - MARGIN));
    setPos({ left, top });
  }, [shown]);

  if (!shown) return null;
  const { data } = shown;
  return (
    <div
      ref={cardRef}
      id={CARD_ID}
      role="tooltip"
      className="concept-card"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
    >
      <div className="concept-card-head">
        <span className="concept-card-level" data-level={data.level}>
          L{data.level} {LEVEL_NAMES[data.level] ?? ''}
        </span>
        {data.status === 'planned' && <span className="concept-card-planned">준비 중</span>}
        {data.status === 'draft' && <span className="concept-card-planned">초안</span>}
      </div>
      <div className="concept-card-title">{data.title}</div>
      {data.titleEn && <div className="concept-card-title-en">{data.titleEn}</div>}
      {data.summary && <p className="concept-card-summary">{data.summary}</p>}
    </div>
  );
}
