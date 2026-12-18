import { useEffect, useState, useCallback } from 'react';
import type { BirthFormState } from '@/components/BirthForm';

const STORAGE_KEY = 'ziwei_history';
const MAX_ENTRIES = 10;

export interface HistoryEntry {
  id: string;
  label: string;
  form: BirthFormState;
  savedAt: number;
}

export function useHistory() {
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    function reload() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) setHistory(JSON.parse(raw));
      } catch {
        /* localStorage 不可用时静默失败 */
      }
    }
    reload();
    window.addEventListener('history-updated', reload);
    return () => window.removeEventListener('history-updated', reload);
  }, []);

  const save = useCallback((form: BirthFormState) => {
    const label = [
      form.name,
      `${form.year}年${form.month}月${form.day}日`,
      form.city || form.province || '',
      form.gender === 'male' ? '男' : '女',
    ]
      .filter(Boolean)
      .join(' · ');

    const entry: HistoryEntry = {
      id: Date.now().toString(),
      label,
      form,
      savedAt: Date.now(),
    };

    setHistory((prev) => {
      // 去重：相同出生年月日+性别+时辰视为同一条记录
      const deduped = prev.filter(
        (e) =>
          !(
            e.form.zone === form.zone &&
            e.form.name === form.name &&
            e.form.year === form.year &&
            e.form.month === form.month &&
            e.form.day === form.day &&
            e.form.gender === form.gender &&
            (e.form.leapMonthPolicy ?? 'split') === (form.leapMonthPolicy ?? 'split') &&
            (e.form.lateZishi ?? 'next-day') === (form.lateZishi ?? 'next-day') &&
            e.form.utcOffsetMinutes === form.utcOffsetMinutes &&
            e.form.longitude === form.longitude &&
            e.form.province === form.province &&
            e.form.unknownTime === form.unknownTime &&
            e.form.clockHour === form.clockHour &&
            e.form.clockMinute === form.clockMinute
          ),
      );
      const updated = [entry, ...deduped].slice(0, MAX_ENTRIES);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  const remove = useCallback((id: string) => {
    setHistory((prev) => {
      const updated = prev.filter((e) => e.id !== id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  return { history, save, remove };
}
