'use client';
import { simplified } from '@/lib/ziwei/script';
import type { Reading } from '@/lib/reading/report';
import { useState } from 'react';

export default function ClassicAudit({ audit, age }: { audit: Reading['classicAudit']; age: number }) {
  const [all, setAll] = useState(false);
  const [q, setQ] = useState('');
  const term = simplified(q.trim());
  const match = (x: { name: string; note: string }) => (x.name + x.note).includes(term);
  const visible = audit.natal.map((g) => ({
    ...g,
    items: g.items.filter((x) => match(x) && (all || q || x.matched)),
  }));
  const periods = audit.periods.filter((x) => match(x) && (all || q || x.windows.length));
  return (
    <details>
      <summary>《全书》四表 · 49 条逐项核对</summary>
      <p>
        前三表看本命，定杂局看大限及流年窗口。存疑条目按一种读法试算，不计入关系或校时分数。旧书格名不作个人评价。
      </p>
      <nav>
        <input
          type="search"
          aria-label="查格名或条件"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="查格名或条件"
        />
        <label>
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          包含未成格
        </label>
      </nav>
      {visible.every((g) => !g.items.length) && !periods.length && (
        <p>未查到条目，可勾选未成格或更换关键词。</p>
      )}
      {visible.map(
        (g) =>
          g.items.length > 0 && (
            <section key={g.table}>
              <h3>{g.table}</h3>
              {g.items.map((x) => (
                <p key={x.no}>
                  <b>
                    {x.no}. {x.name}
                  </b>{' '}
                  · {x.matched === null ? '当前安星法无法判定' : x.matched ? '符合' : '条件未满足'}
                  {x.status === 'disputed' ? '（存疑读法）' : ''}
                  <br />
                  {x.note}
                </p>
              ))}
            </section>
          ),
      )}
      {periods.length > 0 && <h3>定杂局 · 全部运限</h3>}
      {periods.map((x) => (
        <section key={x.no}>
          <b>
            {x.no}. {x.name}
          </b>{' '}
          · {x.unit}
          {x.status === 'disputed' ? '（存疑读法）' : ''}
          <p>{x.note}</p>
          {!x.windows.length && <p>未找到符合条件的时间段。</p>}
          {x.windows.map((w, i) => (
            <p key={i}>
              {w.startAge <= age && age <= w.endAge ? '◆ 当前 · ' : ''}
              {w.startAge}–{w.endAge} 岁 · {w.palaceName} {w.detail}
            </p>
          ))}
        </section>
      ))}
    </details>
  );
}
