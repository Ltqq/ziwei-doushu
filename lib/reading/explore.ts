import type { ZiweiChart, Palace, SiHua } from '../ziwei/types';
import { STEMS, BRANCHES } from '../ziwei/constants';
import { TOPIC_PALACE_NAME, type TopicKey } from '../ziwei/db-analysis';
import { getSiHuaByStem, getYearBranchIndex, getLiuNianSiHua, detectSelfSihua } from '../ziwei/sihua';
import { getDaXianIndexForYear } from '../ziwei/yunxian-context';
import { named, major, smallLimit } from './rules';

function flights(c: ZiweiChart, p: Palace) {
  return Object.entries(getSiHuaByStem(p.stem, c.birthInfo)).map(([mark, star]) => ({
    star,
    mark: mark as SiHua,
    dest: c.palaces.find((x) => x.stars.some((s) => s.name === star))!,
  }));
}
const label = (p: Palace) => p.name + '（' + STEMS[p.stem] + BRANCHES[p.branch] + '）';
const meanings: Record<SiHua, string> = {
  禄: '资源来源',
  权: '决定权',
  科: '认可与沟通',
  忌: '牵制与反复',
};
export function perspectives(c: ZiweiChart, topic: TopicKey) {
  const p = named(c, TOPIC_PALACE_NAME[topic]);
  const group = [0, 6, 4, 8].map((n) => c.palaces.find((x) => x.branch === (p.branch + n) % 12)!);
  const incoming = c.palaces.flatMap((x) =>
    flights(c, x)
      .filter((t) => t.dest === p && x !== p)
      .map((t) => x.name + '引动' + t.star + '化' + t.mark),
  );
  const self = detectSelfSihua(p, c.birthInfo);
  const birth = c.palaces.filter((x) => x.stem === c.lunarInfo.yearStem && x.branch >= 2);
  const natal = c.palaces.flatMap((x) =>
    x.stars.filter((s) => s.siHua).map((s) => s.name + '化' + s.siHua + '在' + x.name),
  );
  return [
    {
      name: '三合',
      lines: group.map(
        (x, i) =>
          ['本宫', '对宫', '三合', '三合'][i] +
          ' · ' +
          label(x) +
          (x.isEmpty ? '借' : '坐') +
          major(x).join('、') +
          '。' +
          x.stars
            .filter((s) => s.siHua)
            .map((s) => s.name + '化' + s.siHua)
            .join('、'),
      ),
    },
    {
      name: '飞星',
      lines: [
        ...flights(c, p).map(
          (t) =>
            label(p) +
            ' → ' +
            t.star +
            '化' +
            t.mark +
            '入' +
            label(t.dest) +
            '，看' +
            t.dest.name +
            '所涉的' +
            meanings[t.mark] +
            '。',
        ),
        '飞入本宫 · ' + (incoming.join('、') || '其他宫干未直接引动'),
      ],
    },
    {
      name: '钦天四化要点',
      lines: [
        '来因宫 · 依生年干同宫干、排除子丑的口径，取' + birth.map(label).join('、') + '。',
        '生年 · ' + natal.join('，'),
        label(p) +
          ' · ' +
          (self
            .map((s) => s.starName + '自化' + s.siHua + '，回看自身的' + meanings[s.siHua])
            .join('。') || '本宫宫干未引动同宫星曜，不作自化判断。'),
        '这里只展示来因、生年四化和本宫自化。',
      ],
    },
  ];
}
export function annual(c: ZiweiChart, topic: TopicKey, year: number) {
  const p = named(c, TOPIC_PALACE_NAME[topic]);
  const age = year - c.lunarInfo.lunarYear + 1;
  const dx = c.daXians[getDaXianIndexForYear(c, year)];
  const small = smallLimit(c, age);
  const tai = c.palaces.find((x) => x.branch === getYearBranchIndex(year))!;
  const signals: string[] = [];
  if (dx?.palaceBranch === p.branch) signals.push('大限入' + p.name);
  if (small === p) signals.push('小限入' + p.name);
  if (tai === p) signals.push('太岁入' + p.name);
  for (const [mark, star] of Object.entries(getLiuNianSiHua(year, c.birthInfo).transforms)) {
    if (p.stars.some((x) => x.name === star)) signals.push(star + '流年化' + mark + '入' + p.name);
  }
  return {
    year,
    age,
    decade: dx?.palaceName ?? '无对应大限',
    small: small.name,
    tai: tai.name,
    signals,
  };
}
export function timeline(c: ZiweiChart, topic: TopicKey, start: number, count: number) {
  return Array.from({ length: count }, (_, i) => annual(c, topic, start + i));
}
export type LifeEvent = {
  year: number;
  endYear?: number;
  topic: TopicKey;
  note: string;
  weight?: number;
  holdout?: boolean;
  quiet?: boolean;
};
const lastYear = (e: LifeEvent) => e.endYear ?? e.year;
const overlap = (a: LifeEvent, b: LifeEvent) =>
  TOPIC_PALACE_NAME[a.topic] === TOPIC_PALACE_NAME[b.topic] &&
  a.year <= lastYear(b) &&
  b.year <= lastYear(a);
