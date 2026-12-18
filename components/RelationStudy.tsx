'use client';
import { useState } from 'react';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { relationship, relations } from '@/lib/reading/match';
import { download } from './StudyLab';
export function RelationStudy({ a, b, analysis }: { a: ZiweiChart; b: ZiweiChart; analysis: string }) {
  const [mode, setMode] = useState<keyof typeof relations>('情侣');
  const [weights, setWeights] = useState([1, 1, 1, 1]);
  const start = Math.max(a.lunarInfo.lunarYear, b.lunarInfo.lunarYear, new Date().getFullYear());
  const r = relationship(a, b, mode, weights, start);
  const format = (x: (typeof r.years)[number]['left']) =>
    x.decade + '大限 · ' + (x.tags.join('、') || '本主题无直入四化');
  const effects = (d: (typeof r.domains)[number]) =>
    d.entries.map((x) => x.label + ' ' + (x.delta > 0 ? '+' : '') + x.delta).join('，') ||
    '无直接落点或共同主星';
  return (
    <details className="study relation">
      <summary>关系专题 · 自定义权重与十年对照</summary>
      <nav>
        {(Object.keys(relations) as (keyof typeof relations)[]).map((k) => (
          <button
            key={k}
            aria-pressed={mode === k}
            onClick={() => {
              setMode(k);
              setWeights([1, 1, 1, 1]);
            }}
          >
            {k}
          </button>
        ))}
      </nav>
      <h2>
        {mode} · 专题分 {r.score}
      </h2>
      <p>
        甲　{r.profiles[0]}
        <br />
        乙　{r.profiles[1]}
      </p>
      <p>
        起点 60 加四宫加权平均变化 {r.change.toFixed(2)}，四舍五入后限制在 0–100。两人同见主星加
        8，四化按禄 +8、权 +3、科 +5、忌 −8
        双向计算。仅比较此处规则，不改动基础合盘分，也不代表成功概率。
      </p>
      <div className="lab-grid">
        {r.domains.map((d, i) => (
          <section key={d.name}>
            <h3>
              {d.name} · {d.points > 0 ? '+' : ''}
              {d.points}
            </h3>
            <p>
              甲 {d.left.join('、')} / 乙 {d.right.join('、')}
            </p>
            <p>{effects(d)}</p>
            <label>
              权重 ×{d.weight}{' '}
              <input
                type="range"
                min="1"
                max="5"
                value={d.weight}
                onChange={(e) => setWeights(weights.map((n, j) => (j === i ? +e.target.value : n)))}
              />
            </label>
          </section>
        ))}
      </div>
      <h2>双方运限对照</h2>
      {r.years.map((y) => (
        <p key={y.year}>
          <b>
            {y.year}
            {y.sync ? ' · 大限同宫名' : ''}
          </b>
          <br />甲 {format(y.left)}
          <br />乙 {format(y.right)}
        </p>
      ))}
      <nav>
        <button
          onClick={() =>
            download(
              '合盘研读.md',
              [
                '# ' + mode + ' · 专题分 ' + r.score,
                ...r.profiles,
                ...r.domains.map((d) => d.name + ' 权重 ' + d.weight + ' · ' + effects(d)),
                ...r.years.map((y) => y.year + ' 甲 ' + format(y.left) + ' / 乙 ' + format(y.right)),
                analysis,
              ].join('\n\n'),
            )
          }
        >
          导出合盘 Markdown
        </button>
        <button
          onClick={() => download('合盘研读.json', JSON.stringify({ report: r, analysis }, null, 2))}
        >
          导出合盘 JSON
        </button>
      </nav>
    </details>
  );
}
