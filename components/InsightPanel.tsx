'use client';
import { useEffect, useState, useRef } from 'react';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { TOPIC_LABEL, type TopicKey } from '@/lib/ziwei/db-analysis';
import type { Selection, Reading } from '@/lib/reading/report';
import { saveSnapshot } from './StudyTools';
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
  const [reading, setReading] = useState<Reading & { ai: boolean; webImport: boolean }>();
  const [importing, setImporting] = useState(false);
  const [refresh, reload] = useState(0);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [traces, setTraces] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const { year, month, day, hour, gender } = chart.birthInfo;
  const body = JSON.stringify({ birthInfo: { year, month, day, hour, gender }, selection });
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

  async function ask(content: string) {
    if (busy || !content.trim()) return;
    const next: Message[] = [...messages, { role: 'user', content }];
    const controller = new AbortController();
    active.current = controller;
    setMessages(next);
    setInput('');
    setTraces([]);
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...JSON.parse(body), messages: next.slice(-10) }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw Error((await res.json()).error);
      let answer = '';
      for await (const chunk of events(res.body)) {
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
            <Article text={reading.text} />
            {reading.imported && reading.text !== reading.local.text && (
              <details>
                <summary>对照本地规则解读</summary>
                <Article text={reading.local.text} />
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
                <p key={x}>{x}</p>
              ))}
            </details>
            {reading.patterns.length > 0 && (
              <details>
                <summary>命盘格局 · {reading.patterns.length}</summary>
                {reading.patterns.map((x) => (
                  <p key={x}>{x}</p>
                ))}
              </details>
            )}
            {reading.sources.length > 0 && (
              <details>
                <summary>主星相关古籍节选</summary>
                {reading.sources.map((x) => (
                  <p key={x}>{x}</p>
                ))}
              </details>
            )}
            {reading.imported ? (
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
            <nav>
              <button
                disabled={busy}
                onClick={() => ask('请结合当前主题、所选运限及其盘面依据做深度解读，解释所选焦点。')}
              >
                AI 深度解读
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  setMessages([]);
                  setTraces([]);
                }}
              >
                清空对话
              </button>
            </nav>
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
