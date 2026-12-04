import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import VizFrame from './VizFrame';
import Chart, { type ChartSeries } from './Chart';
import { linspace } from '../../lib/numerics';
import { withSegments } from '../../lib/data-json';
import {
  COULOMB_CONSTANT,
  coulomb,
  harmonicAngle,
  harmonicBond,
  harmonicReachesDe,
  lennardJones,
  ljMinimum,
  morseA,
  morseBond,
  torsionEnergy,
  type TorsionTerm,
} from '../../lib/physics/forcefield';

type TabId = 'bond' | 'angle' | 'torsion' | 'vdw' | 'elec';

const TABS: { id: TabId; label: string }[] = [
  { id: 'bond', label: '결합 신축' },
  { id: 'angle', label: '각 굽힘' },
  { id: 'torsion', label: '비틀림' },
  { id: 'vdw', label: '반데르발스' },
  { id: 'elec', label: '정전기' },
];

export interface ForceFieldTermsProps {
  /** Tab shown first. */
  initialTab?: TabId;
}

/** Round up to 1, 2, 5 x 10^k so axis ranges change rarely while a slider moves. */
function niceCeil(v: number): number {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 5, 10]) if (v <= m * p) return m * p;
  return 10 * p;
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  digits = 2,
  onChange,
}: {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  digits?: number;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="viz-control">
      <label htmlFor={id}>
        {label} = <span className="viz-value">{value.toFixed(digits)}{unit ? ` ${unit}` : ''}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

const PRESET_BUTANE_LIKE = { V1: 1.0, V2: 0.2, V3: 3.0 };

export default function ForceFieldTerms({ initialTab = 'bond' }: ForceFieldTermsProps) {
  const uid = useId();
  const [tab, setTab] = useState<TabId>(TABS.some((t) => t.id === initialTab) ? initialTab : 'bond');
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // bond
  const [k, setK] = useState(400);
  const [r0, setR0] = useState(1.5);
  const [De, setDe] = useState(100);
  // angle
  const [kTh, setKTh] = useState(80);
  const [th0, setTh0] = useState(109.5);
  // torsion
  const [V, setV] = useState<[number, number, number]>([0, 0, 3]);
  const [g180, setG180] = useState<[boolean, boolean, boolean]>([false, false, false]);
  // vdw / elec
  const [eps, setEps] = useState(0.3);
  const [sigma, setSigma] = useState(3.4);
  const [q1, setQ1] = useState(0.5);
  const [q2, setQ2] = useState(-0.5);
  const [withLJ, setWithLJ] = useState(true);

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let j = i;
    if (e.key === 'ArrowRight') j = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = TABS.length - 1;
    else return;
    e.preventDefault();
    setTab(TABS[j].id);
    tabRefs.current[TABS[j].id]?.focus();
  };

  // ---- chart data per tab -------------------------------------------------
  const bond = useMemo(() => {
    const xs = linspace(0.6, 4.5, 500);
    const harm = xs.map((r) => harmonicBond(r, k, r0));
    const mor = xs.map((r) => morseBond(r, k, r0, De));
    const lim = xs.map(() => De);
    const yMax = niceCeil(1.5 * De);
    return { data: [xs, harm, mor, lim] as number[][], yRange: [0, yMax] as [number, number] };
  }, [k, r0, De]);

  const angle = useMemo(() => {
    const xs = linspace(60, 180, 400);
    const ys = xs.map((t) => harmonicAngle(t, kTh, th0));
    const yMax = niceCeil(Math.max(...ys) * 1.05);
    return { data: [xs, ys] as number[][], yRange: [0, yMax] as [number, number] };
  }, [kTh, th0]);

  const terms: TorsionTerm[] = useMemo(
    () => V.map((v, i) => ({ V: v, n: i + 1, gammaDeg: g180[i] ? 180 : 0 })),
    [V, g180],
  );
  const torsion = useMemo(() => {
    const xs = linspace(-180, 180, 721);
    const total = xs.map((p) => torsionEnergy(p, terms));
    const parts = terms.map((t) => xs.map((p) => torsionEnergy(p, [t])));
    const yMax = niceCeil(Math.max(...total, 0.5) * 1.1);
    let emin = Infinity;
    let pmin = 0;
    let emax = -Infinity;
    xs.forEach((p, i) => {
      if (total[i] < emin) {
        emin = total[i];
        pmin = p;
      }
      if (total[i] > emax) emax = total[i];
    });
    return { data: [xs, total, ...parts] as number[][], yRange: [0, yMax] as [number, number], emin, pmin, emax };
  }, [terms]);

  const vdw = useMemo(() => {
    const rmin = ljMinimum(sigma);
    const xs = linspace(0.85 * sigma, 3 * sigma, 500);
    const lj = xs.map((r) => lennardJones(r, eps, sigma));
    const rep = xs.map((r) => 4 * eps * Math.pow(sigma / r, 12));
    const att = xs.map((r) => -4 * eps * Math.pow(sigma / r, 6));
    const yRange: [number, number] = [-1.6 * eps, 3 * eps];
    const data = withSegments(xs, [lj, rep, att], [{ x: rmin, y0: -eps, y1: 0 }]);
    return { data, yRange, rmin };
  }, [eps, sigma]);

  const elec = useMemo(() => {
    const xs = linspace(2, 10, 400);
    const c = xs.map((r) => coulomb(r, q1, q2));
    const lj = xs.map((r) => lennardJones(r, eps, sigma));
    const sum = xs.map((_r, i) => c[i] + lj[i]);
    const yAbs = niceCeil(Math.max(2, (COULOMB_CONSTANT * Math.abs(q1 * q2)) / 4, 3 * eps));
    const data = (withLJ ? [xs, sum, c, lj] : [xs, c]) as number[][];
    return { data, yRange: [-yAbs, yAbs] as [number, number] };
  }, [q1, q2, eps, sigma, withLJ]);

  // ---- per-tab view -----------------------------------------------------------
  let controls: ReactNode;
  let chart: ReactNode;
  let eq: ReactNode;
  let role: string;
  let readout: ReactNode;
  let caption: ReactNode = null;

  const muted = '--text-muted';

  if (tab === 'bond') {
    const a = morseA(k, De);
    const series: ChartSeries[] = [
      { label: '조화', color: '--accent', width: 2 },
      { label: 'Morse', color: '--track-simulation', width: 2 },
      { label: 'D_e', color: muted, width: 1 },
    ];
    eq = (
      <>
        <p className="viz-eq">조화: E = ½ k (r − r<sub>0</sub>)²</p>
        <p className="viz-eq">Morse: E = D<sub>e</sub> [1 − exp(−a (r − r<sub>0</sub>))]², a = √(k / 2D<sub>e</sub>)</p>
      </>
    );
    role = '결합 길이를 평형값 근처로 잡아 두는 항입니다. 고전 힘장은 대개 조화형을 쓰므로 결합이 끊어지거나 새로 생기는 반응은 기술하지 못하고, 그런 계산에는 반응성 힘장이나 양자 계산이 필요합니다.';
    controls = (
      <>
        <Slider label={<>힘 상수 k</>} value={k} min={100} max={800} step={10} unit="kcal/mol/Å²" digits={0} onChange={setK} />
        <Slider label={<>평형 길이 r<sub>0</sub></>} value={r0} min={0.9} max={2.0} step={0.01} unit="Å" onChange={setR0} />
        <Slider label={<>Morse 결합 해리 에너지 D<sub>e</sub></>} value={De} min={40} max={200} step={5} unit="kcal/mol" digits={0} onChange={setDe} />
      </>
    );
    chart = <Chart data={bond.data} series={series} xLabel="결합 길이 r (Å)" yLabel="E (kcal/mol)" xRange={[0.6, 4.5]} yRange={bond.yRange} height={320}
      ariaLabel={`조화 신축과 Morse 곡선의 비교. k=${k}, r0=${r0} Å, De=${De} kcal/mol. 조화 곡선은 계속 올라가고 Morse 곡선은 De로 수렴합니다.`} />;
    readout = (
      <dl className="viz-readout">
        <div><dt>Morse a</dt><dd>{a.toFixed(3)} Å⁻¹</dd></div>
        <div><dt>조화 E가 D<sub>e</sub>에 닿는 r</dt><dd>{harmonicReachesDe(k, r0, De).toFixed(2)} Å</dd></div>
        <div><dt>r = 2r<sub>0</sub>에서 조화 / Morse</dt><dd>{harmonicBond(2 * r0, k, r0).toFixed(1)} / {morseBond(2 * r0, k, r0, De).toFixed(1)} kcal/mol</dd></div>
      </dl>
    );
    caption = '평형 근처에서는 두 곡선이 거의 겹칩니다(곡률이 같도록 a를 정했습니다). 늘어날수록 조화 곡선은 끝없이 올라가지만 Morse 곡선은 D_e에서 평평해집니다.';
  } else if (tab === 'angle') {
    const series: ChartSeries[] = [{ label: '각 굽힘', color: '--accent', width: 2 }];
    eq = <p className="viz-eq">E = ½ k<sub>θ</sub> (θ − θ<sub>0</sub>)² (θ는 도, k<sub>θ</sub>는 kcal/mol/rad²)</p>;
    role = '결합각을 평형 각도 근처로 유지합니다. 보통 조화형이며, 같은 원자 종류라도 환경에 따라 평형 각도와 k가 달라집니다.';
    controls = (
      <>
        <Slider label={<>각 힘 상수 k<sub>θ</sub></>} value={kTh} min={20} max={200} step={5} unit="kcal/mol/rad²" digits={0} onChange={setKTh} />
        <Slider label={<>평형 각도 θ<sub>0</sub></>} value={th0} min={90} max={180} step={0.5} unit="°" digits={1} onChange={setTh0} />
      </>
    );
    chart = <Chart data={angle.data} series={series} xLabel="결합각 θ (°)" yLabel="E (kcal/mol)" xRange={[60, 180]} yRange={angle.yRange} height={320}
      ariaLabel={`각 굽힘 에너지. k=${kTh} kcal/mol/rad², θ0=${th0}도에서 최소`} />;
    readout = (
      <dl className="viz-readout">
        <div><dt>θ = θ<sub>0</sub> ± 10°에서</dt><dd>{harmonicAngle(th0 + 10, kTh, th0).toFixed(2)} kcal/mol</dd></div>
        <div><dt>θ = θ<sub>0</sub> ± 30°에서</dt><dd>{harmonicAngle(th0 + 30, kTh, th0).toFixed(2)} kcal/mol</dd></div>
      </dl>
    );
  } else if (tab === 'torsion') {
    const series: ChartSeries[] = [
      { label: '합', color: '--accent', width: 3 },
      { label: 'n=1', color: '--track-math', width: 1 },
      { label: 'n=2', color: '--track-organic', width: 1 },
      { label: 'n=3', color: '--track-simulation', width: 1 },
    ];
    eq = <p className="viz-eq">E = Σ<sub>n</sub> (V<sub>n</sub>/2) [1 + cos(nφ − γ<sub>n</sub>)], n = 1, 2, 3</p>;
    role = '회전 가능한 결합 둘레의 에너지 장벽과 형태(conformer)의 안정성 순서를 정합니다. 결합 신축·각 굽힘보다 훨씬 무르기 때문에 분자의 모양 변화는 대부분 이 항이 좌우합니다.';
    controls = (
      <>
        {[0, 1, 2].map((i) => (
          <div className="viz-control-group" key={i}>
            <Slider
              label={<>V<sub>{i + 1}</sub></>}
              value={V[i]}
              min={0}
              max={8}
              step={0.1}
              unit="kcal/mol"
              digits={1}
              onChange={(v) => setV((p) => p.map((x, j) => (j === i ? v : x)) as [number, number, number])}
            />
            <label className="viz-check">
              <input
                type="checkbox"
                checked={g180[i]}
                onChange={(e) => setG180((p) => p.map((x, j) => (j === i ? e.target.checked : x)) as [boolean, boolean, boolean])}
              />
              <span>γ<sub>{i + 1}</sub> = 180° (해제하면 0°)</span>
            </label>
          </div>
        ))}
        <div className="viz-control">
          <button type="button" className="viz-button" onClick={() => { setV([PRESET_BUTANE_LIKE.V1, PRESET_BUTANE_LIKE.V2, PRESET_BUTANE_LIKE.V3]); setG180([false, false, false]); }}>
            부탄 비슷하게
          </button>
          <span className="viz-caption">V₃가 가장 크고 V₁이 조금 있는 예시 값입니다. 특정 힘장의 실제 매개변수가 아닙니다.</span>
        </div>
      </>
    );
    chart = <Chart data={torsion.data} series={series} xLabel="이면각 φ (°)" yLabel="E (kcal/mol)" xRange={[-180, 180]} yRange={torsion.yRange} height={320}
      ariaLabel={`비틀림 에너지. V1=${V[0]}, V2=${V[1]}, V3=${V[2]} kcal/mol. 최소는 φ=${torsion.pmin.toFixed(0)}도`} />;
    readout = (
      <dl className="viz-readout">
        <div><dt>최소 위치</dt><dd>φ = {torsion.pmin.toFixed(1)}°</dd></div>
        <div><dt>E(φ = 0°)</dt><dd>{torsionEnergy(0, terms).toFixed(2)} kcal/mol</dd></div>
        <div><dt>E(φ = ±60°)</dt><dd>{torsionEnergy(60, terms).toFixed(2)} / {torsionEnergy(-60, terms).toFixed(2)} kcal/mol</dd></div>
        <div><dt>E(φ = 180°)</dt><dd>{torsionEnergy(180, terms).toFixed(2)} kcal/mol</dd></div>
        <div><dt>최대 − 최소</dt><dd>{(torsion.emax - torsion.emin).toFixed(2)} kcal/mol</dd></div>
      </dl>
    );
    caption = 'V₃만 있으면 에너지가 120°마다 되풀이되고 세 개의 엇갈린(staggered) 형태가 같은 에너지가 됩니다. V₁·V₂가 이 대칭을 깨뜨려 anti와 gauche를 구분합니다.';
  } else if (tab === 'vdw') {
    const series: ChartSeries[] = [
      { label: 'Lennard-Jones', color: '--accent', width: 3 },
      { label: '반발 항', color: '--track-math', width: 1 },
      { label: '인력 항', color: '--track-organic', width: 1 },
      { label: '최소 위치', color: muted, width: 1 },
    ];
    eq = <p className="viz-eq">E = 4ε [(σ/r)¹² − (σ/r)⁶]</p>;
    role = '비결합 원자 쌍 사이의 분산 인력(r⁻⁶)과 전자 구름이 겹칠 때의 반발을 함께 근사합니다. 12제곱은 계산이 편해서 쓰는 형태입니다.';
    controls = (
      <>
        <Slider label="ε (우물 깊이)" value={eps} min={0.05} max={1} step={0.05} unit="kcal/mol" onChange={setEps} />
        <Slider label="σ (E = 0이 되는 거리)" value={sigma} min={2.5} max={4.5} step={0.05} unit="Å" onChange={setSigma} />
      </>
    );
    chart = <Chart data={vdw.data} series={series} xLabel="원자 사이 거리 r (Å)" yLabel="E (kcal/mol)" xRange={[0.85 * sigma, 3 * sigma]} yRange={vdw.yRange} height={320}
      ariaLabel={`Lennard-Jones 곡선. ε=${eps} kcal/mol, σ=${sigma} Å. 최소는 r=${vdw.rmin.toFixed(3)} Å에서 −${eps} kcal/mol`} />;
    readout = (
      <dl className="viz-readout">
        <div><dt>r<sub>min</sub> = 2<sup>1/6</sup>σ</dt><dd>{vdw.rmin.toFixed(3)} Å</dd></div>
        <div><dt>최소의 깊이</dt><dd>−ε = {(-eps).toFixed(2)} kcal/mol</dd></div>
        <div><dt>E(r = σ)</dt><dd>{lennardJones(sigma, eps, sigma).toFixed(3)} kcal/mol</dd></div>
      </dl>
    );
    caption = 'r이 σ보다 작아지면 반발이 급격히 커져(E>0) 원자들이 서로 파고들지 못하게 합니다. 세로 선은 최소 위치를 가리킵니다.';
  } else {
    const series: ChartSeries[] = withLJ
      ? [
          { label: 'LJ + 정전기', color: '--accent', width: 3 },
          { label: '정전기', color: '--track-simulation', width: 1 },
          { label: 'LJ', color: '--track-organic', width: 1 },
        ]
      : [{ label: '정전기', color: '--accent', width: 3 }];
    eq = <p className="viz-eq">E = k<sub>e</sub> q<sub>1</sub> q<sub>2</sub> / r, k<sub>e</sub> = {COULOMB_CONSTANT} kcal·Å/(mol·e²)</p>;
    role = '원자에 붙인 부분 전하(partial charge) 사이의 정전기 상호작용을 계산합니다. 극성 결합과 수소결합의 방향성은 이 항(과 LJ)의 균형에서 나옵니다.';
    controls = (
      <>
        <Slider label={<>전하 q<sub>1</sub></>} value={q1} min={-1} max={1} step={0.05} unit="e" onChange={setQ1} />
        <Slider label={<>전하 q<sub>2</sub></>} value={q2} min={-1} max={1} step={0.05} unit="e" onChange={setQ2} />
        <div className="viz-control">
          <label className="viz-check">
            <input type="checkbox" checked={withLJ} onChange={(e) => setWithLJ(e.target.checked)} />
            <span>LJ와 합친 곡선 보기 (ε = {eps.toFixed(2)} kcal/mol, σ = {sigma.toFixed(2)} Å: '반데르발스' 탭의 값)</span>
          </label>
        </div>
      </>
    );
    chart = <Chart data={elec.data} series={series} xLabel="원자 사이 거리 r (Å)" yLabel="E (kcal/mol)" xRange={[2, 10]} yRange={elec.yRange} height={320}
      ariaLabel={`정전기 에너지. q1=${q1}, q2=${q2}. ${q1 * q2 > 0 ? '같은 부호라 반발' : q1 * q2 < 0 ? '반대 부호라 인력' : '전하 곱이 0'}${withLJ ? '. LJ와 합친 곡선 포함' : ''}`} />;
    readout = (
      <dl className="viz-readout">
        <div><dt>q<sub>1</sub>q<sub>2</sub></dt><dd>{(q1 * q2).toFixed(3)} e²</dd></div>
        <div><dt>E<sub>정전기</sub>(r = 4 Å)</dt><dd>{coulomb(4, q1, q2).toFixed(2)} kcal/mol</dd></div>
        <div><dt>성질</dt><dd>{q1 * q2 > 0 ? '반발(E > 0)' : q1 * q2 < 0 ? '인력(E < 0)' : '없음'}</dd></div>
      </dl>
    );
    caption = '정전기는 1/r로 느리게 줄어들어 먼 거리까지 영향을 줍니다. 세로축 범위를 넘는 부분은 잘려 보입니다.';
  }

  return (
    <VizFrame
      title="고전 힘장의 에너지 항 (Force-field terms)"
      hint="탭을 눌러(또는 ←→ 키로) 항을 고르고, 슬라이더는 Tab으로 이동해 좌우 화살표 키로 값을 바꿉니다. 단위: kcal/mol, Å, 도."
      question="결합 신축 탭에서 늘림이 큰 구간은 어느 쪽이 더 현실적인가요? 비틀림 탭에서 V₃만 켜면 최소가 몇 개이고 몇 도마다 되풀이되나요?"
    >
      <div className="viz-tabs" role="tablist" aria-label="힘장 항">
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => { tabRefs.current[t.id] = el; }}
            type="button"
            role="tab"
            id={`${uid}-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${uid}-panel`}
            tabIndex={tab === t.id ? 0 : -1}
            className="viz-tab"
            onClick={() => setTab(t.id)}
            onKeyDown={onTabKey}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`} className="viz-tabpanel">
        {eq}
        <p className="viz-role"><strong>실제 힘장에서 하는 일.</strong> {role}</p>
        <div className="viz-controls">{controls}</div>
        {chart}
        {readout}
        {caption && <p className="viz-caption">{caption}</p>}
      </div>
    </VizFrame>
  );
}
