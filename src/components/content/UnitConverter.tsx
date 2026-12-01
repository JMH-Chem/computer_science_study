import { useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  ENERGY_UNITS,
  LENGTH_UNITS,
  UNIT_LABELS,
  convertEnergy,
  convertLength,
  formatSig,
  parseNumber,
  type EnergyUnit,
  type LengthUnit,
} from '../../lib/units';
import './placement.css';

type Kind = 'energy' | 'length';

export interface UnitConverterProps {
  /** Initial tab (default "energy"). */
  initialKind?: Kind;
}

const TABS: { kind: Kind; label: string }[] = [
  { kind: 'energy', label: '에너지' },
  { kind: 'length', label: '길이' },
];

const ENERGY_NOTE: Partial<Record<EnergyUnit, string>> = {
  K: '온도 환산 T = E/k_B',
  'cm-1': '파수',
};

/**
 * Energy / length unit converter (CODATA 2018, src/lib/units.ts). Shows the value in every unit at once,
 * with 6 significant digits. Usage: <UnitConverter client:visible />
 */
export default function UnitConverter({ initialKind = 'energy' }: UnitConverterProps) {
  const uid = useId();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [text, setText] = useState('1');
  const [energyUnit, setEnergyUnit] = useState<EnergyUnit>('Ha');
  const [lengthUnit, setLengthUnit] = useState<LengthUnit>('bohr');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const value = parseNumber(text);
  const valid = Number.isFinite(value);
  const units: readonly (EnergyUnit | LengthUnit)[] = kind === 'energy' ? ENERGY_UNITS : LENGTH_UNITS;
  const from = kind === 'energy' ? energyUnit : lengthUnit;
  const convert = (to: EnergyUnit | LengthUnit) =>
    kind === 'energy'
      ? convertEnergy(value, energyUnit, to as EnergyUnit)
      : convertLength(value, lengthUnit, to as LengthUnit);

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const next =
      e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    setKind(TABS[next].kind);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="uc">
      <div className="uc__tabs" role="tablist" aria-label="변환 종류">
        {TABS.map((t, i) => (
          <button
            key={t.kind}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${uid}-tab-${t.kind}`}
            aria-selected={kind === t.kind}
            aria-controls={`${uid}-panel`}
            tabIndex={kind === t.kind ? 0 : -1}
            className="uc__tab"
            onClick={() => setKind(t.kind)}
            onKeyDown={(e) => onTabKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${kind}`}>
        <div className="uc__inputs">
          <label className="uc__field">
            값
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={!valid}
              aria-describedby={`${uid}-err`}
            />
          </label>
          <label className="uc__field">
            단위
            {kind === 'energy' ? (
              <select value={energyUnit} onChange={(e) => setEnergyUnit(e.target.value as EnergyUnit)}>
                {ENERGY_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {UNIT_LABELS[u]}
                  </option>
                ))}
              </select>
            ) : (
              <select value={lengthUnit} onChange={(e) => setLengthUnit(e.target.value as LengthUnit)}>
                {LENGTH_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {UNIT_LABELS[u]}
                  </option>
                ))}
              </select>
            )}
          </label>
        </div>
        <p id={`${uid}-err`} className="uc__error" role="status">
          {valid ? '' : '숫자를 입력해 주세요. 예: 1, 0.0016, 1e-3'}
        </p>
        <table className="uc__table">
          <caption className="sr-only">입력한 값을 모든 단위로 나타낸 표(유효숫자 6자리)</caption>
          <thead>
            <tr>
              <th scope="col">값</th>
              <th scope="col">단위</th>
            </tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u} data-unit={u} data-from={u === from || undefined}>
                <td>{valid ? formatSig(convert(u)) : '—'}</td>
                <td>
                  {UNIT_LABELS[u]}
                  {kind === 'energy' && ENERGY_NOTE[u as EnergyUnit] ? (
                    <span className="muted small"> ({ENERGY_NOTE[u as EnergyUnit]})</span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="uc__foot">CODATA 2018 권장값 기준, 유효숫자 6자리로 표시합니다. kcal은 열화학 칼로리(1 kcal = 4.184 kJ)입니다.</p>
      </div>
    </div>
  );
}
