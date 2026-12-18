import type { ZiweiChart } from '../ziwei/types';
import { getSiHuaByStem, getLiuNianSiHua } from '../ziwei/sihua';
import { TOPIC_PALACE_NAME } from '../ziwei/db-analysis';
import { major } from './rules';

// 对显式盘面陈述作确定性核对，不把模型的推论当作排盘事实。
export function verifyAnswer(text: string, charts: ZiweiChart[], citations: Set<string>) {
  const issues = new Set<string>();
  const palaces = new Set(Object.values(TOPIC_PALACE_NAME));
  const plain = text.replaceAll('*', '');
  for (const m of plain.matchAll(
    /(?:([甲乙])方?[·的 ]*)?(?:本命)?(紫微|天机|太阳|武曲|天同|廉贞|天府|太阴|贪狼|巨门|天相|天梁|七杀|破军)(?:星)?(?:坐守|坐|落在|位于|在|入)(?:本命)?([\u4e00-\u9fa5]{2})/g,
  )) {
    const [, side, star, name] = m;
    const chart = charts[side === '乙' ? 1 : 0];
    if (!chart || (!side && charts.length > 1) || !palaces.has(name)) continue;
    const p = chart.palaces.find((x) => x.name === name)!;
    const actual = chart.palaces.find((x) => x.stars.some((t) => t.name === star))!;
    if (p !== actual)
      issues.add(
        (side ?? '') +
          star +
          '实坐' +
          actual.name +
          (p.isEmpty && major(p).includes(star) ? '，' + name + '为借星' : '，请复核“' + m[0] + '”'),
      );
  }
  for (const [, year, star, kind] of plain.matchAll(
    /(\d{4})\s*年(?:流年)?[，、· ]*([\u4e00-\u9fa5]{2})化([禄权科忌])/g,
  )) {
    const actual = getLiuNianSiHua(Number(year), charts[0]?.birthInfo).transforms[
      kind as '禄' | '权' | '科' | '忌'
    ];
    if (actual !== star) issues.add(year + ' 年按本盘年干应为' + actual + '化' + kind);
  }
  for (const [, id] of plain.matchAll(/〔出处[：:]([^〕]+)〕/g))
    if (!citations.has(id)) issues.add('本轮检索未返回段落 ' + id);
  for (const [, side, star, mark] of plain.matchAll(
    /(?:([甲乙])方?)?(?:生年|本命)([\u4e00-\u9fa5]{2})化([禄权科忌])/g,
  )) {
    if (!side && charts.length > 1) continue;
    const c = charts[side === '乙' ? 1 : 0];
    if (!c) continue;
    const correct = getSiHuaByStem(c.lunarInfo.yearStem, c.birthInfo)[mark as '禄' | '权' | '科' | '忌'];
    if (star !== correct) issues.add((side ?? '') + '生年应为' + correct + '化' + mark);
  }
  for (const [, year, age] of plain.matchAll(/(\d{4})\s*年[，、· （(]*虚岁\s*(\d+)/g)) {
    const expected = Number(year) - charts[0].lunarInfo.lunarYear + 1;
    if (charts.length === 1 && Number(age) !== expected)
      issues.add(year + ' 年按农历年应为虚岁 ' + expected);
  }
  return [...issues];
}
