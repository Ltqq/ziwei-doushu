'use client';
import { profileLabel } from '@/lib/ziwei/profile';
import { useState } from 'react';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { BRANCHES } from '@/lib/ziwei/constants';
import { checkCore, flightStudy, traceRoute } from '@/lib/reading/paths';
import { derive, major } from '@/lib/reading/rules';
import { annual, timeline } from '@/lib/reading/explore';
import { annualCalendar } from '@/lib/reading/calendar';
import { TOPIC_LABEL, TOPIC_PALACE_NAME, type TopicKey } from '@/lib/ziwei/db-analysis';
import type { Selection } from '@/lib/reading/report';
import { generateChart } from '@/lib/ziwei/algorithm';

export function download(name: string, data: string) {
  const url = URL.createObjectURL(new Blob([data], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.download = name;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
type Props = { chart: ZiweiChart; s: Selection; change: (patch: Partial<Selection>) => void };
const marks = ['禄', '权', '科', '忌'];
const colors = ['#178265', '#ad792b', '#487db6', '#cd5454'];
const keys = Object.keys(TOPIC_LABEL) as TopicKey[];
const topicOf = (name: string) => keys.find((t) => TOPIC_PALACE_NAME[t] === name)!;
export function Paths({ chart: c, s, change }: Props) {
  const [mark, setMark] = useState('');
  const [back, setBack] = useState(false);
  const focus = TOPIC_PALACE_NAME[s.topic];
  const study = flightStudy(c, s.topic, s.year);
  const edges = (back ? study.incoming : study.outgoing).filter((e) => !mark || mark === e.mark);
  const at = (name: string) => {
    const i = (c.palaces.find((p) => p.name === name)!.branch * Math.PI) / 6;
    return [200 + 154 * Math.sin(i), 200 - 154 * Math.cos(i)];
  };
  const issues = checkCore(c);
  const [route, setRoute] = useState<import('@/lib/ziwei/types').SiHua[]>(['禄', '忌']);
  const traced = traceRoute(c, focus, route);
  return (
    <div className="lab-grid">
      <div>
        <nav>
          <button aria-pressed={!back} onClick={() => setBack(false)}>
            飞出
          </button>
          <button aria-pressed={back} onClick={() => setBack(true)}>
            飞入
          </button>
          {marks.map((m, i) => (
            <button
              key={m}
              style={{ color: colors[i] }}
              aria-pressed={mark === m}
              onClick={() => setMark(mark === m ? '' : m)}
            >
              化{m}
            </button>
          ))}
        </nav>
        <svg viewBox="0 0 400 400" className="wheel" aria-label="十二宫飞化图">
          <circle cx="200" cy="200" r="154" fill="none" stroke="currentColor" opacity=".22" />
          {edges.map((e, i) => {
            const [a, b] = at(e.source),
              [x, y] = at(e.dest);
            const color = colors[marks.indexOf(e.mark)];
            const qx = (a + x + 200) / 3 + ((i % 3) - 1) * 20,
              qy = (b + y + 200) / 3 + ((i % 3) - 1) * 20;
            return (
              <g key={i} stroke={color} fill="none" strokeWidth="2">
                <title>
                  {e.source} → {e.star}化{e.mark} → {e.dest}
                </title>
                {e.source === e.dest ? (
                  <circle cx={x} cy={y} r="30" strokeDasharray="3 3" />
                ) : (
                  <>
                    <path d={['M', a, b, 'Q', qx, qy, x, y].join(' ')} />
                    <path
                      d="M-8 -4L0 0L-8 4"
                      transform={
                        'translate(' +
                        x +
                        ' ' +
                        y +
                        ') rotate(' +
                        (Math.atan2(y - qy, x - qx) * 180) / Math.PI +
                        ') translate(-25 0)'
                      }
                    />
                  </>
                )}
              </g>
            );
          })}
          {c.palaces.map((p) => {
            const [x, y] = at(p.name);
            const active = focus === p.name;
            const select = () => change({ topic: topicOf(p.name) });
            return (
              <g
                key={p.name}
                role="button"
                tabIndex={0}
                onClick={select}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') select();
                }}
                style={{ cursor: 'pointer' }}
              >
                <circle
                  cx={x}
                  cy={y}
                  r="23"
                  stroke="var(--ac)"
                  fill={active ? 'var(--ac)' : 'var(--bg-page)'}
                />
                <text
                  x={x}
                  y={y + 5}
                  textAnchor="middle"
                  fontSize="14"
                  fill={active ? 'var(--bg-page)' : 'currentColor'}
                >
                  {p.name}
                </text>
              </g>
            );
          })}
        </svg>
        <p>点选宫位切换主题。箭头指向飞入宫，虚线环表示自化。再次点选四化可取消筛选。</p>
      </div>
      <section>
        <h2>
          {focus} · 宫干{back ? '飞入' : '飞出'}
        </h2>
        {!edges.length && <p>此筛选下没有对应飞化。</p>}
        {edges.map((e, i) => (
          <p key={i}>
            {e.source} →{' '}
            <b style={{ color: colors[marks.indexOf(e.mark)] }}>
              {e.star}化{e.mark}
            </b>{' '}
            → {e.dest}
            {e.dest === e.source ? '（自化）' : ''}
          </p>
        ))}
        <h2>{s.year} 年 · 本命与运限</h2>
        {['生年', '大限', '流年'].map((layer) => (
          <p key={layer}>
            {layer} ·{' '}
            {study.periods
              .filter((e) => e.source === layer)
              .map((e) => e.star + '化' + e.mark + '入' + e.dest)
              .join('、') || '无对应运限'}
          </p>
        ))}
        {study.lines.map((t) => (
          <p key={t}>{t}</p>
        ))}
        <p>飞星追踪单列研读，不作为三合格局的额外加减分。</p>
        <details>
          <summary>自选飞化路径 · 从{focus}起</summary>
          <nav>
            {(['禄', '权', '科', '忌'] as const).map((m) => (
              <button key={m} disabled={traced.cycle !== null} onClick={() => setRoute([...route, m])}>
                追化{m}
              </button>
            ))}
            <button
              disabled={!route.length}
              onClick={() => setRoute(route.slice(0, traced.path.length - 1))}
            >
              退一步
            </button>
            <button onClick={() => setRoute([])}>清空路径</button>
          </nav>
          {traced.path.map((e, i) => (
            <p key={i}>
              {i + 1}. {e.source} → {e.star}化{e.mark} → {e.dest}
            </p>
          ))}
          {traced.cycle !== null && (
            <p>回到{traced.cycle === 0 ? '起宫' : '第' + traced.cycle + '步落宫'}，停止重复追踪。</p>
          )}
        </details>
        <h2>独立算式核对</h2>
        <p>
          {issues.length
            ? '与农历算式有差异 · ' + issues.join('、')
            : '命身宫、五行局与十二宫主星落点一致。'}{' '}
          仅核对农历盘面，不含时区换算。
        </p>
      </section>
    </div>
  );
}
export function Contrast({ chart: c, s, change }: Props) {
  const first = c.lunarInfo.lunarYear;
  const [other, setOther] = useState(Math.min(first + 119, s.year + 1));
  const [hour, setHour] = useState((c.birthInfo.hour + 1) % 12);
  const [comparison, setComparison] = useState<ZiweiChart>();
  return (
    <>
      <h2>年度对照 · {TOPIC_LABEL[s.topic]}</h2>
      <nav>
        <select
          aria-label="对照主题"
          value={s.topic}
          onChange={(e) => change({ topic: e.target.value as TopicKey })}
        >
          {keys.map((k) => (
            <option key={k} value={k}>
              {TOPIC_LABEL[k]}
            </option>
          ))}
        </select>
        {[s.year, other].map((y, i) => (
          <select
            key={i}
            aria-label={'年份' + (i + 1)}
            value={y}
            onChange={(e) =>
              i
                ? setOther(+e.target.value)
                : change({ year: +e.target.value, view: 'liunian', date: undefined })
            }
          >
            {Array.from({ length: 120 }, (_, j) => (
              <option key={j} value={first + j}>
                {first + j} 年
              </option>
            ))}
          </select>
        ))}
      </nav>
      <div className="lab-grid">
        {[s.year, other].map((year, i) => {
          const a = annual(c, s.topic, year);
          return (
            <section key={i}>
              <h2>
                {year} · 虚岁 {a.age}
              </h2>
              <p>
                大限 {a.decade}　小限 {a.small}　太岁 {a.tai}
              </p>
              <p>{a.signals.join('、') || '本年未见直接引动'}</p>
              {flightStudy(c, s.topic, year)
                .lines.slice(1)
                .map((x) => (
                  <p key={x}>{x}</p>
                ))}
              <button onClick={() => change({ year, view: 'liunian', date: undefined })}>
                查看当年解读
              </button>
            </section>
          );
        })}
      </div>
      <h2>同一排盘日 · 时辰差异</h2>
      <nav>
        {BRANCHES[c.birthInfo.hour]}时 对照
        <select
          aria-label="对照时辰"
          value={hour}
          onChange={(e) => {
            setHour(+e.target.value);
            setComparison(undefined);
          }}
        >
          {BRANCHES.map((b, i) => (
            <option key={b} value={i}>
              {b}时
            </option>
          ))}
        </select>
        <button onClick={() => setComparison(generateChart({ ...c.birthInfo, hour }))}>比较宫位</button>
      </nav>
      {comparison && (
        <div className="lab-grid">
          {c.palaces.map((p) => {
            const q = comparison.palaces.find((x) => x.name === p.name)!;
            const line = (x: typeof p) =>
              BRANCHES[x.branch] + ' · ' + (x.isEmpty ? '借' : '坐') + major(x).join('、');
            return (
              <p key={p.name}>
                <b>{p.name}</b>　{line(p)} {line(p) === line(q) ? '（相同）' : ' → ' + line(q)}
              </p>
            );
          })}
        </div>
      )}
    </>
  );
}
export function ExportStudy({ chart: c, s }: Pick<Props, 'chart' | 's'>) {
  const [kind, setKind] = useState('专题');
  function save(json: boolean) {
    const title = kind + '研读 · ' + s.year + ' 年 · ' + TOPIC_LABEL[s.topic];
    const rows: { title: string; text: string }[] = [];
    if (kind === '十年') {
      const start = Math.min(s.year, c.lunarInfo.lunarYear + 110);
      for (const y of timeline(c, s.topic, start, 10))
        rows.push({
          title: y.year + ' 年',
          text: derive(c, { ...s, year: y.year, view: 'liunian' }).text,
        });
    } else if (kind === '年度') {
      rows.push({ title: '年度', text: derive(c, { ...s, view: 'liunian' }).text });
      for (const m of annualCalendar(c, s.topic, s.year).periods)
        rows.push({
          title: m.name + ' ' + m.date + ' 至 ' + m.end,
          text: [m.palace, m.stars, ...m.marks, m.advice].join(' · '),
        });
    } else
      for (const topic of kind === '全盘' ? keys : [s.topic]) {
        const r = derive(c, { ...s, topic });
        rows.push({ title: TOPIC_LABEL[topic], text: r.text });
        if (kind === '研究')
          rows.push({
            title: '判断依据',
            text: r.layers
              .flatMap((l) => l.findings.map((f) => [l.name, f.rule, f.where, f.detail].join(' · ')))
              .join('\n'),
          });
      }
    const note =
      (c.birthInfo.unknownTime ? '时辰待核实，当前为候选盘。' : '') +
      profileLabel(c.birthInfo) +
      '。仅供传统文化研读。未包含姓名、出生地及私人笔记，年份与盘面仍可能关联个人。';
    download(
      kind + '研读.' + (json ? 'json' : 'md'),
      json
        ? JSON.stringify({ title, note, rows }, null, 2)
        : ['# ' + title, note, ...rows.map((r) => '## ' + r.title + '\n\n' + r.text)].join('\n\n'),
    );
  }
  return (
    <nav className="no-print">
      <select aria-label="报告类型" value={kind} onChange={(e) => setKind(e.target.value)}>
        {['专题', '全盘', '年度', '十年', '研究'].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <button onClick={() => save(false)}>导出 Markdown</button>
      <button onClick={() => save(true)}>导出 JSON</button>
      <button onClick={() => window.print()}>打印完整报告</button>
    </nav>
  );
}

import {
  schoolStarBrightness,
  SCHOOL_SIHUA_GENG_VARIANTS,
  SCHOOL_STAR_ID_TO_NAME,
  type BrightnessSchool,
} from '@/lib/ziwei/school-data';
export function Schools({ chart: c, s }: Pick<Props, 'chart' | 's'>) {
  const [school, setSchool] = useState<BrightnessSchool>('ZZ');
  const [geng, setGeng] = useState<keyof typeof SCHOOL_SIHUA_GENG_VARIANTS>('GYWTY');
  const stars = SCHOOL_SIHUA_GENG_VARIANTS[geng].slice(1).map((id) => SCHOOL_STAR_ID_TO_NAME[id]);
  const changed = c.palaces.flatMap((p) =>
    p.stars.flatMap((t) => {
      const a = schoolStarBrightness(t.name, p.branch, 'QS'),
        b = schoolStarBrightness(t.name, p.branch, school);
      return a === b ? [] : [p.name + ' ' + t.name + ' ' + (a ?? '未列') + ' → ' + (b ?? '未列')];
    }),
  );
  const affected = c.palaces.filter((p) => p.stem === 6).map((p) => p.name);
  return (
    <details>
      <summary>对照亮度表与庚干四化</summary>
      <nav>
        <label>
          与全书表 QS 对照{' '}
          <select value={school} onChange={(e) => setSchool(e.target.value as BrightnessSchool)}>
            {['XD1', 'XD2', 'ZZ'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          庚干口径{' '}
          <select value={geng} onChange={(e) => setGeng(e.target.value as typeof geng)}>
            {Object.entries(SCHOOL_SIHUA_GENG_VARIANTS).map(([id, line]) => (
              <option key={id} value={id}>
                {line
                  .slice(1)
                  .map((i) => SCHOOL_STAR_ID_TO_NAME[i])
                  .join('、')}
              </option>
            ))}
          </select>
        </label>
      </nav>
      <p>只列出变化的亮度，共 {changed.length} 处。未列表示表中没有该值。</p>
      <p>{changed.join('；')}</p>
      <p>
        庚干关联 ·{' '}
        {[
          c.lunarInfo.yearStem === 6 ? '生年' : '',
          (s.year - 4) % 10 === 6 ? '所选流年' : '',
          ...affected.map((n) => n + '宫干'),
        ]
          .filter(Boolean)
          .join('、')}
      </p>
      <p>
        {stars
          .map(
            (star, i) =>
              star +
              '化' +
              marks[i] +
              '入' +
              c.palaces.find((p) => p.stars.some((t) => t.name === star))?.name,
          )
          .join('、')}
      </p>
      <p>这里仅对照不同表的落点，主盘和解读沿用原配置。</p>
    </details>
  );
}
