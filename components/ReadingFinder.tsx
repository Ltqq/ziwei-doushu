'use client';
import { useState } from 'react';
import { TOPIC_LABEL, type TopicKey } from '@/lib/ziwei/db-analysis';
import type { Selection, ReadingSearch } from '@/lib/reading/report';
import type { ZiweiChart } from '@/lib/ziwei/types';
export default function ReadingFinder({
  chart,
  s,
  open,
}: {
  chart: ZiweiChart;
  s: Selection;
  open: (p: Partial<Selection>) => void;
}) {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<string>(s.topic);
  const [view, setView] = useState('');
  const [data, setData] = useState<ReadingSearch>();
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function search(start: number) {
    setError('');
    setBusy(true);
    const { year, month, day, hour, gender, geng, brightnessSchool, leapMonthPolicy } = chart.birthInfo;
    try {
      const r = await fetch('/api/reading-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birthInfo: { year, month, day, hour, gender, geng, brightnessSchool, leapMonthPolicy },
          query,
          topic: topic || undefined,
          view: view || undefined,
          offset: start,
        }),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error);
      setData(result);
      setOffset(start);
    } catch (e) {
      setData(undefined);
      setError((e as Error).message || '查询失败，请重试');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>搜本盘解读</h2>
      <p>
        在本实例按原词搜索本命、十二大限和 120
        个流年。每篇显示首次命中，未导入的篇目使用本地规则。不会检索私人备注或调用模型。
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search(0);
        }}
        onChange={() => setData(undefined)}
      >
        <fieldset disabled={busy}>
          <nav>
            <input
              aria-label="本盘关键词"
              maxLength={40}
              placeholder="例如 调动、文昌"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select aria-label="检索主题" value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option value="">全部主题</option>
              {(Object.keys(TOPIC_LABEL) as TopicKey[]).map((t) => (
                <option key={t} value={t}>
                  {TOPIC_LABEL[t]}
                </option>
              ))}
            </select>
            <select aria-label="检索运限" value={view} onChange={(e) => setView(e.target.value)}>
              <option value="">所有运限</option>
              <option value="mingpan">本命</option>
              <option value="daxian">大限</option>
              <option value="liunian">流年</option>
            </select>
            <button disabled={!query.trim()}>{busy ? '正在检索…' : '搜索解读'}</button>
          </nav>
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p role="status">
            {data.warning} 共 {data.total} 篇
            {data.total > 0 ? ' · 当前 ' + (offset + 1) + '–' + (offset + data.hits.length) : ''}
          </p>
          <nav>
            <button disabled={!offset || busy} onClick={() => search(offset - 20)}>
              上一页
            </button>
            <button disabled={offset + 20 >= data.total || busy} onClick={() => search(offset + 20)}>
              下一页
            </button>
          </nav>
          {data.hits.map((h) => (
            <article key={h.title} className="my-4">
              <button
                onClick={() =>
                  open({
                    ...h.selection,
                    year: h.selection.view === 'mingpan' ? s.year : h.selection.year,
                    date: undefined,
                    hour: undefined,
                  })
                }
              >
                {h.title} ↗
              </button>{' '}
              · {h.imported ? 'Ouranic · CC BY 4.0' : '本地规则'}
              <p>
                {h.before}
                <mark>{h.match}</mark>
                {h.after}
              </p>
            </article>
          ))}
          {data.hits.some((h) => h.imported) && (
            <a href="https://github.com/Renhuai123/ziwei-doushu/releases/tag/final-edition">
              公开版解读来源 · Ouranic（跨甲子年份已调整）
            </a>
          )}
        </>
      )}
    </section>
  );
}
