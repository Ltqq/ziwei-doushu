'use client';
import { useMemo, useState } from 'react';
import { annualCalendar } from '@/lib/reading/calendar';
import { timeline, type LifeEvent } from '@/lib/reading/explore';
import type { Selection } from '@/lib/reading/report';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { TOPIC_LABEL, type TopicKey } from '@/lib/ziwei/db-analysis';

type Props = { chart: ZiweiChart; s: Selection; change: (change: Partial<Selection>) => void };
const colors = ['var(--ac)', '#438f87', '#ad697b', '#7e80bf'];
const topics: TopicKey[] = ['career', 'wealth', 'love'];
export function LifeGraph({ chart, s, change, markers }: Props & { markers: LifeEvent[] }) {
  const first = chart.lunarInfo.lunarYear;
  const [span, setSpan] = useState(30);
  const start = Math.max(first, Math.min(first + 120 - span, s.year - Math.floor(span / 2)));
  const [compare, setCompare] = useState(true);
  const series = useMemo(
    () =>
      [s.topic, ...(compare ? topics.filter((t) => t !== s.topic) : [])].map((topic, i) => ({
        topic,
        color: colors[i],
        points: timeline(chart, topic, start, span),
      })),
    [chart, s.topic, start, span, compare],
  );
  const x = (i: number) => 30 + (i * 830) / (span - 1);
  const y = (n: number) => 192 - 24 * n;
  const active = s.year - start;
  return (
    <section className="curve">
      <nav>
        <h2>人生时间轴</h2>
        {[10, 30, 60, 120].map((n) => (
          <button key={n} aria-pressed={span === n} onClick={() => setSpan(n)}>
            {n} 年
          </button>
        ))}
        <label>
          <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />{' '}
          对照事业、财富与感情
        </label>
      </nav>
      <p>
        曲线高度表示该主题宫位被大限、小限、太岁和流年四化直接引动的条目数。点击曲线或拖动年份，还原当年的依据。高低不代表吉凶。
      </p>
      {markers.length > 0 && <p>竖色带标记已记录事件，紫色为复核事件。事件不改变曲线数值。</p>}
      <svg
        viewBox="0 0 890 218"
        role="img"
        aria-label="各主题直接入宫条目变化"
        style={{ width: '100%', cursor: 'crosshair' }}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((((e.clientX - box.left) * 890) / box.width - 30) * (span - 1)) / 830);
          change({ view: 'liunian', year: start + Math.min(span - 1, Math.max(0, i)), date: undefined });
        }}
      >
        {markers.map((e, i) => {
          const a = Math.max(0, e.year - start),
            b = Math.min(span - 1, (e.endYear ?? e.year) - start);
          if (a > b) return null;
          return (
            <rect
              key={i}
              x={x(a) - 3}
              y={14}
              width={x(b) - x(a) + 6}
              height={178}
              fill={e.holdout ? '#8551d2' : '#b47d24'}
              opacity=".32"
            >
              <title>
                {TOPIC_LABEL[e.topic]} · {e.year}–{e.endYear ?? e.year}
              </title>
            </rect>
          );
        })}
        {[0, 2, 4, 6].map((n) => (
          <g key={n}>
            <text x="6" y={y(n) + 5} fontSize={15} fill="currentColor">
              {n}
            </text>
            <path d={'M30 ' + y(n) + 'H860'} stroke="currentColor" opacity=".16" strokeDasharray="3 5" />
          </g>
        ))}
        {Array.from({ length: 5 }, (_, i) => Math.round((i * (span - 1)) / 4)).map((i) => (
          <text key={i} x={x(i)} y="214" fontSize="16" textAnchor="middle" fill="currentColor">
            {start + i}
          </text>
        ))}
        <path d={'M' + x(active) + ' 14V192'} stroke="currentColor" opacity=".4" />
        {[...series].reverse().map(({ topic, color, points }) => (
          <g key={topic}>
            <polyline
              stroke={color}
              fill="none"
              strokeWidth={topic === s.topic ? 2.6 : 1.5}
              opacity={topic === s.topic ? 1 : 0.6}
              strokeLinejoin="round"
              points={points.map((p, i) => x(i) + ',' + y(p.signals.length)).join(' ')}
            />
            <circle cx={x(active)} cy={y(points[active].signals.length)} r={5} fill={color} />
          </g>
        ))}
      </svg>
      {markers
        .filter((e) => e.year <= s.year && (e.endYear ?? e.year) >= s.year)
        .map((e, i) => (
          <p key={i}>
            ◆ {s.year} 年已记录 · {TOPIC_LABEL[e.topic]}
            {e.holdout ? '（复核）' : ''}
          </p>
        ))}
      <input
        aria-label="选择曲线年份"
        type="range"
        min={first}
        max={first + 119}
        value={s.year}
        onChange={(e) => change({ view: 'liunian', year: +e.target.value, date: undefined })}
      />
      <h3>
        {s.year} 年 · 虚岁 {s.year - first + 1}
      </h3>
      {series.map(({ topic, color, points }) => (
        <p key={topic}>
          <button onClick={() => change({ topic, view: 'liunian' })}>
            <span style={{ color }}>● </span>
            {TOPIC_LABEL[topic]}
          </button>
          　{points[active].signals.join(' · ') || '未见直接入宫'}
        </p>
      ))}
    </section>
  );
}

export function CalendarTable({
  chart,
  s,
  change,
}: {
  chart: ZiweiChart;
  s: Selection;
  change?: Props['change'];
}) {
  const { year, periods } = useMemo(
    () => annualCalendar(chart, s.topic, s.year),
    [chart, s.topic, s.year],
  );
  return (
    <section className="months">
      <small>
        农历年　/　{year.year}　/　{TOPIC_LABEL[s.topic]}
      </small>
      <h2>逐月研读</h2>
      <p>
        大限 {year.decade} · 小限 {year.small} · 太岁 {year.tai}。
        {year.signals.join('、') || '当年无直接入宫信号'}。日期为公历，闰月按十五日分段。
      </p>
      <div>
        {periods.map((m) => (
          <div key={m.date} className="month-entry">
            <div>
              <strong>
                {m.name} · {m.stemName}干
              </strong>
              <p>
                {m.date} 至 {m.end}
              </p>
            </div>
            <div>
              <b>
                流月入{m.palace} · {m.stars}
                {m.link ? ' · ' + m.link : ''}
              </b>
              <p>
                {m.marks.length ? m.marks.join('、') + '。' : ''}
                {m.advice}。
              </p>
            </div>
            {change && (
              <button
                onClick={() =>
                  change({ view: 'liunian', year: s.year, date: m.date, hour: s.hour ?? 0 })
                }
              >
                查看月初 →
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
