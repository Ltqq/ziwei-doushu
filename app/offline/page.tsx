'use client';
import { useState } from 'react';
import Recall from '@/components/Recall';
import ProfilePicker from '@/components/ProfilePicker';
import { profileLabel } from '@/lib/ziwei/profile';
import ChartBoard from '@/components/ChartBoard';
import { generateChart } from '@/lib/ziwei/algorithm';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { TOPIC_LABEL, type TopicKey } from '@/lib/ziwei/db-analysis';
import { derive } from '@/lib/reading/rules';
import type { TimeView } from '@/components/TimeNav';
export default function Offline() {
  const [message, setMessage] = useState('');
  const [c, setChart] = useState<ZiweiChart>();
  const [view, setView] = useState<TimeView>('mingpan');
  const [year, setYear] = useState(new Date().getFullYear());
  const [topic, setTopic] = useState<TopicKey>('overview');
  async function enable() {
    try {
      setMessage('正在准备静态资源…');
      await navigator.serviceWorker.register('/offline-sw.js', { scope: '/offline' });
      await navigator.serviceWorker.ready;
      const cache = await caches.open('ziwei-offline-v1');
      const assets = Array.from(document.querySelectorAll('script[src],link[rel="stylesheet"]'))
        .map((e) => e.getAttribute('src') || e.getAttribute('href')!)
        .filter((s) => s.startsWith('/_next/static/'));
      await cache.addAll([...new Set(['/offline', '/compass.svg', '/manifest.webmanifest', ...assets])]);
      setMessage('已准备好。断网后可直接打开 /offline，版本升级后请再次保存。');
    } catch {
      setMessage('无法保存离线包，请在 HTTPS 或本机环境检查浏览器存储权限。');
    }
  }
  return (
    <main className="study mx-auto max-w-4xl p-5">
      <nav>
        <a href="/chart">完整工作台</a>
        <button onClick={enable}>保存离线包</button>
        <button
          onClick={async () => {
            await caches.delete('ziwei-offline-v1');
            await (await navigator.serviceWorker?.getRegistration('/offline'))?.unregister();
            setMessage('已移除离线包');
          }}
        >
          移除离线包
        </button>
      </nav>
      <h1>离线排盘</h1>
      <p role="status">{message}</p>
      <p>在浏览器本地计算。离线包仅包含页面资源，不保存命盘。全球地点检索和 AI 解读需要联网。</p>
      {!c ? (
        <Recall side="离线"
          onSubmit={(b) => {
            const chart = generateChart(b);
            setChart(chart);
            setView('mingpan');
            setYear(chart.lunarInfo.lunarYear + Math.max(0, Math.min(chart.currentAge - 1, 119)));
          }}
        />
      ) : (
        <>
          <nav>
            <button onClick={() => setChart(undefined)}>重新排盘</button>
            <select
              aria-label="本地主题"
              value={topic}
              onChange={(e) => setTopic(e.target.value as TopicKey)}
            >
              {(Object.keys(TOPIC_LABEL) as TopicKey[]).map((k) => (
                <option key={k} value={k}>
                  {TOPIC_LABEL[k]}
                </option>
              ))}
            </select>
          </nav>
          <ProfilePicker
            value={c.birthInfo}
            onApply={(p) => setChart(generateChart({ ...c.birthInfo, ...p }))}
          />
          {c.birthInfo.unknownTime && (
            <p role="status">时辰不详，当前为子时示例盘。联网后可在档案与校时比较候选。</p>
          )}
          <small>{profileLabel(c.birthInfo)}</small>
          <ChartBoard
            chart={c}
            view={view}
            year={year}
            onViewChange={setView}
            onYearChange={(y) =>
              setYear(Math.max(c.lunarInfo.lunarYear, Math.min(y, c.lunarInfo.lunarYear + 119)))
            }
          />
          <article style={{ whiteSpace: 'pre-line' }}>
            {derive(c, { topic, view, year }).text.replaceAll('**', '')}
          </article>
        </>
      )}
    </main>
  );
}
