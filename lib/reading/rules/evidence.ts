import type { Palace, Star } from '../../ziwei/types';
import type { TopicKey } from '../../ziwei/db-analysis';
import table from './associations.json';

type Rule = { tag: string; train: number[]; holdout: number[] };
const rules: Record<string, Rule> = table.rules;

// Keys must match scripts/eval/mine.py. A borrowed major retains the brightness of its original seat.
export function associations(p: Palace, primary: Star[], topic: TopicKey) {
  const base =
    (p.isEmpty ? '借' : '坐') +
    primary
      .map((s) => s.name)
      .sort()
      .join('、');
  const terms = [
    base,
    ...p.stars.filter((s) => s.type === 'lucky' || s.type === 'sha').map((s) => base + '/' + s.name),
    ...primary.map(
      (s) =>
        base +
        '/' +
        s.name +
        (s.brightnessRaw ? '(' + s.brightnessRaw + ')' : '') +
        (s.siHua ? '化' + s.siHua : ''),
    ),
  ];
  const hits = terms.flatMap((feature) => {
    const rule = rules[topic + ':' + feature];
    return rule ? [{ feature, ...rule }] : [];
  });
  const delta = ({ train: [yes, total, ref, n] }: Rule) => yes / total - ref / n;
  return hits
    .sort((a, b) => delta(b) - delta(a))
    .filter((h, i, all) => all.findIndex((x) => x.tag === h.tag) === i)
    .slice(0, 2);
}
export function synthesisEvidence(p: Palace, positions: Palace[], primary: Star[]) {
  const items = positions.flatMap((q, i) => q.stars.map((star) => ({ star, q, i })));
  const marks = items.filter((x) => x.star.siHua);
  const where = (x: (typeof items)[number]) =>
    ['本宫', '对宫', '三合', '三合'][x.i] + x.q.name + '的' + x.star.name;
  const rows: string[] = [];
  const ji = marks.find((x) => x.star.siHua === '忌');
  const benefit =
    marks.find((x) => x.star.siHua === '禄') ??
    marks.find((x) => x.star.siHua === '科' || x.star.siHua === '权');
  if (ji && benefit) {
    const effect =
      benefit.star.siHua === '科' ? '认可' : benefit.star.siHua === '权' ? '主导权' : '可用资源';
    rows.push(
      where(benefit) +
        '化' +
        benefit.star.siHua +
        '，' +
        where(ji) +
        '化忌。' +
        (ji.q === benefit.q
          ? '两者落在同一宫，得到' + effect + '的同时也可能增加负担。'
          : '把' + benefit.q.name + '带来的' + effect + '和' + ji.q.name + '需要处理的牵制分开看。'),
    );
  }
  const groups = [
    ['擎羊', '陀罗', '推进和拖延可能交替出现，先划清必须立刻决定的部分。'],
    ['火星', '铃星', '临时变化容易打断原计划，给决定留一次复核机会。'],
    ['地空', '地劫', '先检查已经落实的条件，口头意向暂不列入可用资源。'],
  ];
  for (const [a, b, note] of groups) {
    const x = items.find((z) => z.star.name === a),
      y = items.find((z) => z.star.name === b);
    if (x && y) rows.push(where(x) + '与' + where(y) + '会照。' + note);
  }
  if (p.isEmpty)
    rows.push(
      '本宫借用' +
        positions[1].name +
        '的' +
        primary.map((s) => s.name).join('、') +
        '解释主星特质。' +
        (p.stars.some((s) => s.siHua)
          ? '本宫实坐的四化仍独立判断。'
          : '对宫的四化仍归对宫，不重复计入本宫。'),
    );
  return rows;
}
