// Adapted from dawang20250107/ziweidoushu 947166f, internal/ai/heming_reading.go (MIT, rules/LICENSE).
import type { ZiweiChart, SiHua } from '../ziwei/types';
import { BRANCHES } from '../ziwei/constants';
import { getSiHuaByStem, getLiuNianSiHua, getYearBranchIndex } from '../ziwei/sihua';
import { major, named } from './rules';

const flyWeight: Record<SiHua, number> = { 禄: 8, 权: 3, 科: 5, 忌: -8 };
type Entry = { label: string; points: number; detail: string };
const signed = (n: number) => (n > 0 ? '+' + n : String(n));

export function yearRelation(a: number, b: number): Entry {
  function hit(name: string, points: number) {
    return { label: '年支', points, detail: BRANCHES[a] + '与' + BRANCHES[b] + ' · ' + name };
  }
  // 同时满足多项时，按参照实现的顺序取第一项，避免重复计分。
  const dist = Math.abs(a - b);
  if ((a + b) % 12 === 1) return hit('六合', 12);
  if (dist && dist % 4 === 0) return hit('同属三合局', 10);
  if (dist === 6) return hit('六冲', -12);
  if (
    dist
      ? [
          [0, 3],
          [2, 5, 8],
          [1, 10, 7],
        ].some((g) => g.includes(a) && g.includes(b))
      : [4, 6, 9, 11].includes(a)
  )
    return hit(dist ? '相刑' : '自刑', -8);
  if ((a + b) % 12 === 7) return hit('相害', -6);
  return dist ? hit('无特殊关系', 0) : hit('同支', 2);
}

function projected(src: ZiweiChart, dst: ZiweiChart, dir: string): Entry[] {
  const marks = getSiHuaByStem(src.lunarInfo.yearStem, src.birthInfo);
  const events: Entry[] = [];
  const targets = [named(dst, '命宫'), named(dst, '夫妻')];
  for (const kind of Object.keys(marks) as SiHua[]) {
    const star = marks[kind];
    const dest = targets.find((p) => p.stars.some((s) => s.name === star));
    if (dest)
      events.push({
        label: dir + '四化',
        detail: star + '化' + kind + '入' + dest.name + '（' + BRANCHES[dest.branch] + '）',
        points: flyWeight[kind],
      });
  }
  if (!events.length)
    events.push({ label: dir + '四化', points: 0, detail: '未直接落入对方命宫或夫妻宫' });
  const left = named(src, '夫妻'),
    right = named(dst, '命宫');
  const shared = major(left).filter((star) => major(right).includes(star));
  const describe = (p: typeof left) => p.name + (p.isEmpty ? '借' : '坐') + major(p).join('、');
  events.push({
    label: dir + '互映',
    points: shared.length ? 8 : 0,
    detail:
      describe(left) +
      ' / ' +
      describe(right) +
      (shared.length ? '，同见' + shared.join('、') : '，无同星'),
  });
  return events;
}

function pulse(chart: ZiweiChart, year: number) {
  const annual = getYearBranchIndex(year);
  const luan = (3 - annual + 12) % 12;
  const { 禄, 忌 } = getLiuNianSiHua(year, chart.birthInfo).transforms;
  const spouse = named(chart, '夫妻');
  const reasons: string[] = [];
  let points = 0;
  if (spouse.branch === annual) {
    points += 2;
    reasons.push('太岁入夫妻');
  }
  if ([chart.mingGongBranch, spouse.branch].some((b) => b === luan || b === (luan + 6) % 12)) {
    points += 2;
    reasons.push('流鸾喜照命或夫妻');
  }
  for (const star of spouse.stars) {
    if (star.name === 禄) {
      points++;
      reasons.push(star.name + '化禄入夫妻');
    }
    if (star.name === 忌) {
      points--;
      reasons.push(star.name + '化忌入夫妻');
    }
  }
  return { points, reasons };
}

