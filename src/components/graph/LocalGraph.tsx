import { useEffect, useMemo, useRef, useState } from 'react';
import type { ElementDefinition } from 'cytoscape';
import { joinBase } from '../../lib/paths';
import type { ConceptNode, Edge } from '../../lib/graph';
import { borderStyle, fillOpacity, labelBox, localStylesheet, primaryTrack, readTheme, trackColor, type GraphTheme } from './graph-style';
import './graph.css';

interface Props {
  centerId: string;
  nodes: ConceptNode[];
  edges: Edge[];
  base: string;
}

let pluginsRegistered = false;

const TRACK_IDS = [
  'math',
  'quantum-basics',
  'electronic-structure',
  'physical-chemistry',
  'organic',
  'inorganic',
  'simulation',
  'solid-state',
  'biomolecular',
  'data-ml',
  'practice',
];

export default function LocalGraph({ centerId, nodes, edges, base }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [themeTick, setThemeTick] = useState(0);
  const cyRef = useRef<any>(null);

  const center = nodes.find((n) => n.id === centerId);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const prereqs = useMemo(() => edges.filter((e) => e.type === 'prerequisite' && e.target === centerId).map((e) => byId.get(e.source)).filter((n): n is ConceptNode => !!n), [edges, byId, centerId]);
  const nexts = useMemo(() => edges.filter((e) => e.type === 'prerequisite' && e.source === centerId).map((e) => byId.get(e.target)).filter((n): n is ConceptNode => !!n), [edges, byId, centerId]);
  const alone = nodes.length <= 1;

  useEffect(() => {
    if (alone || !ref.current) return;
    const container = ref.current;
    let cancelled = false;
    let ro: ResizeObserver | null = null;
    (async () => {
      try {
        const [cyMod, dagreMod] = await Promise.all([import('cytoscape'), import('cytoscape-dagre')]);
        if (cancelled) return;
        const cytoscape = cyMod.default;
        if (!pluginsRegistered) {
          cytoscape.use(dagreMod.default);
          pluginsRegistered = true;
        }
        const theme = readTheme(TRACK_IDS.map((id) => ({ id, code: '', title: id, titleEn: id, color: `var(--track-${id})` })));
        const bridgeOf = (e: Edge) => {
          const a = byId.get(e.source);
          const b = byId.get(e.target);
          return !!a && !!b && primaryTrack(a) !== primaryTrack(b);
        };
        const els: ElementDefinition[] = [
          ...nodes.map((n) => ({
            group: 'nodes' as const,
            data: { id: n.id, label: n.title, ...(n.id === centerId ? { w: labelBox(n.title, 14, 120, 24).w, h: labelBox(n.title, 14, 120, 24).h } : labelBox(n.title, 12)), track: primaryTrack(n), color: trackColor(theme, primaryTrack(n)), fill: fillOpacity(n.status), bstyle: borderStyle(n.status) },
            classes: n.id === centerId ? 'center' : '',
          })),
          ...edges.map((e, i) => ({ group: 'edges' as const, data: { id: `e${i}`, source: e.source, target: e.target, type: e.type, bridge: bridgeOf(e) } })),
        ];
        const cy = cytoscape({
          container,
          elements: els,
          style: localStylesheet(theme) as any,
          minZoom: 0.3,
          maxZoom: 2.5,
          
          autounselectify: true,
          boxSelectionEnabled: false,
          userZoomingEnabled: false, // keep page scrolling natural; pan by dragging
        });
        cyRef.current = cy;
        cy.elements('node, edge[type = "prerequisite"]')
          .layout({ name: 'dagre', rankDir: 'LR', nodeSep: 14, rankSep: 70, edgeSep: 10, ranker: 'network-simplex', fit: true, padding: 14, animate: false } as any)
          .run();
        cy.fit(undefined, 14);
        cy.on('tap', 'node', (ev) => {
          const id = ev.target.id() as string;
          if (id !== centerId) window.location.assign(joinBase(base, `/concepts/${id}/`));
        });
        cy.on('mouseover', 'node', (ev) => {
          if (ev.target.id() !== centerId) container.style.cursor = 'pointer';
        });
        cy.on('mouseout', 'node', () => {
          container.style.cursor = '';
        });
        ro = new ResizeObserver(() => {
          cy.resize();
          cy.fit(undefined, 14);
        });
        ro.observe(container);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      ro?.disconnect();
      cyRef.current?.destroy();
      cyRef.current = null;
    };
  }, [alone, nodes, edges, centerId, base, byId]);

  // Theme switch: recolour in place.
  useEffect(() => {
    if (alone) return;
    const bump = () => setThemeTick((t) => t + 1);
    const mo = new MutationObserver(bump);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', bump);
    return () => {
      mo.disconnect();
      mq.removeEventListener('change', bump);
    };
  }, [alone]);
  useEffect(() => {
    const cy = cyRef.current as any;
    if (!cy || themeTick === 0) return;
    const theme: GraphTheme = readTheme(TRACK_IDS.map((id) => ({ id, code: '', title: id, titleEn: id, color: `var(--track-${id})` })));
    cy.nodes().forEach((n: any) => n.data('color', trackColor(theme, n.data('track'))));
    cy.style(localStylesheet(theme));
  }, [themeTick]);

  if (!center) return null;

  return (
    <section className="lg-root" aria-label="로컬 그래프">
      <div className="lg-head">
        <h2>개념 지도: 선수에서 다음 개념까지</h2>
        <span>선수 {prereqs.length}개 · 다음 {nexts.length}개</span>
      </div>
      {alone ? (
        <p className="lg-empty">연결된 개념이 아직 없습니다.</p>
      ) : (
        <>
          <div
            className="lg-canvas"
            ref={ref}
            role="img"
            aria-label={`${center.title}의 로컬 그래프. 왼쪽이 선수 개념, 오른쪽이 다음 개념입니다. 같은 정보가 아래 목록에도 있습니다.`}
          />
          {failed && <p className="lg-empty">그래프를 불러오지 못했습니다. 아래 목록을 이용해 주세요.</p>}
          <div className="lg-legend" role="group" aria-label="범례">
            <span className="it">
              <span className="lg-box" style={{ background: 'var(--text-muted)', borderColor: 'var(--text)' }} aria-hidden="true" />
              현재 개념
            </span>
            <span className="it">
              <span className="lg-box" style={{ borderStyle: 'dotted' }} aria-hidden="true" />
              준비 중(점선)
            </span>
            <span className="it">
              <span className="lg-box" style={{ borderStyle: 'solid' }} aria-hidden="true" />
              본문 있음(실선)
            </span>
            <span className="it">색: 주 트랙</span>
            <span className="it">왼쪽 선수 → 오른쪽 후행</span>
            <span className="it">
              <span className="cg-line" style={{ borderTopColor: 'var(--accent)', borderTopWidth: 3 }} aria-hidden="true" />
              다리(다른 트랙)
            </span>
          </div>
          <details className="lg-list">
            <summary>목록으로 보기</summary>
            <h4>선수 개념</h4>
            {prereqs.length ? (
              <ul>
                {prereqs.map((n) => (
                  <li key={n.id}>
                    <a href={joinBase(base, `/concepts/${n.id}/`)}>{n.title}</a>
                  </li>
                ))}
              </ul>
            ) : (
              <p>없음</p>
            )}
            <h4>다음 개념</h4>
            {nexts.length ? (
              <ul>
                {nexts.map((n) => (
                  <li key={n.id}>
                    <a href={joinBase(base, `/concepts/${n.id}/`)}>{n.title}</a>
                  </li>
                ))}
              </ul>
            ) : (
              <p>없음</p>
            )}
          </details>
        </>
      )}
    </section>
  );
}
