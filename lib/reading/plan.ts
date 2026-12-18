import type { ZiweiChart } from '../ziwei/types';
import { TOPIC_LABEL, type TopicKey } from '../ziwei/db-analysis';
import { timeline, perspectives } from './explore';
import { annualCalendar } from './calendar';

const topics: Partial<Record<TopicKey, RegExp>> = {
  career: /事业|工作|升职|转岗|跳槽|创业/,
  love: /感情|对象|婚|恋爱|伴侣/,
  wealth: /收入|财运|财务|财富|开销/,
  family: /手足|兄弟|姐妹/,
  health: /健康|作息|休息/,
  children: /子女|孩子/,
  home: /房产|居住|田宅|搬家/,
  friends: /朋友|人际|合作/,
  move: /迁移|出差|异地|外出/,
  spirit: /精神|福德/,
  parents: /长辈|父母/,
  personality: /性格/,
};
export function dialogueFocus(questions: string[], fallback: TopicKey) {
  for (const q of questions.slice().reverse()) {
    const hit = (Object.keys(topics) as TopicKey[]).find((t) => topics[t]!.test(q));
    if (hit) return hit;
  }
  return fallback;
}

export function questionPlan(c: ZiweiChart, question: string, fallback: TopicKey, selected: number) {
  const birth = c.lunarInfo.lunarYear;
  const now = birth + c.currentAge - 1;
  const focus = dialogueFocus([question], fallback);
  const years = [
    ...new Set(
      Array.from(question.matchAll(/(?:^|[^\d])((?:18|19|20|21)\d{2})(?!\d)/g), (m) => Number(m[1])),
    ),
  ];
  if (!years.length) {
    if (/去年/.test(question)) years.push(now - 1);
    if (/今年/.test(question)) years.push(now);
    if (/明年/.test(question)) years.push(now + 1);
    if (/后年/.test(question)) years.push(now + 2);
  }
  const span = question.match(/(过去|近|未来|今后|接下来)\s*(二十|十|五|三|两|一|\d{1,2})\s*年/);
  const count = span
    ? Math.min(
        20,
        Number(span[2]) ||
          ({ 二十: 20, 十: 10, 五: 5, 三: 3, 两: 2, 一: 1 } as Record<string, number>)[span[2]] ||
          1,
      )
    : 0;
  const records = [];
  const valid = (y: number) => y >= birth && y < birth + 120;
  if (years.length || count) {
    const start = count
      ? span?.[1] === '过去'
        ? now - count
        : span?.[1] === '近'
          ? now - count + 1
          : now
      : Math.min(...years);
    const end = count ? start + count - 1 : Math.max(...years);
    const requested =
      end - start < 20
        ? Array.from({ length: end - start + 1 }, (_, i) => start + i)
        : years.slice(0, 20);
    records.push({
      name: '年份对照',
      data: requested.map((y) =>
        valid(y) ? timeline(c, focus, y, 1)[0] : { year: y, error: '超出排盘范围' },
      ),
    });
  }
  const y = years[0] ?? selected;
  if (/逐月|每月|各月|月份|月度|流月/.test(question) && valid(y))
    records.push({ name: '月历', data: annualCalendar(c, focus, y).periods });
  if (/三合|飞星|钦天|流派|自化/.test(question))
    records.push({ name: '流派对读', data: perspectives(c, focus) });
  return { topic: TOPIC_LABEL[focus], records };
}