export function pairScore(a: ZiweiChart, b: ZiweiChart) {
  const entries = [
    yearRelation(a.lunarInfo.yearBranch, b.lunarInfo.yearBranch),
    ...projected(a, b, '甲→乙'),
    ...projected(b, a, '乙→甲'),
  ];
  const raw = entries.reduce((n, e) => n + e.points, 60);
  const score = Math.max(20, Math.min(100, raw));
  return { score, raw, entries };
}
export function match(a: ZiweiChart, b: ZiweiChart, year: number) {
  const { score, raw, entries } = pairScore(a, b);
  const years = Array.from({ length: 10 }, (_, i) => ({
    year: year + i,
    a: pulse(a, year + i),
    b: pulse(b, year + i),
  })).filter((row) => row.a.points >= 2 && row.b.points >= 2);
  return { score, raw, entries, years };
}

export function matchSummary(a: ZiweiChart, b: ZiweiChart, year: number) {
  const { score, raw, entries, years } = match(a, b, year);
  const cautions = entries.filter((e) => e.points < 0);
  const bridge = entries.filter((e) => e.label.endsWith('互映') && e.points > 0).length;
  const timing = years.map(
    (row) => row.year + ' 年 · 甲 ' + row.a.reasons.join('、') + '；乙 ' + row.b.reasons.join('、'),
  );
  return [
    '**合盘规则分 ' +
      score +
      ' / 100**　' +
      (bridge === 2 ? '双向互映' : bridge ? '单向互映' : '命宫与夫妻宫无同星互映'),
    '基准 60 分，年支、双向四化和命宫与夫妻宫互映合计 ' +
      signed(raw - 60) +
      ' 分。' +
      (score !== raw ? '原始 ' + raw + ' 分，限制在 20–100 分。' : '') +
      '分值只表示本套规则的匹配程度，不能当作感情成功率。',
    ...entries.map((e) => e.label + '　' + signed(e.points) + '　' + e.detail),
    cautions.length
      ? '优先讨论：' +
        cautions.map((e) => e.detail).join('、') +
        '。可以分别说出对方哪些做法容易被理解为催促或干涉，约定分歧时的暂停方式。'
      : '没有触发减分项。可以用一次具体的共同决定，确认彼此对分工、开支和个人空间的期待。',
    '**双方同时出现关系信号的年份 · ' + year + '–' + (year + 9) + '**',
    ...(timing.length ? timing : ['十年内没有双方同时达到阈值的年份。这不表示不能建立关系。']),
    '太岁入夫妻、流鸾喜照命或夫妻各计 2，流禄入夫妻加 1，流忌入夫妻减 1。双方各达到 2 才列出，不计入总分。',
  ].join('\n');
}

// 额外维度不改变经过 Go 样本验证的总分。
export function dimensions(a: ZiweiChart, b: ZiweiChart) {
  const domains = [
    ['性格', '命宫', '各自写下做重大决定前需要哪些信息。'],
    ['亲密关系', '夫妻', '分别说出希望对方主动做的一件事。'],
    ['沟通', '福德', '意见不合时，先听感受还是先找方案？'],
    ['共同财务', '财帛', '约定多大金额的支出需要两人确认。'],
    ['家庭分工', '田宅', '把长期家务、临时事务和独处时间分别安排。'],
  ];
  return domains.map(([name, palace, question]) => {
    const [left, right] = [a, b].map((c) => named(c, palace));
    const common = major(left).filter((x) => major(right).includes(x));
    function incoming(src: ZiweiChart, dst: typeof left, dir: string) {
      return Object.entries(getSiHuaByStem(src.lunarInfo.yearStem, src.birthInfo))
        .filter(([, star]) => dst.stars.some((x) => x.name === star))
        .map(([mark, star]) => dir + star + '化' + mark);
    }
    const marks = [...incoming(a, right, '甲→乙 '), ...incoming(b, left, '乙→甲 ')];
    const caution = marks.some((m) => m.endsWith('忌'));
    const help = marks.some((m) => m.endsWith('禄') || m.endsWith('科'));
    const emphasis = caution
      ? help
        ? '既有支持也有牵制，先谈清边界'
        : '先核对各自的顾虑'
      : marks.some((m) => m.endsWith('权'))
        ? '先商量决定权'
        : common.length
          ? '有相似习惯，也要确认双方分工'
          : help
            ? '可从互相支持入手'
            : '了解彼此习惯';
    return { name, palace, common, marks, emphasis, question };
  });
}
export function dimensionSummary(a: ZiweiChart, b: ZiweiChart) {
  return [
    '**五个相处维度 · 单独观察，不重复计分**',
    ...dimensions(a, b).map(
      (d) =>
        '**' +
        d.name +
        ' · ' +
        d.emphasis +
        '**\n' +
        d.palace +
        ' · ' +
        (d.common.length ? '同见' + d.common.join('、') : '主星不同') +
        ' · ' +
        (d.marks.join('、') || '双方生年四化均未直入对方此宫') +
        '。' +
        d.question,
    ),
  ].join('\n');
}

