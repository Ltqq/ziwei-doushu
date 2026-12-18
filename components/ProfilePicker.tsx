'use client';
import { useState } from 'react';
import { brightnessTables, gengStars, type Profile, type Geng } from '@/lib/ziwei/profile';
import { SCHOOL_SIHUA_GENG_VARIANTS } from '@/lib/ziwei/school-data';

export default function ProfilePicker({
  value,
  onApply,
  disabled = false,
}: {
  value: Profile;
  onApply: (p: Profile) => void;
  disabled?: boolean;
}) {
  const [brightnessSchool, setSchool] = useState(value.brightnessSchool ?? 'QS');
  const [geng, setGeng] = useState(value.geng ?? 'GYWYT');
  const changed =
    brightnessSchool !== (value.brightnessSchool ?? 'QS') || geng !== (value.geng ?? 'GYWYT');
  return (
    <details className="study no-print my-3">
      <summary>调整排盘口径</summary>
      <nav>
        <label>
          主盘亮度表{' '}
          <select
            value={brightnessSchool}
            onChange={(e) => setSchool(e.target.value as typeof brightnessSchool)}
          >
            {brightnessTables.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          主盘庚干禄权科忌{' '}
          <select value={geng} onChange={(e) => setGeng(e.target.value as Geng)}>
            {(Object.keys(SCHOOL_SIHUA_GENG_VARIANTS) as Geng[]).map((k) => (
              <option key={k} value={k}>
                {gengStars(k).join('、')}
              </option>
            ))}
          </select>
        </label>
        <button disabled={!changed || disabled} onClick={() => onApply({ brightnessSchool, geng })}>
          应用口径
        </button>
        <button
          disabled={disabled}
          onClick={() => {
            setSchool('QS');
            setGeng('GYWYT');
            onApply({ brightnessSchool: 'QS', geng: 'GYWYT' });
          }}
        >
          恢复默认口径
        </button>
      </nav>
      <p>仅本次使用。更换口径会清空当前解读和未保存对话，请先保存。非默认口径停用公开例盘及分片断语。</p>
    </details>
  );
}
