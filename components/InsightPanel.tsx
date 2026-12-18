'use client';
import type { LifeEvent } from '@/lib/reading/explore';
import ClassicAudit from './ClassicAudit';
import { corpusCompatible } from '@/lib/ziwei/profile';
import { useEffect, useState, useRef } from 'react';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { TOPIC_LABEL, type TopicKey } from '@/lib/ziwei/db-analysis';
import type { Selection, Reading } from '@/lib/reading/report';
import { saveSnapshot, dossier } from './StudyTools';
import bodyMetrics from '@/docs/body-metrics.json';
import templates from '@/docs/template-metrics.json';
import { events } from '@/lib/reading/events';

function Article({ text }: { text: string }) {
  return (
    <article>
      {text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}
    </article>
  );
}

type Message = { role: 'user' | 'assistant'; content: string };
export default function InsightPanel({
  chart,
  selection,
  selectTopic,
}: {
  chart: ZiweiChart;
  selection: Selection;
  selectTopic: (topic: TopicKey) => void;
}) {
  const [reading, setReading] = useState<
    Reading & { ai: boolean; review: boolean; webImport: boolean }
  >();
  const [importing, setImporting] = useState(false);
  const [refresh, reload] = useState(0);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [traces, setTraces] = useState<string[]>([]);
  const [experimental, setExperimental] = useState(false);
  const [style, setStyle] = useState('详细');
  const [stats, setStats] = useState('');
  const [localEvents, setLocalEvents] = useState<LifeEvent[]>([]);
  const [memory, setMemory] = useState('');
  const [includeMemory, setIncludeMemory] = useState(false);
  const [memoryStatus, setMemoryStatus] = useState('');
  const memoryKey = dossier(chart) + ':context';
  useEffect(() => {
    function readBackground() {
      try {
        setMemory(localStorage.getItem(memoryKey) ?? '');
      } catch {
        setMemoryStatus('本机存储不可用');
      }
    }
    readBackground();
    window.addEventListener('background-copied', readBackground);
    return () => window.removeEventListener('background-copied', readBackground);
  }, [memoryKey]);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const { year, month, day, hour, gender } = chart.birthInfo;
  const body = JSON.stringify({
    birthInfo: {
      year,
      month,
      day,
      hour,
      gender,
      unknownTime: chart.birthInfo.unknownTime,
      geng: chart.birthInfo.geng,
      brightnessSchool: chart.birthInfo.brightnessSchool,
      leapMonthPolicy: chart.birthInfo.leapMonthPolicy,
    },
    selection: { ...selection, experimental },
  });
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetch('/api/reading', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: controller.signal,
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.error);
        setReading(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => {
      controller.abort();
      active.current?.abort();
    };
  }, [body, refresh]);
  useEffect(() => {
    if (messages.length) bottom.current?.scrollIntoView({ block: 'nearest' });
  }, [messages]);

  async function importReading() {
    setImporting(true);
    try {
      const response = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (!response.ok) throw Error((await response.json()).error);
      reload(refresh + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(false);
    }
  }

  async function ask(content: string, retry = false) {
    if (busy || !content.trim()) return;
    const next: Message[] = [
      ...(retry
        ? messages.slice(
            0,
            messages.findLastIndex((m) => m.role === 'user'),
          )
        : messages),
      { role: 'user', content },
    ];
    const controller = new AbortController();
    active.current = controller;
    setMessages(next);
    setStats('');
    setInput('');
    setTraces([]);
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...JSON.parse(body),
          memory: includeMemory ? memory : undefined,
          messages: next.slice(-18).map((m) => ({ ...m, content: m.content.slice(0, 6000) })),
          review,
          style,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw Error((await res.json()).error);
      let answer = '';
      for await (const chunk of events(res.body)) {
        if (chunk.metrics) {
          const m = chunk.metrics;
          setStats(
            (m.model ? m.model + ' · ' : '') +
              '总耗时 ' +
              (m.elapsed / 1000).toFixed(1) +
              ' 秒 · 主模型 ' +
              m.requests +
              ' 次 · ' +
              (m.reported === m.requests
                ? '输入 ' +
                  m.prompt +
                  ' / 输出 ' +
                  m.completion +
                  ' tokens' +
                  (m.cost != null ? ' · 估算 ¥' + m.cost.toFixed(5) : '')
                : '未返回完整用量'),
          );
          continue;
        }
        if (chunk.trace) {
          setTraces((x) => [...x, chunk.trace]);
          continue;
        }
        answer += chunk.delta.text;
        setMessages([...next, { role: 'assistant', content: answer }]);
      }
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="card-glass flex flex-col min-h-0 min-w-0 h-[min(44rem,80dvh)] study-panel">
      <div className="flex-shrink-0 topics no-print">
        {(Object.keys(TOPIC_LABEL) as TopicKey[]).map((key) => (
          <button key={key} aria-pressed={selection.topic === key} onClick={() => selectTopic(key)}>
            {TOPIC_LABEL[key]}
          </button>
        ))}
      </div>
      <div className="overflow-y-auto overscroll-contain min-h-0 grow px-5 pb-5" aria-live="polite">
        {!reading && !error && <p>正在读取盘面…</p>}
        {reading && (
          <>
            <p>
              {reading.source} · {reading.title}
            </p>
            <h2>
              {reading.topic}
              {selection.focus ? ' / ' + selection.focus : ''}
            </h2>
            <div className="no-print">
              <button
                disabled={busy}
                onClick={() => {
                  try {
                    saveSnapshot(
                      chart,
                      reading.topic + ' · ' + reading.title,
                      [
                        reading.source,
                        reading.text,
                        ...reading.periods,
                        ...messages.map((m) => (m.role === 'user' ? '问' : '答') + ' · ' + m.content),
                      ].join('\n\n'),
                    );
                    setSaved('已存入本机档案');
                  } catch {
                    setSaved('浏览器存储不可用或空间不足');
                  }
                }}
              >
                保存本次解读
              </button>{' '}
              {saved}
            </div>
            {reading.overlay && <p>叠盘四化 · {reading.overlay}</p>}
            {reading.periods.length > 0 && (
              <section>
                <h3>{selection.date} · 移宫</h3>
                {reading.periods.map((line) => (
                  <Article key={line} text={line} />
                ))}
              </section>
            )}
            {!reading.imported && selection.topic !== 'health' && (
              <label className="no-print">
                <input
                  type="checkbox"
                  checked={experimental}
                  disabled={busy}
                  onChange={(e) => setExperimental(e.target.checked)}
                />{' '}
                加入主星倾向导语（实验）
              </label>
            )}
            {reading.warning && <p role="status">{reading.warning}</p>}
            <Article text={reading.text} />
            <details>
              <summary>格局条件与运限对照 · {selection.year}</summary>
              {reading.patternReview.differences.map((t) => (
                <p key={t}>{t}</p>
              ))}
              <h3>定杂局 · 当前运限</h3>
              {reading.patternReview.windows.length === 0 && <p>所选年份没有符合条件的运限格。</p>}
              {reading.patternReview.windows.map((x, i) => (
                <p key={i}>
                  {x.name} · {x.unit} {x.startAge}–{x.endAge} 岁 · {x.palaceName}
                  {x.status === 'disputed' ? '（存疑读法）' : ''} {x.detail}
                </p>
              ))}
              <ClassicAudit
                audit={reading.classicAudit}
                age={selection.year - chart.lunarInfo.lunarYear + 1}
              />
              <h3>常用组合 · 宽松口径</h3>
              <p>按命宫三方四正实坐星曜核对五组基本条件。缺项列出未满足的条件。</p>
              {reading.patternReview.checks.map((x) => (
                <p key={x.name}>
                  {x.name} ·{' '}
                  {x.missing.length ? '缺 ' + x.missing.join('、') : '具备 ' + x.required.join('、')}
                </p>
              ))}
              <p>以下列出已识别格局涉及宫位与大限、太岁及运限四化的交集。交集不代表格局必然应验。</p>
              {reading.patternReview.contacts.map((x, i) => (
                <p key={i}>
                  {x.name} · {x.touches.join('、') || '无直接交集'}
                  {x.breaking.length ? '。限制 ' + x.breaking.join('、') : ''}
                </p>
              ))}
            </details>

            <details>
              <summary>公开语料 · 模板与判档分布</summary>
              <p>
                Ouranic 本命「{reading.topic}」共{' '}
                {templates[selection.topic].rows.toLocaleString('zh-CN')} 条摘要，按原文去重后{' '}
                {templates[selection.topic].distinct} 种。最常见的一句重复{' '}
                {templates[selection.topic].most_frequent} 次。
              </p>
              {reading.local.layers.slice(1).map((layer) => {
                const annual = layer.name.includes('小限');
                const stats: Record<string, Record<string, number>> = annual
                  ? bodyMetrics.year
                  : bodyMetrics.decade;
                const group = stats[layer.palace];
                if (!group) return null;
                const n = Object.values(group).reduce((a, b) => a + b, 0);
                return (
                  <p key={layer.name}>
                    {layer.name} 落{layer.palace} · 公开库中同落宫的 {n.toLocaleString('zh-CN')}{' '}
                    段，常见判档为{' '}
                    {Object.entries(group)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 3)
                      .map(([grade, size]) => grade + ' ' + ((100 * size) / n).toFixed(1) + '%')
                      .join('、')}
                    。
                  </p>
                );
              })}
              <p>
                统计同一段运限共用的整格判档，按每段末个主题抽取一次。仅描述文库分布，不用于给个人打分。
              </p>
            </details>
            {reading.imported && reading.text !== reading.local.text && (
              <details>
                <summary>对照本地规则解读</summary>
                <Article text={reading.local.text} />
              </details>
            )}
            {reading.local.research.length > 0 && (
              <details>
                <summary>公开文本统计 · {reading.local.research.length} 项</summary>
                {reading.local.research.map((r) => {
                  const [yes, total, ref, n] = r.holdout;
                  return (
                    <p key={r.feature}>
                      {r.feature} · 留出组 {total} 条中有 {yes} 条提到「{r.tag}」（
                      {((yes * 100) / total).toFixed(1)}%），
                      {r.feature.includes('/') ? '同主星组合' : '该主题全部样本'}为{' '}
                      {((ref * 100) / n).toFixed(1)}%。
                    </p>
                  );
                })}
                <p>仅统计 Ouranic 本命摘要的提及频率，不能用来预测事件概率。</p>
              </details>
            )}
            {reading.examples && (
              <details>
                <summary>本盘摘要与相似盘</summary>
                <p>本盘 · {reading.examples.quote}</p>
                {reading.examples.similar.map((x) => (
                  <p key={x.k}>
                    {x.k} · 十二宫实坐主星相同。{reading.examples!.palace}
                    的星曜差异（含亮度与四化） · 对方独有 {x.added.join('、') || '无'}，本盘独有{' '}
                    {x.absent.join('、') || '无'}。<br />
                    {x.quote}
                  </p>
                ))}
                <p>
                  每个已索引分片按相同主星结构选一张代表盘，最多展示两个同宫星曜与摘要均有差异的样本。摘要摘自{' '}
                  <a href="https://github.com/Renhuai123/ziwei-doushu/releases/tag/final-edition">
                    Ouranic final-edition
                  </a>
                  （CC BY 4.0，节选）。
                </p>
              </details>
            )}
            <details>
              <summary>本地判断依据 · {reading.local.layers.length} 层</summary>
              {reading.local.layers.map((layer) => (
                <section key={layer.name}>
                  <strong>
                    {layer.name} · {layer.palace} · {layer.tone}
                  </strong>
                  {layer.findings.map((f, i) => (
                    <p key={i}>
                      {f.where} · {f.rule} · {f.detail}
                    </p>
                  ))}
                </section>
              ))}
              <p>
                主星宫义与四化参考 <a href="https://github.com/dawang20250107/ziweidoushu">紫微研究</a>
                。传统文化解读仅供参考。
              </p>
            </details>
            <details open>
              <summary>三方四正</summary>
              {reading.lines.map((x) => (
                <p key={x} style={{ whiteSpace: 'pre-line' }}>
                  {x}
                </p>
              ))}
            </details>
            {reading.patterns.length > 0 && (
              <details>
                <summary>命盘格局 · {reading.patterns.length}</summary>
                {reading.patterns.map((x) => (
                  <p key={x} style={{ whiteSpace: 'pre-line' }}>
                    {x}
                  </p>
                ))}
              </details>
            )}
            {reading.sources.length > 0 && (
              <details>
                <summary>主星相关古籍节选</summary>
                {reading.sources.map((x) => (
                  <p key={x} style={{ whiteSpace: 'pre-line' }}>
                    {x}
                  </p>
                ))}
              </details>
            )}
            {!corpusCompatible(chart.birthInfo) ? (
              <p>非默认排盘口径 · 仅使用本地解读。</p>
            ) : reading.imported ? (
              <p>
                解读来源{' '}
                <a href="https://github.com/Renhuai123/ziwei-doushu/releases/tag/final-edition">
                  Ouranic · final-edition
                </a>
                （CC BY 4.0，跨甲子年份已按虚岁调整，天纪引文另计）。
              </p>
            ) : (
              <details>
                <summary>导入 Ouranic 公开解读</summary>
                {reading.webImport && (
                  <button disabled={importing} onClick={importReading}>
                    {importing ? '正在导入，请稍候…' : '从 GitHub 下载分片并导入本盘（约 640 MB）'}
                  </button>
                )}
                <p>
                  命令行导入方式（Docker 请在命令前加 docker compose exec ziwei），首次下载约 640 MB。
                </p>
                <code>node scripts/import-readings.mjs {reading.key}</code>
                <button onClick={() => reload(refresh + 1)}>重新读取</button>
              </details>
            )}
            <p>仅供传统文化研读。切换主题或运限将开启新对话。</p>
          </>
        )}
        {messages.map((m, i) => (
          <div key={i} className={'chat-' + m.role}>
            <h3>{m.role === 'user' ? '我的问题' : 'AI 解读'}</h3>
            <Article text={m.content} />
          </div>
        ))}
        {error && <p role="alert">{error}</p>}
        <div ref={bottom} />
      </div>
      <div className="flex-shrink-0 study-chat no-print">
        {reading?.ai ? (
          <>
            {stats && <p>{stats}</p>}
            <details>
              <summary>本盘长期背景{includeMemory ? ' · 将随提问发送' : ''}</summary>
              <p>
                本机明文保存，整库加密备份包含已保存背景。勾选后本次对话的提问会附上以下文字，复核模型也可能收到。关闭不会撤回此前发送的内容。
              </p>
              <textarea
                className="w-full"
                maxLength={1200}
                value={memory}
                aria-label="本盘长期背景"
                onChange={(e) => {
                  setMemory(e.target.value);
                  setMemoryStatus('');
                  setIncludeMemory(false);
                }}
              />
              <details
                onToggle={(e) => {
                  if (!e.currentTarget.open) return;
                  try {
                    const entries: LifeEvent[] = JSON.parse(
                      localStorage.getItem(dossier(chart) + ':events') ?? '[]',
                    );
                    setLocalEvents(entries.filter((item) => !item.holdout));
                  } catch {
                    setMemoryStatus('档案读取失败');
                  }
                }}
              >
                <summary>从已记录事件选入背景</summary>
                <p>复核事件不列出。选中只会填入上方草稿，核对后再勾选发送。</p>
                {!localEvents.length && <p>未发现可选事件。</p>}
                {localEvents.map((item, i) => {
                  const line = [
                    item.year +
                      (item.endYear && item.endYear !== item.year ? '–' + item.endYear : '') +
                      ' 年',
                    TOPIC_LABEL[item.topic],
                    item.quiet ? '平静期' : '',
                    item.note,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  const next = [memory, line].filter(Boolean).join('\n');
                  return (
                    <p key={i}>
                      <button
                        disabled={memory.split('\n').includes(line)}
                        onClick={() => {
                          if (next.length > 1200) {
                            setMemoryStatus('超出 1200 字，请先精简背景。');
                            return;
                          }
                          setMemory(next);
                          setIncludeMemory(false);
                          setMemoryStatus('已加入草稿，尚未发送。');
                        }}
                      >
                        加入草稿
                      </button>{' '}
                      {line}
                    </p>
                  );
                })}
              </details>
              <nav>
                <button
                  onClick={() => {
                    try {
                      localStorage.setItem(memoryKey, memory);
                      setMemoryStatus('已保存到本机');
                    } catch {
                      setMemoryStatus('保存失败');
                    }
                  }}
                >
                  本机保存
                </button>
                <button
                  onClick={() => {
                    try {
                      localStorage.removeItem(memoryKey);
                      setMemory('');
                      setIncludeMemory(false);
                      setMemoryStatus('已清除');
                    } catch {
                      setMemoryStatus('清除失败');
                    }
                  }}
                >
                  清除背景
                </button>
                <label>
                  <input
                    type="checkbox"
                    disabled={!memory.trim()}
                    checked={includeMemory}
                    onChange={(e) => setIncludeMemory(e.target.checked)}
                  />
                  随本次对话发送
                </label>
              </nav>
              <p role="status">{memoryStatus}</p>
            </details>
            <nav>
              <select aria-label="解读详略" value={style} onChange={(e) => setStyle(e.target.value)}>
                {['简洁', '详细', '专业'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              {messages.length > 0 && (
                <button
                  disabled={busy}
                  onClick={() => ask(messages.findLast((m) => m.role === 'user')!.content, true)}
                >
                  重新生成
                </button>
              )}
              <button
                disabled={busy}
                onClick={() => ask('请结合当前主题、所选运限及其盘面依据做深度解读，解释所选焦点。')}
              >
                AI 深度解读
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  setStats('');
                  setMessages([]);
                  setTraces([]);
                }}
              >
                清空对话
              </button>
            </nav>
            {reading.review && (
              <label>
                <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} />{' '}
                使用第二模型复核（同一网关，额外调用一次）
              </label>
            )}
            {traces.length > 0 && <p>本轮查阅 · {traces.join(' / ')}</p>}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void ask(input);
              }}
            >
              <input
                className="grow min-w-0"
                value={input}
                maxLength={3000}
                onChange={(e) => setInput(e.target.value)}
                placeholder="追问当前盘面…"
              />
              {busy ? (
                <button key="stop" type="button" onClick={() => active.current?.abort()}>
                  停止
                </button>
              ) : (
                <button key="send" type="submit">
                  发送
                </button>
              )}
            </form>
            <p>仅主动提问时向配置的模型发送盘面摘要和问题。</p>
          </>
        ) : (
          <p>本地研读 · 配置服务端模型后可追问</p>
        )}
      </div>
    </aside>
  );
}