export const relations = {
  情侣: ['夫妻', '福德', '命宫', '迁移'],
  夫妻: ['夫妻', '田宅', '财帛', '子女'],
  朋友: ['仆役', '福德', '迁移', '命宫'],
  合作伙伴: ['官禄', '财帛', '仆役', '迁移'],
};
function domainScores(a: ZiweiChart, b: ZiweiChart, mode: keyof typeof relations, weights: number[]) {
  const domains = relations[mode].map((name, i) => {
    const left = named(a, name),
      right = named(b, name);
    const shared = major(left).filter((x) => major(right).includes(x));
    const cross = (from: ZiweiChart, to: typeof left, side: string) =>
      Object.entries(getSiHuaByStem(from.lunarInfo.yearStem, from.birthInfo))
        .filter(([, star]) => to.stars.some((t) => t.name === star))
        .map(([mark, star]) => ({ label: side + star + '化' + mark, delta: flyWeight[mark as SiHua] }));
    const entries = [...cross(a, right, '甲→乙 '), ...cross(b, left, '乙→甲 ')];
    if (shared.length) entries.push({ label: '同见' + shared.join('、') + '（含借星）', delta: 8 });
    const points = entries.reduce((sum, x) => sum + x.delta, 0);
    return { name, weight: weights[i], left: major(left), right: major(right), entries, points };
  });
  const total = weights.reduce((a, b) => a + b, 0);
  const change = domains.reduce((sum, x) => sum + x.points * x.weight, 0) / total;
  return { domains, change, score: Math.min(100, Math.max(0, Math.round(60 + change))) };
}
export function sensitivity(
  left: ZiweiChart[],
  right: ZiweiChart[],
  mode: keyof typeof relations,
  weights: number[],
) {
  if (!left.length || !right.length) return null;
  const rows = left.flatMap((a) =>
    right.map((b) => ({ base: pairScore(a, b).score, topic: domainScores(a, b, mode, weights).score })),
  );
  function span(key: 'base' | 'topic') {
    const scores = rows.map((r) => r[key]);
    return [Math.min(...scores), Math.max(...scores)];
  }
  return { count: rows.length, base: span('base'), topic: span('topic') };
}
export function relationship(
  a: ZiweiChart,
  b: ZiweiChart,
  mode: keyof typeof relations,
  weights: number[],
  start: number,
) {
  const { domains, change, score } = domainScores(a, b, mode, weights);
  const sketch = (c: ZiweiChart, y: number) => {
    const age = y - c.lunarInfo.lunarYear + 1;
    const dx = c.daXians.find((d) => d.startAge <= age && age <= d.endAge);
    const tags = Object.entries(getLiuNianSiHua(y, c.birthInfo).transforms).flatMap(([k, star]) => {
      const p = c.palaces.find((q) => q.stars.some((t) => t.name === star));
      return p && relations[mode].includes(p.name) ? [star + '化' + k + '入' + p.name] : [];
    });
    return { decade: dx?.palaceName ?? '无对应大限', tags };
  };
  const years = Array.from({ length: 10 }, (_, i) => {
    const year = start + i,
      left = sketch(a, year),
      right = sketch(b, year);
    return { year, left, right, sync: left.decade === right.decade && left.decade !== '无对应大限' };
  });
  const describe = (c: ZiweiChart) =>
    ['命宫', c.palaces.find((p) => p.branch === c.shenGongBranch)!.name]
      .map((n, i) => (i ? '身在' : '') + n + ' · ' + major(named(c, n)).join('、'))
      .join(' / ');
  return {
    mode,
    profiles: [describe(a), describe(b)],
    domains,
    years,
    change,
    score,
  };
}
