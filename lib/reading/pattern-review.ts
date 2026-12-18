import type { ZiweiChart } from '../ziwei/types';
import { detectPatterns } from '../ziwei/patterns';
import { mapFlights } from './paths';
import { getYearBranchIndex } from '../ziwei/sihua';
import { getDaXianIndexForYear } from '../ziwei/yunxian-context';

export function patternReview(c: ZiweiChart, year: number, patterns = detectPatterns(c)) {
  const { periods } = mapFlights(c, year);
  const dx = c.daXians[getDaXianIndexForYear(c, year)];
  const tai = c.palaces.find((p) => p.branch === getYearBranchIndex(year))!;
  const contacts = patterns.map((p) => {
    const names = new Set(p.palaces);
    const touches = periods
      .filter((e) => e.source !== '生年' && names.has(e.dest))
      .map((e) => e.source + e.star + '化' + e.mark + '入' + e.dest);
    if (dx && names.has(dx.palaceName)) touches.unshift('大限入' + dx.palaceName);
    if (names.has(tai.name)) touches.unshift('太岁入' + tai.name);
    return { name: p.name, touches, breaking: p.conditions?.breaking ?? [] };
  });
  const group = c.palaces.filter((p) => [0, 4, 6, 8].includes((p.branch - c.mingGongBranch + 12) % 12));
  const present = new Set(
    group.flatMap((p) => p.stars.flatMap((s) => (s.siHua ? [s.name, '化' + s.siHua] : [s.name]))),
  );
  if (group.find((p) => p.branch === c.mingGongBranch)!.stars.some((s) => s.name === '紫微'))
    present.add('紫微入命');
  const requirements = {
    君臣庆会: ['紫微入命', '左辅', '右弼'],
    杀破狼: ['七杀', '破军', '贪狼'],
    机月同梁: ['天机', '太阴', '天同', '天梁'],
    双禄朝垣: ['禄存', '化禄'],
    三奇加会: ['化禄', '化权', '化科'],
  };
  const checks = Object.entries(requirements).map(([name, required]) => ({
    name,
    required,
    missing: required.filter((x) => !present.has(x)),
  }));
  return { contacts, checks };
}
