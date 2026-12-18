import type { ZiweiChart, Palace, SiHua } from '../ziwei/types';
import { getSiHuaByStem, getDaXianSiHua, getLiuNianSiHua } from '../ziwei/sihua';
import { getDaXianIndexForYear } from '../ziwei/yunxian-context';
import { houses, majors, lunarCore } from '../ziwei/core';
import { TOPIC_PALACE_NAME, type TopicKey } from '../ziwei/db-analysis';

export function checkCore(c: ZiweiChart) {
  const l = c.lunarInfo;
  const m = Math.abs(l.lunarMonth);
  const expected = lunarCore(l.yearStem, m, l.lunarDay, c.birthInfo.hour);
  const issues: string[] = [];
  if (c.mingGongBranch !== expected.ming) issues.push('命宫');
  if (c.shenGongBranch !== expected.shen) issues.push('身宫');
  if (c.wuxingJuName !== expected.wxj) issues.push('五行局');
  for (const [i, name] of houses.entries()) {
    const p = c.palaces.find((q) => q.name === name)!;
    const actual = p.stars
      .filter((t) => t.type === 'major')
      .reduce((mask, t) => mask | (1 << majors.indexOf(t.name)), 0);
    if (expected.signature[i] !== actual) issues.push(name + '主星');
  }
  return issues;
}
export function mapFlights(c: ZiweiChart, year: number) {
  const destinations = new Map(c.palaces.flatMap((p) => p.stars.map((s) => [s.name, p] as const)));
  function edges(source: string, table: Record<SiHua, string>) {
    return Object.entries(table).map(([mark, star]) => ({
      source,
      mark,
      star,
      dest: destinations.get(star)!.name,
    }));
  }
  const dx = getDaXianSiHua(c, getDaXianIndexForYear(c, year), year);
  return {
    natal: c.palaces.flatMap((p) => edges(p.name, getSiHuaByStem(p.stem, c.birthInfo))),
    periods: [
      ...edges('生年', getSiHuaByStem(c.lunarInfo.yearStem, c.birthInfo)),
      ...(dx ? edges('大限', dx.transforms) : []),
      ...edges('流年', getLiuNianSiHua(year, c.birthInfo).transforms),
    ],
  };
}
export function flightStudy(c: ZiweiChart, topic: TopicKey, year: number) {
  const focus = TOPIC_PALACE_NAME[topic];
  const { natal, periods } = mapFlights(c, year);
  const outgoing = natal.filter((e) => e.source === focus);
  const incoming = natal.filter((e) => e.dest === focus && e.source !== focus);
  const lead = outgoing.find((e) => e.mark === '禄')!;
  const trail = natal.find((e) => e.source === lead.dest && e.mark === '忌')!;
  const route =
    focus +
    '化禄经' +
    lead.star +
    '入' +
    lead.dest +
    '，再按' +
    lead.dest +
    '宫干追踪' +
    trail.star +
    '化忌至' +
    trail.dest +
    '。';
  const lines = [route];
  for (const p of c.palaces) {
    const touches = periods.filter((x) => x.dest === p.name);
    const ji = touches.filter((x) => x.mark === '忌');
    const lu = touches.filter((x) => x.mark === '禄');
    if (ji.length > 1 || (ji.length && lu.length))
      lines.push(
        p.name +
          ' · ' +
          (ji.length > 1 ? '叠忌' : '禄忌同宫') +
          ' · ' +
          [...lu, ...ji].map((e) => e.source + e.star + '化' + e.mark).join('、'),
      );
    const opp = periods.filter(
      (e) => e.dest === c.palaces.find((x) => x.branch === (p.branch + 6) % 12)!.name && e.mark === '忌',
    );
    if (lu.length && opp.length)
      lines.push(
        p.name +
          '禄忌对照 · ' +
          [...lu, ...opp].map((e) => e.source + e.star + '化' + e.mark + '入' + e.dest).join('、'),
      );
  }
  return { outgoing, incoming, periods, lines };
}

export function adjacent(c: ZiweiChart, p: Palace) {
  const side = [11, 1].map((n) => c.palaces.find((x) => x.branch === (p.branch + n) % 12)!);
  const pairs = [
    ['左辅', '右弼', '可对照两侧的协作资源'],
    ['天魁', '天钺', '可留意两侧的引荐渠道'],
    ['文昌', '文曲', '看表达与文书如何相互支持'],
    ['擎羊', '陀罗', '推进和延误都需要留出缓冲'],
    ['火星', '铃星', '留意临时改变安排'],
    ['地空', '地劫', '复核可用的人力与物资'],
  ];
  return pairs.flatMap(([a, b, note]) => {
    const names = side.map((x) => x.stars.find((s) => s.name === a || s.name === b)?.name);
    return names[0] && names[1] && names[0] !== names[1]
      ? [side.map((x, i) => x.name + '的' + names[i]).join('与') + '夹' + p.name + '，' + note + '。']
      : [];
  });
}

export function traceRoute(c: ZiweiChart, start: string, marks: SiHua[]) {
  const { natal } = mapFlights(c, c.lunarInfo.lunarYear);
  const path: typeof natal = [];
  const seen = new Map<string, number>([[start, 0]]);
  let source = start;
  for (const mark of marks) {
    const edge = natal.find((e) => e.source === source && e.mark === mark);
    if (!edge) throw Error('未知宫位或四化');
    path.push(edge);
    const cycle = seen.get(edge.dest);
    if (cycle !== undefined) return { path, cycle };
    seen.set(edge.dest, path.length);
    source = edge.dest;
  }
  return { path, cycle: null };
}
