import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import VizFrame from './VizFrame';
import Chart from './Chart';
import { prefersReducedMotion } from './SymmetryViewer';
import {
  LJ_RC,
  accumulateRdf,
  berendsenRescale,
  createRdf,
  initSystem,
  isFiniteState,
  kineticEnergy,
  pressure,
  rdfCurve,
  relativeEnergyDrift,
  temperature,
  totalEnergy,
  velocityVerletStep,
  type MDState,
  type Rdf,
} from '../../lib/physics/lj';
import { formatSig } from '../../lib/units';

export interface LJMolecularDynamicsProps {
  /** Number of particles: 36, 64 or 100. */
  n?: 36 | 64 | 100;
  /** Reduced density rho* (0.1-0.8). */
  density?: number;
  /** Target / initial reduced temperature T* (0.2-2.0). */
  temperature?: number;
  /** Time step in reduced units (0.001-0.02). */
  dt?: number;
  /** Start with the thermostat on. */
  thermostat?: boolean;
  /** Integration steps per animation frame (1-20). */
  stepsPerFrame?: number;
  /** Random seed for the initial velocities. */
  seed?: number;
  title?: string;
  hint?: string;
  question?: string;
}

const TAU = 0.1; // Berendsen coupling time (reduced units)
const HISTORY = 600;
const RDF_EVERY = 10;
const UI_MS = 250;

interface Readout {
  step: number;
  time: number;
  T: number;
  ePer: number;
  drift: number;
  dePer: number;
  P: number;
}

const N_OPTIONS = [36, 64, 100] as const;

