import { Lunar, LunarMonth } from 'lunar-javascript';
import { astro } from 'iztro';
import type { ZiweiChart } from '../ziwei/types';
import { TOPIC_PALACE_NAME, type TopicKey } from '../ziwei/db-analysis';
import { getLiuYueSiHua, getYearStemIndex } from '../ziwei/sihua';
import { named, major } from './rules';
import { annual } from './explore';
const months = '正 二 三 四 五 六 七 八 九 十 冬 腊'.split(' ');
const hints = {
  禄: '核对可用资源，分清已落实和仍在谈的部分',
  权: '明确分工和谁来决策',
  科: '把约定、反馈和结果记录下来',
  忌: '先找出反复卡住的环节，留下调整空间',
};
function dayString(year: number, month: number, day: number) {
  const s = Lunar.fromYmd(year, month, day).getSolar();
  return [s.getYear(), String(s.getMonth()).padStart(2, '0'), String(s.getDay()).padStart(2, '0')].join(
    '-',
  );
}
export function annualCalendar(c: ZiweiChart, topic: TopicKey, year: number) {
  const b = c.birthInfo;
  const chart = astro.bySolar(
    [b.year, b.month, b.day].join('-'),
    b.hour,
    b.gender === 'male' ? '男' : '女',
    true,
    'zh-CN',
  );
  const target = named(c, TOPIC_PALACE_NAME[topic]);
  const periods = [];
  for (let m = 1; m <= 12; m++) {
    for (const signed of [m, -m]) {
      const month = LunarMonth.fromYm(year, signed);
      if (!month) continue;
      const leap = signed < 0;
      for (const day of leap ? [1, 16] : [1]) {
        const date = dayString(year, signed, day);
        const end = dayString(year, signed, leap && day === 1 ? 15 : month.getDayCount());
        const { monthly } = chart.horoscope(date, 0);
        const p = c.palaces.find((x) => x.branch === (monthly.index + 2) % 12)!;
        const { transforms, stemName } = getLiuYueSiHua(getYearStemIndex(year), m, {
          isLeapMonth: leap,
          liuriDay: day,
          nextYearStem: getYearStemIndex(year + 1),
        });
        const marks = Object.entries(transforms).flatMap(([kind, star]) =>
          target.stars.some((s) => s.name === star)
            ? [
                {
                  kind,
                  text: star + '化' + kind + '入' + target.name,
                  hint: hints[kind as keyof typeof hints],
                },
              ]
            : [],
        );
        const dist = Math.abs(p.branch - target.branch);
        const link = dist === 0 ? '本宫' : dist === 6 ? '对宫' : dist === 4 || dist === 8 ? '三合' : '';
        const advice = marks.length
          ? marks.map((x) => x.hint).join('，')
          : link
            ? '可对照' + p.name + '与' + target.name + '之间的联系，复盘一次实际经历'
            : '未见月干四化直入主题宫，沿用年度安排';
        periods.push({
          name: (leap ? '闰' : '') + months[m - 1] + '月' + (leap ? (day === 1 ? '上半' : '下半') : ''),
          date,
          end,
          stemName,
          palace: p.name,
          stars: (p.isEmpty ? '借' : '') + major(p).join('、'),
          link,
          marks: marks.map((x) => x.text),
          advice,
        });
      }
    }
  }
  return { year: annual(c, topic, year), topic, periods };
}
