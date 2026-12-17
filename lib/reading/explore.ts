import type { ZiweiChart, Palace, SiHua } from '../ziwei/types';
import { STEMS, BRANCHES } from '../ziwei/constants';
import { TOPIC_PALACE_NAME, type TopicKey } from '../ziwei/db-analysis';
import { getSiHuaByStem, getYearBranchIndex, getLiuNianSiHua, detectSelfSihua } from '../ziwei/sihua';
import { getDaXianIndexForYear } from '../ziwei/yunxian-context';
import { named, major, smallLimit } from './rules';

function flights(c: ZiweiChart, p: Palace) {
  return Object.entries(getSiHuaByStem(p.stem)).map(([mark, star]) => ({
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
  const self = detectSelfSihua(p);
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
  for (const [mark, star] of Object.entries(getLiuNianSiHua(year).transforms)) {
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
export type LifeEvent = { year: number; topic: TopicKey; note: string; weight?: number };
export function rankHours(charts: ZiweiChart[], events: LifeEvent[]) {
  const groups = new Map<string, LifeEvent>();
  for (const event of events) {
    const key = event.year + '-' + TOPIC_PALACE_NAME[event.topic];
    const old = groups.get(key);
    if (!old || (event.weight ?? 1) > (old.weight ?? 1)) groups.set(key, event);
  }
  const unique = [...groups.values()];
  return charts
    .map((c) => {
      const matches = unique.map((e) => ({ ...e, signals: annual(c, e.topic, e.year).signals }));
      const score = matches.reduce((sum, m) => sum + (m.signals.length ? (m.weight ?? 1) : 0), 0);
      return {
        hour: c.birthInfo.hour,
        matches,
        score,
        hits: matches.filter((m) => m.signals.length).length,
      };
    })
    .sort((a, b) => b.score - a.score || b.hits - a.hits);
}
