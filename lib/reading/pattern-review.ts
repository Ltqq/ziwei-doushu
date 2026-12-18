import type { ZiweiChart } from '../ziwei/types';
import { detectPatterns } from '../ziwei/patterns';
import { DING_GUI_GE } from '../ziwei/patterns-dinggui';
import { DING_FU_GE } from '../ziwei/patterns-dingfu';
import { DING_PIN_GE } from '../ziwei/patterns-dingpin';
import { DING_ZA_GE, detectDingZa } from '../ziwei/patterns-dingza';
import { mapFlights } from './paths';
import { getYearBranchIndex } from '../ziwei/sihua';
import { getDaXianIndexForYear } from '../ziwei/yunxian-context';

export function patternReview(c: ZiweiChart, year: number, patterns = detectPatterns(c)) {
  const { periods } = mapFlights(c, year);
  const dx = c.daXians[getDaXianIndexForYear(c, year)];
  const tai = c.palaces.find((p) => p.branch === getYearBranchIndex(year))!;
  const contacts = patterns
    .filter((p) => p.palaces.length)
    .map((p) => {
      const names = new Set(
        p.palaces.map((n) =>
          n === '身宫' ? c.palaces.find((x) => x.branch === c.shenGongBranch)!.name : n,
        ),
      );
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
  const windows = detectDingZa(c, { age: year - c.lunarInfo.lunarYear + 1 }).map(
    ({ name, no, status, unit, startAge, endAge, palaceName, detail }) => ({
      name,
      no,
      status,
      unit,
      startAge,
      endAge,
      palaceName,
      detail,
    }),
  );
  const differences = patterns.flatMap((p) => {
    const strict = classicRules.find((x) => x.name === p.name);
    if (!strict || p.source?.includes('·卷一·')) return [];
    return [p.name + '仅符合宽松组合，严判另要求「' + strict.note + '」。'];
  });
  return { contacts, checks, windows, differences };
}

const groups = [
  { table: '定贵局', rules: DING_GUI_GE },
  { table: '定富局', rules: DING_FU_GE },
  { table: '定贫贱局', rules: DING_PIN_GE },
];
const classicRules = groups.flatMap((g) => g.rules);
export function classicAudit(c: ZiweiChart) {
  const natal = groups.map(({ table, rules }) => ({
    table,
    items: rules.map(({ name, no, status, note, fn }) => ({
      name,
      no,
      status,
      note,
      matched: fn ? fn(c) : null,
    })),
  }));
  const windows = detectDingZa(c);
  return {
    natal,
    periods: DING_ZA_GE.map(({ name, no, status, note, unit }) => ({
      name,
      no,
      status,
      note,
      unit,
      windows: windows
        .filter((x) => x.no === no)
        .map(({ startAge, endAge, palaceName, detail }) => ({
          startAge: startAge!,
          endAge: endAge!,
          palaceName,
          detail,
        })),
    })),
  };
}
