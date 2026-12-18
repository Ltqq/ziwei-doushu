'use client';
import ProfilePicker from '@/components/ProfilePicker';
import { profileLabel, type Profile } from '@/lib/ziwei/profile';
import { generateChart } from '@/lib/ziwei/algorithm';
import { useState } from 'react';
import { Solar } from 'lunar-javascript';
import ChartBoard from '@/components/ChartBoard';
import StudyTools from './StudyTools';
import InsightPanel from '@/components/InsightPanel';
import { TOPIC_PALACE_NAME, type TopicKey } from '@/lib/ziwei/db-analysis';
import { getDaXianIndexForYear } from '@/lib/ziwei/yunxian-context';
import { BRANCHES } from '@/lib/ziwei/constants';
import type { ZiweiChart, Palace } from '@/lib/ziwei/types';
import type { Selection } from '@/lib/reading/report';

export function Workspace({ chart: original, reset }: { chart: ZiweiChart; reset: () => void }) {
  const [chart, setChart] = useState(original);
  const [candidate, setCandidate] = useState('');
  const label =
    profileLabel(chart.birthInfo) +
    (candidate ? ' · 候选 ' + candidate : chart.birthInfo.unknownTime ? ' · 时辰不详，子时示例' : '');
  function selectCandidate(next: ZiweiChart, desc: string) {
    const start = next.lunarInfo.lunarYear;
    setChart(next);
    setCandidate(desc);
    change({ year: Math.max(start, Math.min(start + 119, s.year)), date: undefined, view: 'mingpan' });
  }
  function apply(profile: Profile) {
    setChart(generateChart({ ...chart.birthInfo, ...profile }));
    change({});
  }
  const [wide, setWide] = useState(true);
  const [masked, setMasked] = useState(true);
  const first = chart.lunarInfo.lunarYear;
  const [s, set] = useState<Selection>({
    view: 'mingpan',
    topic: 'overview',
    year: first + Math.max(0, Math.min(119, chart.currentAge - 1)),
  });
  const [error, setError] = useState('');
  const index = getDaXianIndexForYear(chart, s.year);
  const display = {
    ...chart,
    currentDaXianIndex: index,
    palaces: chart.palaces.map((p) => ({
      ...p,
      isCurrentDaXian: p.branch === chart.daXians[index]?.palaceBranch,
    })),
  };
  function change(update: Partial<Selection>) {
    setError('');
    set((prev) => ({ ...prev, focus: undefined, ...update }));
  }
  function choose(p: Palace, focus?: string) {
    const topic = (Object.keys(TOPIC_PALACE_NAME) as TopicKey[]).find(
      (k) => TOPIC_PALACE_NAME[k] === p.name,
    );
    if (topic) change({ topic, focus: focus ?? p.name });
  }
  async function image() {
    try {
      const capture = (await import('html2canvas')).default;
      const canvas = await capture(document.getElementById('board')!, {
        scale: 2,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
      });
      const a = document.createElement('a');
      a.href = canvas.toDataURL();
      a.download = '紫微命盘.png';
      a.click();
    } catch {
      setError('图片生成失败，请使用打印保存。');
    }
  }
  return (
    <main className={'study mx-auto max-w-screen-xl px-3 py-6 ' + (wide ? 'wide-study' : '')}>
      <nav className="no-print">
        <button onClick={reset}>← 重新起盘</button>
        <a href="/heming">合盘</a>
        <a href="/knowledge" target="_blank">
          知识库
        </a>
        <a href="/library" target="_blank">
          古籍
        </a>
        <label>
          <input type="checkbox" checked={masked} onChange={(e) => setMasked(e.target.checked)} />{' '}
          隐藏姓名与出生日期
        </label>
        <button
          onClick={async () => {
            try {
              await document.getElementById('board')!.requestFullscreen();
            } catch {
              setError('此浏览器暂不支持全屏');
            }
          }}
        >
          全屏命盘
        </button>
        <button className="wide-toggle" onClick={() => setWide(!wide)}>
          {wide ? '切换双栏' : '切换三栏'}
        </button>
        <button onClick={image}>导出命盘图片</button>
        <button onClick={() => window.print()}>打印 / 保存 PDF</button>
      </nav>
      <ProfilePicker value={chart.birthInfo} onApply={apply} />
      {candidate ? (
        <nav>
          <strong>正在查看候选盘 · {candidate}</strong>
          <button
            onClick={() =>
              selectCandidate(
                generateChart({
                  ...original.birthInfo,
                  geng: chart.birthInfo.geng,
                  brightnessSchool: chart.birthInfo.brightnessSchool,
                }),
                '',
              )
            }
          >
            返回原盘
          </button>
        </nav>
      ) : (
        original.birthInfo.unknownTime && (
          <p role="status">
            时辰未确认，当前仅为子时示例。可在「档案与校时」按出生当天钟表时间比较候选，查看哪些结论会变化。
          </p>
        )
      )}
      <div className="work-area">
        <StudyTools
          selectCandidate={selectCandidate}
          key={label}
          masked={masked}
          chart={chart}
          s={s}
          change={change}
        />
        <div className="study-grid grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(360px,1fr)] gap-5 items-start">
          <section className="min-w-0">
            <div id="board" className="rounded-xl p-1" style={{ background: 'var(--bg-page)' }}>
              <small>{label}</small>
              <ChartBoard
                masked={masked}
                chart={display}
                view={s.view}
                year={s.year}
                onYearChange={(year) =>
                  change({ year: Math.max(first, Math.min(first + 119, year)), date: undefined })
                }
                onViewChange={(view) =>
                  change({
                    view,
                    date: undefined,
                    ...(view === 'daxian' && index < 0
                      ? { year: first + chart.daXians[0].startAge - 1 }
                      : {}),
                  })
                }
                onPalaceSelect={(p) => choose(p)}
                onStarSelect={(star, p) => choose(p, star.name)}
                onSiHuaClick={(star, mark) => {
                  const p = chart.palaces.find((p) => p.stars.some((x) => x.name === star));
                  if (p) choose(p, star + '化' + mark);
                }}
              />
            </div>
            <nav className="no-print">
              <label>
                大限{' '}
                <select
                  value={index}
                  onChange={(e) =>
                    change({
                      view: 'daxian',
                      date: undefined,
                      year: first + chart.daXians[Number(e.target.value)].startAge - 1,
                    })
                  }
                >
                  {index < 0 && (
                    <option disabled value="-1">
                      未入大限
                    </option>
                  )}
                  {chart.daXians.map((d, i) => (
                    <option key={i} value={i}>
                      {d.startAge}–{d.endAge} 岁 · {d.palaceName}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                流年{' '}
                <select
                  value={s.year}
                  onChange={(e) =>
                    change({ year: Number(e.target.value), view: 'liunian', date: undefined })
                  }
                >
                  {Array.from({ length: 120 }, (_, i) => (
                    <option key={i} value={first + i}>
                      {first + i} · {i + 1} 岁
                    </option>
                  ))}
                </select>
              </label>
            </nav>
            <nav className="no-print">
              <label>
                流月日时{' '}
                <input
                  type="date"
                  value={s.date ?? ''}
                  min={first + '-01-01'}
                  max={first + 120 + '-12-31'}
                  onChange={(e) => {
                    const date = e.target.value;
                    if (!date) {
                      change({ date: undefined });
                      return;
                    }
                    const [y, m, d] = date.split('-').map(Number);
                    if (y < first || y > first + 120) {
                      setError('请在出生后 120 个农历年内选择。');
                      return;
                    }
                    const year = Solar.fromYmd(y, m, d).getLunar().getYear();
                    if (year < first || year >= first + 120) {
                      setError('日期超出 120 个农历年');
                      return;
                    }
                    change({ year, date, hour: s.hour ?? 0, view: 'liunian' });
                  }}
                />
              </label>
              <select
                aria-label="流时"
                disabled={!s.date}
                value={s.hour ?? 0}
                onChange={(e) => change({ hour: Number(e.target.value) })}
              >
                {BRANCHES.map((b, i) => (
                  <option key={b} value={i}>
                    {b}时
                  </option>
                ))}
              </select>
            </nav>
            {error && <p role="alert">{error}</p>}
          </section>
          <InsightPanel
            key={label + JSON.stringify(s)}
            chart={chart}
            selection={s}
            selectTopic={(topic) => change({ topic })}
          />
        </div>
      </div>
      <nav className="mobile-dock no-print">
        <button onClick={() => document.querySelector('.explore')?.scrollIntoView()}>工具</button>
        <button onClick={() => document.querySelector('#board')?.scrollIntoView()}>命盘</button>
        <button onClick={() => document.querySelector('.study-panel')?.scrollIntoView()}>解读</button>
        <button
          onClick={() => {
            document.querySelector('.study-chat')?.scrollIntoView({ block: 'center' });
            document.querySelector<HTMLInputElement>('.study-chat form input')?.focus();
          }}
        >
          追问
        </button>
      </nav>
    </main>
  );
}
