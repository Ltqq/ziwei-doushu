'use client';
import { useState, useMemo, useEffect } from 'react';
import { TOPIC_LABEL, TOPIC_PALACE_NAME, type TopicKey } from '@/lib/ziwei/db-analysis';
import { BRANCHES } from '@/lib/ziwei/constants';
import { generateChart } from '@/lib/ziwei/algorithm';
import type { ZiweiChart } from '@/lib/ziwei/types';
import type { Selection } from '@/lib/reading/report';
import { timeline, perspectives, rankHours, type LifeEvent } from '@/lib/reading/explore';
import { LifeGraph, CalendarTable } from './YearReview';
import { derive, major } from '@/lib/reading/rules';

const topics = Object.keys(TOPIC_LABEL) as TopicKey[];
type Props = { chart: ZiweiChart; s: Selection; change: (update: Partial<Selection>) => void };
type Snapshot = { title: string; text: string; at: string };
function dossier(c: ZiweiChart) {
  const { year, month, day, hour, gender } = c.birthInfo;
  return 'ziwei:study:' + [year, month, day, hour, gender].join('-');
}
export function saveSnapshot(c: ZiweiChart, title: string, text: string) {
  const key = dossier(c) + ':notes';
  const rows: Snapshot[] = JSON.parse(localStorage.getItem(key) ?? '[]');
  localStorage.setItem(
    key,
    JSON.stringify([{ title, text, at: new Date().toLocaleString('zh-CN') }, ...rows]),
  );
  window.dispatchEvent(new Event('study-saved'));
}
function Journal({ chart, s }: Pick<Props, 'chart' | 's'>) {
  const key = dossier(chart);
  const [notes, setNotes] = useState<Snapshot[]>([]);
  const [events, setEvents] = useState<LifeEvent[]>([]);
  const [year, setYear] = useState(s.year);
  const [topic, setTopic] = useState(s.topic);
  const [weight, setWeight] = useState(1);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [replay, setReplay] = useState(-1);
  const [ranking, setRanking] = useState<ReturnType<typeof rankHours>>([]);
  const [preview, setPreview] = useState<ZiweiChart>();
  const first = chart.lunarInfo.lunarYear;
  useEffect(() => {
    function refresh() {
      try {
        setNotes(JSON.parse(localStorage.getItem(key + ':notes') ?? '[]'));
        setEvents(JSON.parse(localStorage.getItem(key + ':events') ?? '[]'));
      } catch {
        setError('无法读取本地档案，请检查浏览器存储权限。');
      }
    }
    refresh();
    window.addEventListener('study-saved', refresh);
    return () => window.removeEventListener('study-saved', refresh);
  }, [key]);
  function write(events: LifeEvent[], notes: Snapshot[]) {
    try {
      localStorage.setItem(key + ':events', JSON.stringify(events));
      localStorage.setItem(key + ':notes', JSON.stringify(notes));
      setEvents(events);
      setNotes(notes);
      setError('');
      setReplay(-1);
      setRanking([]);
      setPreview(undefined);
      setNote('');
    } catch {
      setError('保存失败，请检查浏览器可用空间。');
    }
  }
  return (
    <section>
      <h2>事件与时辰对照</h2>
      <p>
        按农历年记录真实经历。档案与当前排盘日期、性别和时支关联，明文保存在本浏览器。同一排盘资料共享档案，备注不会传给模型。
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          write([...events, { year, topic, note, weight }], notes);
        }}
      >
        <nav>
          <input
            aria-label="事件年份"
            type="number"
            min={first}
            max={first + 119}
            required
            value={year || ''}
            onChange={(e) => setYear(+e.target.value)}
          />
          <select
            aria-label="事件主题"
            value={topic}
            onChange={(e) => setTopic(e.target.value as TopicKey)}
          >
            {topics.map((t) => (
              <option key={t} value={t}>
                {TOPIC_LABEL[t]}
              </option>
            ))}
          </select>
          <input
            maxLength={200}
            value={note}
            placeholder="备注，例如换工作"
            onChange={(e) => setNote(e.target.value)}
          />
          <select aria-label="事件权重" value={weight} onChange={(e) => setWeight(+e.target.value)}>
            <option value="1">普通 ×1</option>
            <option value="2">重要 ×2</option>
            <option value="3">关键 ×3</option>
          </select>
          <button>保存事件</button>
        </nav>
      </form>
      {events.map((e, i) => (
        <p key={i}>
          {e.year} · {TOPIC_LABEL[e.topic]}　{e.note}　×{e.weight ?? 1}　
          <button onClick={() => setReplay(i === replay ? -1 : i)}>复盘当年</button>　
          <button
            onClick={() =>
              write(
                events.filter((_, j) => i !== j),
                notes,
              )
            }
          >
            删除事件
          </button>
          {replay === i && (
            <span className="replay">
              {derive(chart, { year: e.year, topic: e.topic, view: 'liunian' }).text.replaceAll(
                '**',
                '',
              )}
            </span>
          )}
        </p>
      ))}
      <p>
        固定当前校正后的排盘日，比较十二时支。同年同宫取最高权重，大限、小限、太岁或流年四化任一直接入宫即算命中。按命中的权重之和排序。只用于比较，不能据此确定出生时间。
      </p>
      <nav>
        <button
          disabled={!events.length}
          onClick={() =>
            setRanking(
              rankHours(
                BRANCHES.map((_, hour) => generateChart({ ...chart.birthInfo, hour })),
                events,
              ),
            )
          }
        >
          比较十二时辰
        </button>
      </nav>
      {ranking.map((r) => (
        <details key={r.hour}>
          <summary>
            {BRANCHES[r.hour]}时 · 命中 {r.hits} / {r.matches.length} · 加权 {r.score} 分
          </summary>
          {r.matches.map((m, i) => (
            <p key={i}>
              {m.year} · {TOPIC_LABEL[m.topic]} ×{m.weight ?? 1} ·{' '}
              {m.signals.join('、') || '未见直接入宫'}
            </p>
          ))}
          <nav>
            <button onClick={() => setPreview(generateChart({ ...chart.birthInfo, hour: r.hour }))}>
              查看候选主星
            </button>
          </nav>
          {preview?.birthInfo.hour === r.hour && (
            <p>
              {preview.palaces
                .map((p) => p.name + (p.isEmpty ? '借' : '坐') + major(p).join('、'))
                .join(' · ')}
            </p>
          )}
        </details>
      ))}
      <h2>已保存的解读</h2>
      {!notes.length && <p>在右侧解读中点「保存本次解读」即可留存正文及本次对话。</p>}
      {notes.map((n, i) => (
        <details key={i}>
          <summary>
            {n.title} · {n.at}
          </summary>
          <article>{n.text.replaceAll('**', '')}</article>
          <nav>
            <button
              onClick={() =>
                write(
                  events,
                  notes.filter((_, j) => i !== j),
                )
              }
            >
              删除记录
            </button>
          </nav>
        </details>
      ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
function Report({ chart: c, s }: Pick<Props, 'chart' | 's'>) {
  const b = c.birthInfo;
  const first = c.lunarInfo.lunarYear;
  const start = Math.min(first + 110, Math.max(first, s.year - 4));
  return (
    <div className="folio">
      <section>
        <small>紫微斗数　/　个人研读报告</small>
        <h1>
          {s.year} 年 · {TOPIC_LABEL[s.topic]}
        </h1>
        <p>
          排盘日 {b.year} 年 {b.month} 月 {b.day} 日 · {BRANCHES[b.hour]}时 ·{' '}
          {b.gender === 'male' ? '男' : '女'} · {c.wuxingJuName} · 命宫在{BRANCHES[c.mingGongBranch]} ·
          身宫在{BRANCHES[c.shenGongBranch]}
        </p>
        <h2>十二宫星曜</h2>
        <div className="folio-grid">
          {c.palaces.map((p) => (
            <p key={p.branch}>
              <b>
                {p.name} · {BRANCHES[p.branch]}
              </b>
              　{p.isEmpty ? '借' : ''}
              {major(p).join('、')}{' '}
              {p.stars
                .filter((x) => x.siHua)
                .map((x) => x.name + '化' + x.siHua)
                .join('、')}
            </p>
          ))}
        </div>
        <h2>十年对照 · {TOPIC_LABEL[s.topic]}</h2>
        {timeline(c, s.topic, start, 10).map((x) => (
          <p key={x.year}>
            {x.year}　大限 {x.decade} · 小限 {x.small} · 太岁 {x.tai}　
            {x.signals.join('、') || '未见直接入宫'}
          </p>
        ))}
        <p>
          本报告由本地规则生成。星宫与四化资料改编自紫微研究（MIT）。仅供传统文化研读，不能用于医疗或投资决策。
        </p>
      </section>
      <CalendarTable chart={c} s={s} />
      {topics.map((topic, i) => {
        const r = derive(c, { topic, view: 'liunian', year: s.year });
        return (
          <section key={topic}>
            <small>
              紫微斗数　/　{s.year}　/　{String(i + 1).padStart(2, '0')}　{TOPIC_LABEL[topic]}
            </small>
            {r.text
              .split('\n\n')
              .map((line, j) =>
                line.startsWith('**') ? (
                  <h3 key={j}>{line.replaceAll('**', '').replace(/[【】]/g, '')}</h3>
                ) : (
                  <p key={j}>{line}</p>
                ),
              )}
          </section>
        );
      })}
      <section>
        <small>附录　/　{TOPIC_LABEL[s.topic]}</small>
        {perspectives(c, s.topic).map((x) => (
          <div key={x.name}>
            <h2>{x.name}</h2>
            {x.lines.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
export default function StudyTools({ chart, s, change }: Props) {
  const [tab, setTab] = useState('');
  const first = chart.lunarInfo.lunarYear;
  const [offset, setOffset] = useState(0);
  const start = Math.min(first + 110, Math.max(first, s.year - 4 + offset));
  const rows = useMemo(() => timeline(chart, s.topic, start, 10), [chart, s.topic, start]);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{ title: string; href: string; excerpt: string }[]>([]);
  const [status, setStatus] = useState('');
  return (
    <div className="explore">
      <nav className="no-print">
        {['人生曲线', '十年时间轴', '年度月历', '流派与古籍', '档案与校时', '完整报告'].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(tab === t ? '' : t);
              setOffset(0);
            }}
          >
            {t}
          </button>
        ))}
        {tab && <button onClick={() => setTab('')}>收起</button>}
      </nav>
      {tab && (
        <div className="toolbox">
          {tab === '人生曲线' && <LifeGraph chart={chart} s={s} change={change} />}
          {tab === '年度月历' && <CalendarTable chart={chart} s={s} change={change} />}
          {tab === '十年时间轴' && (
            <>
              <nav>
                <button disabled={start === first} onClick={() => setOffset(start - 10 - s.year + 4)}>
                  前十年
                </button>
                <strong>
                  {start} — {start + 9}
                </strong>
                <button
                  disabled={start === first + 110}
                  onClick={() => setOffset(start + 10 - s.year + 4)}
                >
                  后十年
                </button>
                <select
                  aria-label="时间轴主题"
                  value={s.topic}
                  onChange={(e) => change({ topic: e.target.value as TopicKey })}
                >
                  {topics.map((t) => (
                    <option key={t} value={t}>
                      {TOPIC_LABEL[t]}
                    </option>
                  ))}
                </select>
              </nav>
              <p>
                按农历年查看{TOPIC_PALACE_NAME[s.topic]}
                。色点表示直接入宫的条目数，和吉凶无关。点击年份查看流年解读。
              </p>
              <div className="year-strip">
                {rows.map((x) => (
                  <button
                    key={x.year}
                    aria-pressed={x.year === s.year}
                    onClick={() => {
                      setOffset(start - x.year + 4);
                      change({ year: x.year, view: 'liunian', date: undefined });
                    }}
                  >
                    <b>{x.year}</b>
                    <span>{x.age} 岁</span>
                    <span>{x.signals.length ? '●'.repeat(x.signals.length) : '—'}</span>
                  </button>
                ))}
              </div>
              {rows.map((x) => (
                <details key={x.year}>
                  <summary>
                    {x.year}　{x.signals.join('、') || '无直接入宫'}
                  </summary>
                  <p>
                    大限 {x.decade} · 小限 {x.small} · 太岁 {x.tai}
                  </p>
                </details>
              ))}
            </>
          )}
          {tab === '流派与古籍' && (
            <>
              <h2>{TOPIC_LABEL[s.topic]} · 同盘对读</h2>
              <div className="school-grid">
                {perspectives(chart, s.topic).map((x) => (
                  <section key={x.name}>
                    <h3>{x.name}</h3>
                    {x.lines.map((l) => (
                      <p key={l}>{l}</p>
                    ))}
                  </section>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setHits([]);
                  setStatus('正在检索…');
                  try {
                    const response = await fetch(
                      '/api/classic-search?q=' + encodeURIComponent(query.trim()),
                    );
                    if (!response.ok) throw Error();
                    const rows: typeof hits = await response.json();
                    setHits(rows);
                    setStatus(rows.length ? '' : '未找到，请尝试单颗星名或繁体字');
                  } catch {
                    setStatus('检索失败，请重试');
                  }
                }}
              >
                <nav>
                  <input
                    required
                    maxLength={24}
                    value={query}
                    placeholder="输入星名或古籍原词"
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <button>检索原文</button>
                </nav>
              </form>
              <p>{status}</p>
              {hits.map((h, i) => (
                <p key={i}>
                  <a href={h.href} target="_blank" rel="noreferrer">
                    <strong>{h.title} ↗</strong>
                  </a>
                  　{h.excerpt}
                </p>
              ))}
            </>
          )}
          {tab === '档案与校时' && <Journal chart={chart} s={s} />}
          {tab === '完整报告' && (
            <>
              <nav className="no-print">
                <button onClick={() => window.print()}>打印完整报告 / 保存 PDF</button>
                <span>本地规则 · 十三主题 · 不含对话与私人备注</span>
              </nav>
              <Report chart={chart} s={s} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
