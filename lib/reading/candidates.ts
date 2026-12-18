import type { ZiweiChart } from '../ziwei/types';
import { generateChart } from '../ziwei/algorithm';
import { localOffsets } from '../ziwei/timezone';
import {
  calculateTrueSolarTime,
  resolveZiweiDayOffset,
  shiftGregorianDate,
} from '../ziwei/true-solar-time';
import { BRANCHES } from '../ziwei/constants';
import { major } from './rules';

export type Candidate = { chart: ZiweiChart; label: string };
function clock(minute: number) {
  return [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

export function clockCandidates(c: ZiweiChart, start = 0, end = 1439): Candidate[] {
  const b = c.birthInfo;
  const source = b.clockSource;
  if (!source) return BRANCHES.map((_, hour) => ({ chart: generateChart({ ...b, hour }), label: '' }));
  const offsets = source.zone ? localOffsets(source.zone) : null;
  type Slot = { first: number; last: number; offset?: number };
  const groups = new Map<string, { hour: number; shift: number; slots: Slot[] }>();
  for (let t = start; t <= end; t++) {
    const h = Math.floor(t / 60),
      m = t % 60;
    const choices = offsets
      ? offsets(source.year, source.month, source.day, h, m)
      : [source.utcOffsetMinutes];
    for (const offset of choices) {
      const solar = calculateTrueSolarTime({
        ...source,
        clockHour: h,
        clockMinute: m,
        longitude: b.longitude,
        utcOffsetMinutes: offset,
      });
      const shift = resolveZiweiDayOffset(solar, source.lateZishi);
      const key = shift + '/' + solar.branch;
      if (!groups.has(key)) groups.set(key, { shift, hour: solar.branch, slots: [] });
      const slots = groups.get(key)!.slots;
      const prev = slots.find((x) => x.offset === offset && x.last === t - 1);
      if (prev) prev.last = t;
      else slots.push({ first: t, last: t, offset });
    }
  }
  return Array.from(groups.values(), ({ hour, shift, slots }) => {
    const date = shiftGregorianDate(source, shift);
    const chart = generateChart({ ...b, ...date, hour });
    const times = slots.map(
      (x) =>
        clock(x.first) +
        '–' +
        clock(x.last) +
        (offsets ? ' UTC' + (x.offset! >= 0 ? '+' : '') + +(x.offset! / 60).toFixed(4) : ''),
    );
    return {
      chart,
      label:
        times.join('、') +
        ' · ' +
        (shift === 0 ? '本日' : shift < 0 ? '前一日' : '次日') +
        BRANCHES[hour] +
        '时',
    };
  });
}

export function invariantPalaces(charts: ZiweiChart[]) {
  return charts[0].palaces.map((p) => {
    const variants = new Set(
      charts.map((c) => {
        const q = c.palaces.find((x) => x.name === p.name)!;
        return (q.isEmpty ? '借' : '坐') + major(q).join('、');
      }),
    );
    return { name: p.name, variants: [...variants] };
  });
}
