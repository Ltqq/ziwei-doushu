'use client';
import { useHistory } from '@/lib/ziwei/history';
import { useState } from 'react';
import BirthForm from './BirthForm';
import type { ComponentProps } from 'react';
export default function Recall({ side, ...props }: ComponentProps<typeof BirthForm> & { side: string }) {
  const { history } = useHistory();
  const [id, choose] = useState('');
  return (
    <>
      {history.length > 0 && (
        <label>
          {side} · 最近命盘
          <select
            aria-label={side + '最近命盘'}
            value={id}
            onChange={(e) => choose(e.target.value)}
            style={{ maxWidth: '100%' }}
          >
            <option value="">手工填写</option>
            {history.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label} ·{' '}
                {h.form.unknownTime ? '时辰未知' : h.form.clockHour + '时' + h.form.clockMinute + '分'}
              </option>
            ))}
          </select>
        </label>
      )}
      <BirthForm key={id} initialData={history.find((h) => h.id === id)?.form} {...props} />
    </>
  );
}