export function rankHours(charts: ZiweiChart[], events: LifeEvent[]) {
  const unique: LifeEvent[] = [];
  const eligible = events.filter((e) =>
    charts.every((c) => e.year >= c.lunarInfo.lunarYear && lastYear(e) < c.lunarInfo.lunarYear + 120),
  );
  const reserved = eligible.filter((e) => e.holdout);
  // Reserve overlapping evidence for verification, never let it affect the ranking.
  for (const e of eligible.sort(
    (a, b) => Number(!!b.holdout) - Number(!!a.holdout) || (b.weight ?? 1) - (a.weight ?? 1),
  )) {
    if (!e.holdout && reserved.some((x) => overlap(x, e))) continue;
    if (!unique.some((x) => overlap(x, e))) unique.push(e);
  }
  return charts
    .map((c, index) => {
      const rows = unique.map((e) => {
        const years = timeline(c, e.topic, e.year, lastYear(e) - e.year + 1);
        const hits = years.filter((y) => y.signals.length);
        const signals = hits.flatMap((y) =>
          y.signals.map((t) => (years.length > 1 ? y.year + ' · ' + t : t)),
        );
        const matched = e.quiet ? years.length - hits.length : hits.length;
        return {
          ...e,
          signals,
          matched,
          duration: years.length,
          points: ((e.weight ?? 1) * matched) / years.length,
        };
      });
      const matches = rows.filter((e) => !e.holdout),
        validation = rows.filter((e) => e.holdout);
      return {
        index,
        skipped: events.length - unique.length,
        hour: c.birthInfo.hour,
        matches,
        validation,
        score: matches.reduce((sum, e) => sum + e.points, 0),
        hits: matches.filter((m) => m.matched).length,
      };
    })
    .sort((a, b) => b.score - a.score || b.hits - a.hits);
}

export function followUp(charts: ZiweiChart[], events: LifeEvent[], through: number) {
  const topics: TopicKey[] = ['career', 'move', 'love', 'home', 'children', 'family'];
  const candidates = [];
  for (
    let year = through;
    year >= Math.max(...charts.map((c) => c.lunarInfo.lunarYear), through - 19);
    year--
  ) {
    for (const topic of topics) {
      if (events.some((e) => overlap(e, { topic, year, note: '' }))) continue;
      const count = charts.filter((c) => annual(c, topic, year).signals.length).length;
      if (count && count < charts.length)
        candidates.push({ year, topic, count, balance: Math.abs(2 * count - charts.length) });
    }
  }
  return candidates.sort((a, b) => a.balance - b.balance)[0];
}

export function stability(rows: ReturnType<typeof rankHours>) {
  const [top] = rows;
  if (!top) return null;
  const tied = rows.filter((r) => Math.abs(top.score - r.score) < 1e-9);
  if (tied.length > 1) return { tied: tied.length, fragile: [] };
  const fragile = top.matches.filter((m, i) =>
    rows.slice(1).some((r) => r.score - r.matches[i].points >= top.score - m.points - 1e-9),
  );
  return { tied: 1, fragile };
}
