import { useEffect, useId, useState } from 'react';
import { loadLevel, onLevelChange, setLevel } from '../../lib/progress';
import './progress.css';

const OPTIONS: { value: string; label: string }[] = [
  { value: '', label: '설정 안 함' },
  { value: '1', label: 'L1 입문' },
  { value: '2', label: 'L2 중수' },
  { value: '3', label: 'L3 고수' },
  { value: '4', label: 'L4 전문가' },
  { value: '5', label: 'L5 교수' },
];

/**
 * Header select for "내 레벨". Deeper blocks at or below this level open automatically
 * (see src/scripts/progress-apply.ts). Usage: <LevelSetting client:load />
 */
export default function LevelSetting() {
  const uid = useId();
  const [value, setValue] = useState('');

  useEffect(() => {
    const sync = () => setValue(String(loadLevel() ?? ''));
    sync();
    return onLevelChange(sync);
  }, []);

  return (
    <div className="level-setting">
      <label htmlFor={uid} className="level-setting__label">
        내 레벨
      </label>
      <select
        id={uid}
        className="level-setting__select"
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          setLevel(v === '' ? null : Number(v));
        }}
      >
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
