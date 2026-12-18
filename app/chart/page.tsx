'use client';
import LocalArchive from '@/components/LocalArchive';
import { useState } from 'react';
import BirthForm, { type BirthFormState } from '@/components/BirthForm';
import { generateChart } from '@/lib/ziwei/algorithm';
import { useHistory } from '@/lib/ziwei/history';
import { formToBirthInfo } from '@/lib/ziwei/share';
import type { ZiweiChart } from '@/lib/ziwei/types';

import { Workspace } from '@/components/Workspace';
export default function ChartPage() {
  const [chart, setChart] = useState<ZiweiChart | null>(null);
  const [form, setForm] = useState<BirthFormState | null>(null);
  const [query, setQuery] = useState('');
  const [remember, setRemember] = useState(false);
  const { history, save, remove } = useHistory();
  if (chart) return <Workspace chart={chart} reset={() => setChart(null)} />;
  return (
    <main className="study mx-auto max-w-2xl px-5 py-10">
      <nav>
        <a href="/">← 首页</a>
        <a href="/heming">双人合盘</a>
        <a href="/knowledge">知识库</a>
        <a href="/library">古籍</a>
        <a href="/offline">离线排盘</a>
      </nav>
      <h1>紫微命盘</h1>
      <p>输入出生地的标准时间。起盘后可查看十三个主题，切换大限、流年与月日时。</p>
      <label className="my-4 block">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />{' '}
        在此浏览器保存出生资料（最多十条）
      </label>
      <BirthForm
        initialData={form ?? undefined}
        onFormSave={setForm}
        onSubmit={(b) => {
          setChart(generateChart(b));
          if (remember && form) save(form);
        }}
      />
      <LocalArchive/>
      {!!history.length && (
        <section className="mt-6">
          <h2>最近命盘</h2>
          <input
            placeholder="搜索姓名、城市或日期"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {history
            .filter((h) => h.label.includes(query))
            .map((h) => (
              <nav key={h.id}>
                <button
                  onClick={() => {
                    setForm(h.form);
                    setChart(generateChart(formToBirthInfo(h.form)));
                  }}
                >
                  {h.label} ·{' '}
                  {h.form.unknownTime ? '时辰未知' : h.form.clockHour + '时' + h.form.clockMinute + '分'}
                </button>
                <button onClick={() => remove(h.id)}>删除</button>
              </nav>
            ))}
        </section>
      )}
    </main>
  );
}