export default function LJMolecularDynamics({
  n: n0 = 64,
  density: rho0 = 0.5,
  temperature: T0 = 1.0,
  dt: dt0 = 0.005,
  thermostat: thermo0 = true,
  stepsPerFrame: spf0 = 5,
  seed = 1,
  title = '2차원 레너드–존스 유체의 분자동역학',
  hint = '화면에 들어오면 자동으로 재생됩니다("움직임 줄이기" 설정에서는 "시작"을 눌러야 합니다). 온도·밀도·시간 간격을 바꿔 보세요. 입자 수나 밀도를 바꾸면 새로 시작합니다.',
  question = '열욕을 끄고 Δt를 키우면 총 에너지는 어떻게 되나요? 낮은 온도와 높은 온도에서 g(r)의 봉우리는 어떻게 다른가요?',
}: LJMolecularDynamicsProps) {
  const uid = useId();
  const [n, setN] = useState<number>(n0);
  const [rho, setRho] = useState(rho0);
  const [Tt, setTt] = useState(T0);
  const [dt, setDt] = useState(dt0);
  const [thermo, setThermo] = useState(thermo0);
  const [spf, setSpf] = useState(spf0);
  const [running, setRunning] = useState(false);
  const [diverged, setDiverged] = useState(false);
  const [readout, setReadout] = useState<Readout | null>(null);
  const [series, setSeries] = useState<{ e: number[][]; t: number[][]; g: number[][] }>({ e: [[], [], [], []], t: [[], [], []], g: [[], []] });
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const visible = onScreen && tabVisible;
  const [themeTick, setThemeTick] = useState(0);

  const sim = useRef<MDState | null>(null);
  const rdf = useRef<Rdf | null>(null);
  const e0 = useRef(0);
  const k0 = useRef(0);
  const hist = useRef<{ t: number[]; k: number[]; u: number[]; e: number[]; T: number[] }>({ t: [], k: [], u: [], e: [], T: [] });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const params = useRef({ dt, thermo, Tt, spf });
  params.current = { dt, thermo, Tt, spf };

  const sample = useCallback(() => {
    const s = sim.current;
    if (!s) return;
    const h = hist.current;
    const k = kineticEnergy(s) / s.n;
    const u = s.potential / s.n;
    h.t.push(s.time);
    h.k.push(k);
    h.u.push(u);
    h.e.push(k + u);
    h.T.push(temperature(s));
    if (h.t.length > HISTORY) for (const a of Object.values(h)) a.shift();
  }, []);

  const publish = useCallback(() => {
    const s = sim.current;
    if (!s) return;
    const E = totalEnergy(s);
    setReadout({ step: s.step, time: s.time, T: temperature(s), ePer: E / s.n, drift: relativeEnergyDrift(E, e0.current, k0.current), dePer: (E - e0.current) / s.n, P: pressure(s) });
    const h = hist.current;
    const g = rdf.current && rdf.current.samples > 0 ? rdfCurve(rdf.current) : { r: [], g: [] };
    setSeries({
      e: [h.t.slice(), h.k.slice(), h.u.slice(), h.e.slice()],
      t: [h.t.slice(), h.T.slice(), h.t.map(() => params.current.Tt)],
      g: [g.r, g.g],
    });
  }, []);

  const resetRdf = useCallback(() => {
    if (sim.current) rdf.current = createRdf(sim.current.L, 50);
  }, []);

  const initialize = useCallback(() => {
    sim.current = initSystem({ n, density: rho, temperature: params.current.Tt, seed });
    e0.current = totalEnergy(sim.current);
    k0.current = kineticEnergy(sim.current);
    hist.current = { t: [], k: [], u: [], e: [], T: [] };
    resetRdf();
    setDiverged(false);
    sample();
    publish();
  }, [n, rho, seed, resetRdf, sample, publish]);

  useEffect(() => {
    initialize();
  }, [initialize]);

  // Autoplay unless reduced motion is requested.
  useEffect(() => {
    if (!prefersReducedMotion()) setRunning(true);
  }, []);

  // Energy reference restarts when the run becomes NVE; g(r) restarts when the target temperature changes.
  useEffect(() => {
    if (!thermo && sim.current) {
      e0.current = totalEnergy(sim.current);
      k0.current = kineticEnergy(sim.current);
      publish();
    }
  }, [thermo, publish]);
  useEffect(() => {
    resetRdf();
  }, [Tt, resetRdf]);

  // Pause while the widget is off screen or the tab is hidden.
  useEffect(() => {
    const el = wrapRef.current;
    let io: IntersectionObserver | null = null;
    if (el && 'IntersectionObserver' in window) {
      io = new IntersectionObserver((entries) => setOnScreen(entries.some((e) => e.isIntersecting)));
      io.observe(el);
    }
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    const mo = new MutationObserver(() => setThemeTick((t) => t + 1));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);

  const drawCanvas = useCallback(() => {
    const c = canvasRef.current;
    const s = sim.current;
    if (!c || !s) return;
    const css = getComputedStyle(document.documentElement);
    const v = (name: string, fb: string) => css.getPropertyValue(name).trim() || fb;
    const size = c.clientWidth;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(size * dpr)) {
      c.width = Math.round(size * dpr);
      c.height = Math.round(size * dpr);
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = v('--bg', '#ffffff');
    ctx.fillRect(0, 0, size, size);
    const scale = size / s.L;
    const rad = Math.max(1.5, 0.5 * scale);
    ctx.fillStyle = v('--accent', '#1a4fc4');
    ctx.strokeStyle = v('--bg', '#ffffff');
    ctx.lineWidth = 1;
    for (let i = 0; i < s.n; i++) {
      const x = s.pos[2 * i] * scale;
      const y = size - s.pos[2 * i + 1] * scale;
      // periodic copies near the edges so particles do not pop
      const xs = [x, ...(x < rad ? [x + size] : x > size - rad ? [x - size] : [])];
      const ys = [y, ...(y < rad ? [y + size] : y > size - rad ? [y - size] : [])];
      for (const px of xs)
        for (const py of ys) {
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, 2 * Math.PI);
          ctx.fill();
          ctx.stroke();
        }
    }
    // scale bar: 1 sigma
    ctx.strokeStyle = v('--text-muted', '#565e6b');
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, size - 10);
    ctx.lineTo(8 + scale, size - 10);
    ctx.stroke();
    ctx.fillStyle = v('--text-muted', '#565e6b');
    ctx.font = `12px ${v('--font-body', 'sans-serif')}`;
    ctx.fillText('σ', 12 + scale, size - 6);
  }, []);

  useEffect(() => {
    drawCanvas();
    const ro = new ResizeObserver(() => drawCanvas());
    if (canvasRef.current) ro.observe(canvasRef.current);
    return () => ro.disconnect();
  }, [drawCanvas, n, rho, themeTick]);

  // Main loop.
  useEffect(() => {
    if (!running || !visible || diverged) return;
    let raf = 0;
    let lastUi = 0;
    const frame = (now: number) => {
      const s = sim.current;
      if (!s) return;
      const { dt: h, thermo: th, Tt: target, spf: k } = params.current;
      for (let i = 0; i < k; i++) {
        velocityVerletStep(s, h);
        if (th) berendsenRescale(s, target, h, TAU);
        if (rdf.current && s.step % RDF_EVERY === 0) accumulateRdf(rdf.current, s);
      }
      const bad = !isFiniteState(s) || Math.abs(totalEnergy(s) / s.n) > 1e4;
      if (!bad) sample();
      drawCanvas();
      if (bad) {
        setDiverged(true);
        setRunning(false);
        publish();
        return;
      }
      if (now - lastUi > UI_MS) {
        lastUi = now;
        publish();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, visible, diverged, sample, publish, drawCanvas]);

  const eSeries = useMemo(
    () => [
      { label: '운동 에너지/N', color: '--track-simulation' },
      { label: '퍼텐셜 에너지/N', color: '--track-electronic-structure' },
      { label: '총 에너지/N', color: '--text' },
    ],
    [],
  );
  const tSeries = useMemo(
    () => [
      { label: '순간 온도 T*', color: '--track-simulation' },
      { label: '목표 온도', color: '--text-muted', width: 1 },
    ],
    [],
  );
  const gSeries = useMemo(() => [{ label: 'g(r)', color: '--accent', fill: true }], []);

  const driftPct = readout ? readout.drift * 100 : 0;

  return (
    <VizFrame title={title} hint={hint} question={question}>
      <div className="viz-controls">
        <div className="viz-control">
          <label htmlFor={`${uid}-n`}>입자 수 N</label>
          <select id={`${uid}-n`} value={n} onChange={(e) => setN(Number(e.target.value))}>
            {N_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="viz-control">
          <label htmlFor={`${uid}-rho`}>
            밀도 ρ* <span className="viz-value">{rho.toFixed(2)} σ⁻²</span>
          </label>
          <input id={`${uid}-rho`} type="range" min={0.1} max={0.8} step={0.05} value={rho} onChange={(e) => setRho(Number(e.target.value))} />
        </div>
        <div className="viz-control">
          <label htmlFor={`${uid}-T`}>
            목표 온도 T* <span className="viz-value">{Tt.toFixed(2)} ε/k<sub>B</sub></span>
          </label>
          <input id={`${uid}-T`} type="range" min={0.2} max={2} step={0.05} value={Tt} onChange={(e) => setTt(Number(e.target.value))} />
        </div>
        <div className="viz-control">
          <label htmlFor={`${uid}-dt`}>
            시간 간격 Δt <span className="viz-value">{dt.toFixed(3)} τ</span>
          </label>
          <input id={`${uid}-dt`} type="range" min={0.001} max={0.02} step={0.001} value={dt} onChange={(e) => setDt(Number(e.target.value))} />
        </div>
        <div className="viz-control">
          <label htmlFor={`${uid}-spf`}>
            프레임당 스텝 <span className="viz-value">{spf}</span>
          </label>
          <input id={`${uid}-spf`} type="range" min={1} max={20} step={1} value={spf} onChange={(e) => setSpf(Number(e.target.value))} />
        </div>
        <div className="viz-control ljmd-buttons">
          <label className="viz-check">
            <input type="checkbox" checked={thermo} onChange={(e) => setThermo(e.target.checked)} />
            열욕(Berendsen, τ<sub>T</sub> = {TAU})
          </label>
          <div className="ljmd-btnrow">
            <button type="button" className="viz-button ljmd-run" onClick={() => setRunning((r) => !r)} disabled={diverged} aria-pressed={running}>
              {running ? '정지' : '시작'}
            </button>
            <button type="button" className="viz-button" onClick={initialize}>
              초기화
            </button>
            <button type="button" className="viz-button" onClick={resetRdf}>
              g(r) 다시 모으기
            </button>
          </div>
        </div>
      </div>

      <div className="viz-grid-eq">
        <div ref={wrapRef}>
          <canvas
            ref={canvasRef}
            className="ljmd-canvas"
            role="img"
            aria-label={`주기 경계 상자 안의 입자 ${n}개(2차원, 밀도 ${rho.toFixed(2)}, 목표 온도 ${Tt.toFixed(2)}, 열욕 ${thermo ? '켜짐' : '꺼짐'}). 한 변 길이 ${sim.current ? sim.current.L.toFixed(2) : ''} σ. ${running ? '재생 중' : '정지'}.`}
          />
          <dl className="viz-readout ljmd-readout" aria-live="off">
            <div>
              <dt>스텝</dt>
              <dd className="ljmd-step">{readout?.step ?? 0}</dd>
            </div>
            <div>
              <dt>시간 t*</dt>
              <dd>{readout ? readout.time.toFixed(2) : '0'}</dd>
            </div>
            <div>
              <dt>순간 온도 T*</dt>
              <dd>{readout ? readout.T.toFixed(3) : '—'}</dd>
            </div>
            <div>
              <dt>총 에너지/N</dt>
              <dd>{readout ? formatSig(readout.ePer, 5) : '—'}</dd>
            </div>
            {thermo ? (
              <div className="ljmd-drift-note">
                <dt>총 에너지 표류</dt>
                <dd className="ljmd-drift" data-drift="hidden">
                  열욕이 켜져 있어 총 에너지는 보존되지 않습니다(표류는 열욕을 끈 NVE에서 표시)
                </dd>
              </div>
            ) : (
              <>
                <div>
                  <dt>총 에너지 표류 ΔE/E<sub>ref</sub></dt>
                  <dd className="ljmd-drift" data-drift={readout ? readout.drift : 0}>
                    {readout ? `${driftPct >= 0 ? '+' : '−'}${formatSig(Math.abs(driftPct), 3)} %` : '—'}
                  </dd>
                </div>
                <div>
                  <dt>ΔE/N</dt>
                  <dd>{readout ? formatSig(readout.dePer, 3) : '—'}</dd>
                </div>
              </>
            )}
            <div>
              <dt>압력 P*(비리얼)</dt>
              <dd>{readout ? formatSig(readout.P, 4) : '—'}</dd>
            </div>
          </dl>
          {diverged && (
            <p className="ljmd-alert" role="alert">
              수치 불안정: 에너지가 발산했습니다. Δt를 줄이고 초기화하세요.
            </p>
          )}
          <p className="viz-caption">
            환산 단위(σ = ε = m = k<sub>B</sub> = 1). 퍼텐셜은 r<sub>c</sub> = {LJ_RC}σ에서 잘라 0이 되도록 이동했고, 적분은 velocity Verlet입니다. 온도는 총 운동량을
            0으로 고정했으므로 T* = Σmv²/(2N − 2)로 계산합니다. 표류의 기준 E₀와 K₀는 초기화하거나 열욕을 끈 순간의 총·운동 에너지이고, E<sub>ref</sub> = max(|E₀|, K₀)입니다(총 에너지가 0에 가까울 때 |E₀|로만 나누면 비율이 의미를 잃기 때문).
            {thermo
              ? ' 지금은 열욕이 켜져 있어 총 에너지가 보존되지 않는 것이 정상입니다.'
              : ' 지금은 NVE(에너지 보존) 조건입니다.'}{' '}
            Berendsen 열욕은 속도를 조금씩 재조정해 온도를 목표로 끌어당길 뿐, 정준(NVT) 앙상블의 요동을 엄밀히 재현하지는 않습니다.
          </p>
        </div>
        <div className="ljmd-charts">
          <Chart
            data={series.e}
            series={eSeries}
            xLabel="시간 t*"
            yLabel="에너지/N (ε)"
            height={180}
            ariaLabel="입자당 운동·퍼텐셜·총 에너지의 시간 변화"
          />
          <ul className="viz-legend">
            {eSeries.map((s) => (
              <li key={s.label}>
                <span className="viz-swatch" style={{ background: `var(${s.color})` }} />
                {s.label}
              </li>
            ))}
          </ul>
          <Chart data={series.t} series={tSeries} xLabel="시간 t*" yLabel="T*" height={140} ariaLabel="순간 온도의 시간 변화" />
          <Chart
            data={series.g}
            series={gSeries}
            xLabel="r (σ)"
            yLabel="g(r)"
            height={160}
            ariaLabel="반지름 분포 함수 g(r)"
          />
          <p className="viz-caption">g(r)은 {RDF_EVERY}스텝마다 모은 평균이며 r ≤ L/2까지 그립니다. 같은 상자의 이상 기체라면 1입니다.</p>
        </div>
      </div>
    </VizFrame>
  );
}
