'use client';
import { restore, type Archive } from '@/lib/ziwei/archive';
import ReadingFinder from './ReadingFinder';
import { profileLabel } from '@/lib/ziwei/profile';
import { Paths, Schools, Contrast, ExportStudy, download } from './StudyLab';
import { useState, useMemo, useEffect } from 'react';
import { TOPIC_LABEL, TOPIC_PALACE_NAME, type TopicKey } from '@/lib/ziwei/db-analysis';
import { BRANCHES } from '@/lib/ziwei/constants';
import { generateChart } from '@/lib/ziwei/algorithm';
import type { ZiweiChart } from '@/lib/ziwei/types';
import type { Selection } from '@/lib/reading/report';
import { clockCandidates, invariantPalaces, type Candidate } from '@/lib/reading/candidates';
import {
  stability,
  timeline,
  perspectives,
  rankHours,
  followUp,
  type LifeEvent,
} from '@/lib/reading/explore';
import { LifeGraph, CalendarTable } from './YearReview';
import { derive, major } from '@/lib/reading/rules';

const topics = Object.keys(TOPIC_LABEL) as TopicKey[];
type Props = {
  selectCandidate: (next: ZiweiChart, desc: string) => void;
  masked?: boolean;
  chart: ZiweiChart;
  s: Selection;
  change: (update: Partial<Selection>) => void;
};
type Snapshot = { title: string; text: string; at: string };
export function dossier(c: ZiweiChart, named = true) {
  const { year, month, day, hour, gender } = c.birthInfo;
  return (
    'ziwei:study:' +
    [year, month, day, hour, gender].join('-') +
    (c.birthInfo.unknownTime ? '-candidate' : '') +
    (c.birthInfo.leapMonthPolicy && c.birthInfo.leapMonthPolicy !== 'split'
      ? '-' + c.birthInfo.leapMonthPolicy
      : '') +
    (named && c.birthInfo.name?.trim() ? '@' + encodeURIComponent(c.birthInfo.name.trim()) : '')
  );
}
export function saveSnapshot(c: ZiweiChart, title: string, text: string) {
  const key = dossier(c) + ':notes';
  const rows: Snapshot[] = JSON.parse(localStorage.getItem(key) ?? '[]');
  localStorage.setItem(
    key,
    JSON.stringify([
      { title: title + ' · ' + profileLabel(c.birthInfo), text, at: new Date().toLocaleString('zh-CN') },
      ...rows,
    ]),
  );
  window.dispatchEvent(new Event('study-saved'));
}
function Journal({ chart, s, selectCandidate }: Pick<Props, 'chart' | 's' | 'selectCandidate'>) {
  const key = dossier(chart);
  const oldKey = dossier(chart, false);
  const [legacy, setLegacy] = useState<Archive>({});
  const [notes, setNotes] = useState<Snapshot[]>([]);
  const [events, setEvents] = useState<LifeEvent[]>([]);
  const [year, setYear] = useState(s.year);
  const [topic, setTopic] = useState(s.topic);
  const [holdout, setHoldout] = useState(false);
  const [until, setUntil] = useState('');
  const [question, setQuestion] = useState<ReturnType<typeof followUp>>();
  const [filter, setFilter] = useState('');
  const [weight, setWeight] = useState(1);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [replay, setReplay] = useState(-1);
  const [ranking, setRanking] = useState<ReturnType<typeof rankHours>>([]);
  const [preview, setPreview] = useState<number>();
  const [quiet, setQuiet] = useState(false);
  const [from, setFrom] = useState('00:00');
  const [to, setTo] = useState('23:59');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const test = stability(ranking);
  function clearComparison() {
    setRanking([]);
    setCandidates([]);
    setQuestion(undefined);
    setPreview(undefined);
    setError('');
  }
  function compare(list: Candidate[]) {
    clearComparison();
    if (!list.length) {
      setError('这一时段没有有效的当地钟表时间。');
      return;
    }
    const charts = list.map((x) => x.chart);
    const ranked = rankHours(charts, events);
    setCandidates(list);
    setRanking(ranked);
    if (ranked.length > 1 && ranked[0].matches.length)
      setQuestion(
        followUp(
          ranked.slice(0, 4).map((r) => charts[r.index]),
          events,
          Math.min(first + 119, first + chart.currentAge - 2),
        ),
      );
  }
  const first = chart.lunarInfo.lunarYear;
  useEffect(() => {
    function refresh() {
      try {
        if (oldKey !== key) {
          const rows: Archive = {};
          for (const field of [':events', ':notes', ':context']) {
            const raw = localStorage.getItem(oldKey + field);
            if (raw && raw !== '[]') rows[key + field] = raw;
          }
          setLegacy(rows);
        }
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
      clearComparison();
      setNote('');
    } catch {
      setError('保存失败，请检查浏览器可用空间。');
    }
  }
  return (
    <section>
      <h2>事件与时辰对照</h2>
      <p>
        按农历年记录真实经历。档案按姓名、排盘日期、性别和时支区分，明文保存在本浏览器。同名或未填写姓名且排盘资料相同时共用档案。备注默认不发给模型。
      </p>
      {Object.keys(legacy).length > 0 && (
        <details>
          <summary>发现同盘的旧版或未署名资料</summary>
          <p>可能属于其他人。确认属于当前姓名后再复制事件、解读和背景。原件保留，已有背景不覆盖。</p>
          <button
            onClick={() => {
              try {
                restore(localStorage, legacy);
                window.dispatchEvent(new Event('background-copied'));
                window.dispatchEvent(new Event('study-saved'));
                setLegacy({});
              } catch {
                setError('复制失败，请检查存储空间。');
              }
            }}
          >
            复制到当前档案
          </button>
        </details>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          write(
            [
              ...events,
              { year, topic, note, weight, holdout, quiet, endYear: until ? Number(until) : year },
            ],
            notes,
          );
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
          <input
            aria-label="事件最迟年份"
            type="number"
            min={year}
            max={first + 119}
            placeholder="最迟年份（选填）"
            value={until}
            onChange={(e) => setUntil(e.target.value)}
          />
          <label>
            <input type="checkbox" checked={holdout} onChange={(e) => setHoldout(e.target.checked)} />{' '}
            留作复核
          </label>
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
          <label>
            <input type="checkbox" checked={quiet} onChange={(e) => setQuiet(e.target.checked)} />
            该主题无明显变化
          </label>
          <button>保存事件</button>
        </nav>
      </form>
      {events.map((e, i) => (
        <p key={i}>
          {e.holdout ? '复核 · ' : ''}
          {e.quiet ? '平稳 · ' : ''}
          {e.year}
          {e.endYear && e.endYear !== e.year ? '–' + e.endYear : ''} · {TOPIC_LABEL[e.topic]}　{e.note}
          　×{e.weight ?? 1}　<button onClick={() => setReplay(i === replay ? -1 : i)}>复盘当年</button>
          　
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
      <h3>比较候选盘</h3>
      <p>
        可按出生当天的钟表时间逐分钟换算。按校正后的日期与时支合并同盘。时区沿用起盘设置，有历史时区时跳过不存在的时间，重复时段分别换算。起止时间均包含在内。
      </p>
      <nav>
        <label>
          最早{' '}
          <input
            type="time"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              clearComparison();
            }}
          />
        </label>
        <label>
          最晚{' '}
          <input
            type="time"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              clearComparison();
            }}
          />
        </label>
        <button
          onClick={() => {
            const minute = (v: string) => +v.slice(0, 2) * 60 + +v.slice(3);
            if (!from || !to || minute(from) > minute(to)) {
              setError('请在同一出生日期内选择有效的起止时间。');
              return;
            }
            compare(clockCandidates(chart, minute(from), minute(to)));
          }}
        >
          按钟表时间比较
        </button>
        <button
          onClick={() =>
            compare(
              BRANCHES.map((_, hour) => ({
                chart: generateChart({ ...chart.birthInfo, hour }),
                label: '',
              })),
            )
          }
        >
          比较十二时辰
        </button>
      </nav>
      <p>
        「比较十二时辰」固定校正后的排盘日。两种比较均先保留复核区间，其余同宫重叠记录按权重取舍。区间按符合记录的年份占比折算，平稳期按没有直接入宫计算。复核不加分。仅比较规则，分数不能确定出生时间。
      </p>
      {ranking.length > 0 && (
        <>
          <p>
            {ranking.length} 个候选 · {ranking[0].matches.length} 条用于排序，
            {ranking[0].validation.length} 条复核，{ranking[0].skipped} 条因重叠或超出共同年份范围跳过。
          </p>
          {!ranking[0].matches.length ? (
            <p>没有独立排序事件，候选按原顺序展示。</p>
          ) : ranking.length === 1 ? (
            <p>该范围只有一个候选，无法比较。</p>
          ) : test && test.tied > 1 ? (
            <p>最高分并列 {test.tied} 个候选，不区分先后。</p>
          ) : (
            test && (
              <p>
                逐条去掉排序事件后，
                {test.fragile.length
                  ? '以下事件会改变第一名或使其并列：' +
                    test.fragile.map((e) => e.year + ' 年 ' + TOPIC_LABEL[e.topic]).join('、')
                  : '第一名保持不变。'}{' '}
              </p>
            )
          )}
          {question && ranking[0].matches.length > 0 && (
            <p>
              可进一步回忆 {question.year} 年的{TOPIC_LABEL[question.topic]}是否有变化。优先比较的{' '}
              {Math.min(ranking.length, 4)} 个候选中有 {question.count} 个出现直接入宫。
            </p>
          )}
          <section>
            <h3>哪些宫位受时辰影响</h3>
            {invariantPalaces(candidates.map((x) => x.chart)).map((x) => (
              <p key={x.name}>
                {x.name} ·{' '}
                {x.variants.length === 1 ? '一致 ' + x.variants[0] : x.variants.length + ' 种主星组合'}
              </p>
            ))}
          </section>
          <p>切换候选会清空未保存对话，原盘档案仍保留。请先保存需要的解读。</p>
        </>
      )}
      {ranking.map((r) => (
        <details key={r.index}>
          <summary>
            {candidates[r.index].label ? candidates[r.index].label + ' · ' : ''}
            {BRANCHES[r.hour]}时 · 命中 {r.hits} / {r.matches.length} · 加权 {+r.score.toFixed(2)} 分
            {r.validation.length
              ? ' · 独立复核 ' + r.validation.filter((v) => v.matched).length + '/' + r.validation.length
              : ''}
          </summary>
          {[...r.matches, ...r.validation].map((m, i) => (
            <p key={i}>
              {m.holdout ? '复核 ' : ''}
              {m.quiet ? '平稳 ' : ''}符合 {m.matched}/{m.duration} 年 ·{m.year}
              {m.endYear && m.endYear !== m.year ? '–' + m.endYear : ''} · {TOPIC_LABEL[m.topic]} ×
              {m.weight ?? 1} · {m.signals.join('、') || '未见直接入宫'}
            </p>
          ))}
          <nav>
            <button onClick={() => setPreview(r.index)}>查看候选主星</button>
            <button
              onClick={() => {
                const x = candidates[r.index];
                selectCandidate(
                  { ...x.chart, birthInfo: { ...x.chart.birthInfo, unknownTime: true } },
                  x.label || BRANCHES[r.hour] + '时',
                );
              }}
            >
              用此候选看全盘
            </button>
          </nav>
          {preview === r.index && (
            <p>
              {candidates[r.index].chart.palaces
                .map((p) => p.name + (p.isEmpty ? '借' : '坐') + major(p).join('、'))
                .join(' · ')}
            </p>
          )}
        </details>
      ))}
      <h2>已保存的解读</h2>
      <nav>
        <input
          aria-label="搜索档案"
          placeholder="搜索标题或正文"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button
          onClick={() =>
            download('个人档案.json', JSON.stringify({ version: 1, key, events, notes }, null, 2))
          }
        >
          备份本盘
        </button>
        <label>
          合并备份{' '}
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                const d = JSON.parse(await file.text());
                if (
                  d.version !== 1 ||
                  (d.key !== key &&
                    !(
                      d.key === oldKey && window.confirm('旧版备份未区分姓名，确认属于当前命盘并合并？')
                    )) ||
                  !Array.isArray(d.notes) ||
                  !Array.isArray(d.events) ||
                  !d.notes.every((n: Snapshot) =>
                    [n.title, n.at, n.text].every((x) => typeof x === 'string'),
                  ) ||
                  !d.events.every(
                    (x: LifeEvent) =>
                      Number.isInteger(x.year) &&
                      x.year >= first &&
                      Number.isInteger(x.endYear ?? x.year) &&
                      (x.endYear ?? x.year) >= x.year &&
                      (x.endYear ?? x.year) < first + 120 &&
                      topics.includes(x.topic) &&
                      typeof x.note === 'string' &&
                      [1, 2, 3].includes(x.weight ?? 1) &&
                      (x.quiet === undefined || typeof x.quiet === 'boolean') &&
                      (x.holdout === undefined || typeof x.holdout === 'boolean'),
                  )
                )
                  throw Error();
                const merge = <T,>(a: T[], b: T[]) =>
                  Array.from(new Map([...a, ...b].map((x) => [JSON.stringify(x), x])).values());
                write(merge(events, d.events), merge(notes, d.notes));
              } catch {
                setError('请选择当前命盘的有效备份。');
              }
            }}
          />
        </label>
      </nav>
      <p>备份包含出生资料键、私人备注和已保存的对话，请妥善保管。</p>
      {!notes.length && <p>在右侧解读中点「保存本次解读」即可留存正文及本次对话。</p>}
      {notes.map(
        (n, i) =>
          (n.title + n.text).includes(filter) && (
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
          ),
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
function Report({ chart: c, s, masked }: Pick<Props, 'chart' | 's' | 'masked'>) {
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
          {masked
            ? '出生资料已隐藏'
            : '排盘日 ' +
              b.year +
              ' 年 ' +
              b.month +
              ' 月 ' +
              b.day +
              ' 日 · ' +
              BRANCHES[b.hour] +
              '时 · ' +
              (b.gender === 'male' ? '男' : '女')}{' '}
          · {c.wuxingJuName} · 命宫在{BRANCHES[c.mingGongBranch]} · 身宫在{BRANCHES[c.shenGongBranch]}
        </p>
        <p>
          {profileLabel(b)} {b.unknownTime ? '· 时辰待核实，当前为候选盘' : ''}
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
export default function StudyTools({ masked, chart, s, change, selectCandidate }: Props) {
  const [markers, setMarkers] = useState<LifeEvent[]>([]);
  const [tab, setTab] = useState('');
  const first = chart.lunarInfo.lunarYear;
  useEffect(() => {
    if (tab !== '人生曲线' && tab !== '十年时间轴') return;
    try {
      const all: LifeEvent[] = JSON.parse(localStorage.getItem(dossier(chart) + ':events') ?? '[]');
      setMarkers(
        all.map(({ year, endYear, topic, holdout }) => ({ year, endYear, topic, holdout, note: '' })),
      );
    } catch {
      setMarkers([]);
    }
  }, [chart, tab]);
  const [offset, setOffset] = useState(0);
  const start = Math.min(first + 110, Math.max(first, s.year - 4 + offset));
  const rows = useMemo(() => timeline(chart, s.topic, start, 10), [chart, s.topic, start]);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('');
  const [dense, setDense] = useState(false);
  const [related, setRelated] = useState(false);
  const [hits, setHits] = useState<{ title: string; href?: string; excerpt: string }[]>([]);
  const [status, setStatus] = useState('');
  return (
    <div className="explore">
      <nav className="no-print">
        {[
          '人生曲线',
          '十年时间轴',
          '年度月历',
          '飞化图',
          '双盘对照',
          '流派与古籍',
          '档案与校时',
          '搜本盘',
          '完整报告',
        ].map((t) => (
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
          {tab === '飞化图' && <Paths chart={chart} s={s} change={change} />}
          {tab === '双盘对照' && <Contrast chart={chart} s={s} change={change} />}
          {tab === '人生曲线' && <LifeGraph markers={markers} chart={chart} s={s} change={change} />}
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
                    {markers.some((e) => e.year <= x.year && (e.endYear ?? e.year) >= x.year) && (
                      <small>◆ 已记录</small>
                    )}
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
                    {markers
                      .filter((e) => e.year <= x.year && (e.endYear ?? e.year) >= x.year)
                      .map((e, i) => (
                        <span key={i}>
                          ◆ {TOPIC_LABEL[e.topic]}
                          {e.holdout ? '（复核）' : ''}{' '}
                        </span>
                      ))}
                    大限 {x.decade} · 小限 {x.small} · 太岁 {x.tai}
                  </p>
                </details>
              ))}
            </>
          )}
          {tab === '流派与古籍' && (
            <>
              <Schools chart={chart} s={s} />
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
                      '/api/classic-search?q=' +
                        encodeURIComponent(query.trim()) +
                        (dense
                          ? '&mode=dense' + (scope ? '&topic=' + scope : '')
                          : related
                            ? '&mode=related'
                            : ''),
                    );
                    if (!response.ok) {
                      setStatus((await response.json()).error || '检索失败');
                      return;
                    }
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
                  <label>
                    <input
                      type="checkbox"
                      disabled={dense}
                      checked={related && !dense}
                      onChange={(e) => setRelated(e.target.checked)}
                    />{' '}
                    关联检索及多书对照
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={dense}
                      onChange={(e) => setDense(e.target.checked)}
                    />{' '}
                    全库语义检索
                  </label>
                  {dense && (
                    <select
                      aria-label="限定摘要主题"
                      value={scope}
                      onChange={(e) => {
                        setScope(e.target.value);
                        setHits([]);
                      }}
                    >
                      <option value="">全部摘要主题</option>
                      {topics.map((t) => (
                        <option key={t} value={t}>
                          {TOPIC_LABEL[t]}
                        </option>
                      ))}
                    </select>
                  )}
                  <button>检索原文</button>
                </nav>
              </form>
              {dense && (
                <p>
                  检索已收录选段与去重摘要，仅发送搜索词及筛选主题。公开摘要来自{' '}
                  <a href="https://github.com/Renhuai123/ziwei-doushu/releases/tag/final-edition">
                    Ouranic · final-edition
                  </a>
                  （CC BY 4.0），相似性不能用于推断个人事件。
                </p>
              )}
              <p>{status}</p>
              {hits.map((h, i) => (
                <p key={i}>
                  {h.href ? (
                    <a href={h.href} target="_blank" rel="noreferrer">
                      <strong>{h.title} ↗</strong>
                    </a>
                  ) : (
                    <b>{h.title}</b>
                  )}
                  　{h.excerpt}
                </p>
              ))}
            </>
          )}
          {tab === '档案与校时' && <Journal chart={chart} s={s} selectCandidate={selectCandidate} />}
          {tab === '搜本盘' && (
            <ReadingFinder
              chart={chart}
              s={s}
              open={(patch) => {
                change(patch);
                setTab('');
                requestAnimationFrame(() =>
                  document.getElementById('board')?.scrollIntoView({ block: 'start' }),
                );
              }}
            />
          )}
          {tab === '完整报告' && (
            <>
              <nav className="no-print">
                <ExportStudy chart={chart} s={s} />
                <span>本地规则 · 十三主题 · 不含对话与私人备注</span>
              </nav>
              <Report masked={masked} chart={chart} s={s} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
