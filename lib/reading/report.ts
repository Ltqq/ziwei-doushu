import { simplified } from '../ziwei/script';
import { classicAudit, patternReview } from './pattern-review';
import { corpusCompatible, profileLabel } from '../ziwei/profile';
import { examples } from './catalog';
import { getLiuYueSiHua, getLiuRiSiHua, getLiuShiSiHua, getYearStemIndex } from '../ziwei/sihua';
import { readFile } from 'node:fs/promises';
import { gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { astrolabeForBirth } from '../ziwei/algorithm';
import { Solar } from 'lunar-javascript';
import { generateChart } from '../ziwei/algorithm';
import { GUIDE, TOPIC_LABEL, TOPIC_PALACE_NAME, type TopicKey } from '../ziwei/db-analysis';
import { BRANCHES } from '../ziwei/constants';
import { derive, major, smallLimit, starText } from './rules';
import { dimensionSummary, matchSummary } from './match';
import { getYearBranchIndex, getDaXianSiHua, getLiuNianSiHua } from '../ziwei/sihua';
import { getDaXianIndexForYear } from '../ziwei/yunxian-context';
import { detectPatterns } from '../ziwei/patterns';
import { searchClassics } from '../classics';
import type { BirthInfo, Palace, ZiweiChart } from '../ziwei/types';

type Texts = Record<TopicKey, string>;
interface RecordV32 {
  engine: string;
  k: string;
  wxj: string;
  mingBranch: number;
  shenBranch: number;
  natal: Texts;
  daxian: { age: number[]; b: number; c: Texts }[];
  liunian: {
    age: number;
    b: number;
    palace: string;
    taisuiBranch: number;
    taisuiPalace: string;
    c: Texts;
  }[];
  flow12: { b: number; palace: string; major: string[]; note: string }[];
}
export type Selection = {
  view: 'mingpan' | 'daxian' | 'liunian';
  year: number;
  topic: TopicKey;
  experimental?: boolean;
  focus?: string;
  date?: string;
  hour?: number;
};
export class InvalidInput extends Error {}
export function chartOf(b: BirthInfo) {
  if (!b || b.year < 1899 || b.year > 2051) throw new InvalidInput('请检查出生日期');
  const { year, month, day, hour, gender } = b;
  try {
    return generateChart({
      year,
      month,
      day,
      hour,
      gender,
      unknownTime: b.unknownTime === true,
      brightnessSchool: b.brightnessSchool,
      geng: b.geng,
      leapMonthPolicy: b.leapMonthPolicy,
    });
  } catch {
    throw new InvalidInput('排盘日期、性别、时辰或流派口径无效');
  }
}
export function recordKey(chart: ZiweiChart) {
  // split 把闰月下半月归入次月。分片仍以原始日数为键，即使次月只有 29 天。
  const b = chart.birthInfo;
  const lunar = Solar.fromYmd(b.year, b.month, b.day).getLunar();
  const lunarDay = lunar.getDay();
  const lunarMonth = Math.abs(lunar.getMonth()) + Number(lunar.getMonth() < 0 && lunarDay > 15);
  const lunarYear = lunar.getYear();
  return (
    [(((lunarYear - 4) % 60) + 60) % 60, lunarMonth, lunarDay]
      .map((n) => String(n).padStart(2, '0'))
      .join('-') +
    '-' +
    chart.birthInfo.hour +
    '-' +
    chart.birthInfo.gender
  );
}

async function loadRecord(chart: ZiweiChart, key: string) {
  try {
    const file = join(process.env.ZIWEI_DATA_DIR || './data', key + '.json.gz');
    const data: RecordV32 = JSON.parse((await promisify(gunzip)(await readFile(file))).toString());
    if (
      data.k !== key ||
      data.daxian?.length !== 12 ||
      data.liunian?.length !== 120 ||
      data.flow12?.length !== 12 ||
      chart.palaces.some((p) => {
        const flow = data.flow12.find((f) => f.b === p.branch);
        const stars = p.stars
          .filter((s) => s.type === 'major')
          .map((s) => s.name)
          .sort();
        return (
          flow?.palace !== p.name ||
          typeof flow.note !== 'string' ||
          flow.major
            .map((name) => name.slice(0, 2))
            .sort()
            .join() !== stars.join()
        );
      }) ||
      chart.daXians.some((d, i) => {
        const row = data.daxian[i];
        return row.b !== d.palaceBranch || row.age[0] !== d.startAge || row.age[1] !== d.endAge;
      }) ||
      data.liunian.some((row, i) => {
        const palace = smallLimit(chart, i + 1);
        const branch = getYearBranchIndex(chart.lunarInfo.lunarYear + i);
        return (
          row.age !== i + 1 ||
          row.b !== palace.branch ||
          row.palace !== palace.name ||
          row.taisuiBranch !== branch ||
          row.taisuiPalace !== chart.palaces.find((p) => p.branch === branch)?.name
        );
      }) ||
      ![data.natal, ...data.daxian.map((x) => x.c), ...data.liunian.map((x) => x.c)].every(
        (row) => row && Object.keys(TOPIC_LABEL).every((k) => typeof row[k as TopicKey] === 'string'),
      ) ||
      data.engine !== 'ouranic-v3.2' ||
      data.wxj !== chart.wuxingJuName ||
      data.mingBranch !== chart.mingGongBranch ||
      data.shenBranch !== chart.shenGongBranch
    )
      throw Error('数据与命盘不一致，请检查分片版本');
    return data;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

function palaceLine(p: Palace) {
  const stars = p.stars.filter(
    (s) => s.type === 'major' || s.siHua || s.type === 'sha' || s.type === 'lucky',
  );
  return (
    p.name +
    '（' +
    BRANCHES[p.branch] +
    '）' +
    (p.isEmpty ? '借对宫 ' + major(p).join('、') + ' · ' : '') +
    stars
      .map(
        (s) =>
          s.name +
          (s.brightnessRaw ? '(' + s.brightnessRaw + ')' : '') +
          (s.siHua ? '化' + s.siHua : ''),
      )
      .join('、')
  );
}
export function facts(c: ZiweiChart) {
  return {
    排盘口径: profileLabel(c.birthInfo),
    ...(c.birthInfo.unknownTime
      ? { 时辰说明: '出生时辰未确认，本盘为假设候选，所有推论需注明此限制' }
      : {}),
    五行局: c.wuxingJuName,
    命宫: BRANCHES[c.mingGongBranch],
    身宫: BRANCHES[c.shenGongBranch],
    性别: c.birthInfo.gender,
    当前虚岁: c.currentAge,
    十二宫: c.palaces.map(palaceLine),
    大限: c.daXians.map((d) => [d.startAge, d.endAge, d.palaceName]),
    格局: detectPatterns(c).map((p) => p.name),
  };
}

function shortPeriods(chart: ZiweiChart, s: Selection, data: RecordV32 | null) {
  if (!s.date) return [];
  if (
    typeof s.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(s.date) ||
    !Number.isInteger(s.hour) ||
    s.hour === undefined ||
    s.hour < 0 ||
    s.hour > 11
  )
    throw new InvalidInput('日期或时辰无效');
  const [y, m, d] = s.date.split('-').map(Number);
  if (
    y < 1899 ||
    y > 2180 ||
    new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) !== s.date ||
    Solar.fromYmd(y, m, d).getLunar().getYear() !== s.year
  )
    throw new InvalidInput('日期与所选农历年不一致');
  const h = astrolabeForBirth(chart.birthInfo).horoscope(s.date, s.hour);
  const lunar = Solar.fromYmd(y, m, d).getLunar();
  const month = Math.abs(lunar.getMonth()),
    leap = lunar.getMonth() < 0;
  const daily = getLiuRiSiHua(s.year, month, lunar.getDay(), leap, chart.birthInfo);
  const marks = [
    getLiuYueSiHua(
      getYearStemIndex(s.year),
      month,
      {
        isLeapMonth: leap,
        liuriDay: lunar.getDay(),
        nextYearStem: getYearStemIndex(s.year + 1),
      },
      chart.birthInfo,
    ),
    daily,
    daily && getLiuShiSiHua(daily.stemIndex, s.hour, chart.birthInfo),
  ];
  return [h.monthly, h.daily, h.hourly].map((period, i) => {
    // iztro 的宫序从寅开始，分片以子为 0。
    const branch = (period.index + 2) % 12;
    const p = chart.palaces.find((p) => p.branch === branch)!;
    return (
      period.name +
      ' · ' +
      palaceLine(p) +
      '\n' +
      (data?.flow12.find((f) => f.b === branch)?.note ?? starText(p)) +
      (marks[i]
        ? '\n本地叠盘 · ' +
          Object.entries(marks[i].transforms)
            .map(
              ([kind, star]) =>
                star +
                '化' +
                kind +
                '入' +
                chart.palaces.find((q) => q.stars.some((t) => t.name === star))!.name,
            )
            .join('、')
        : '')
    );
  });
}

function adjustYears(c: ZiweiChart, data: RecordV32 | null) {
  // 一盘可跨多个甲子。以虚岁 1 对应的正文年为锚，只转换带“年”的数字。
  const anchor = data?.liunian[0].c.overview.match(/(\d{4})\s*年/)?.[1];
  const shift = anchor ? c.lunarInfo.lunarYear - Number(anchor) : 0;
  const adjust = (value: string) =>
    value.replace(/\b(\d{4})(?=\s*年)/g, (_, y) => String(Number(y) + shift));
  return adjust;
}

async function sourceFor(c: ZiweiChart, key: string) {
  if (!corpusCompatible(c.birthInfo)) return { data: null, warning: '' };
  try {
    const data = await loadRecord(c, key);
    return { data, warning: '' };
  } catch {
    return {
      data: null,
      warning: '本盘公开资料损坏、无法读取或与当前盘不符，已改用本地规则。请重新导入。',
    };
  }
}

export async function searchReadings(
  c: ZiweiChart,
  input: { query: string; topic?: TopicKey; view?: Selection['view']; offset?: number },
) {
  const { query, topic, view, offset = 0 } = input;
  if (
    typeof query !== 'string' ||
    !query.trim() ||
    query.length > 40 ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    (topic !== undefined && !Object.hasOwn(TOPIC_LABEL, topic)) ||
    (view !== undefined && !['mingpan', 'daxian', 'liunian'].includes(view))
  )
    throw new InvalidInput('请输入有效的搜索词和范围');
  const { data, warning } = await sourceFor(c, recordKey(c));
  const adjust = adjustYears(c, data);
  const topics = topic ? [topic] : (Object.keys(TOPIC_LABEL) as TopicKey[]);
  const first = c.lunarInfo.lunarYear;
  const periods: { view: Selection['view']; year: number; title: string; raw?: Texts }[] = [
    { view: 'mingpan', year: first, title: '本命', raw: data?.natal },
    ...c.daXians.map((d) => ({
      view: 'daxian' as const,
      year: first + d.startAge - 1,
      title: '大限 ' + d.startAge + '–' + d.endAge + ' 岁',
      raw: data?.daxian.find((x) => x.age[0] === d.startAge && x.b === d.palaceBranch)?.c,
    })),
    ...Array.from({ length: 120 }, (_, i) => ({
      view: 'liunian' as const,
      year: first + i,
      title: first + i + ' 年 · 虚岁 ' + (i + 1),
      raw: data?.liunian.find((x) => x.age === i + 1)?.c,
    })),
  ];
  const hits = [];
  const term = simplified(query.trim());
  // 同一时间词也会出现在前后年的回顾中，优先定位本人查询的年份。
  const target = term.match(/^(\d{4})\s*年?$/)?.[1];
  if (target)
    periods.sort(
      (a, b) =>
        Number(b.view === 'liunian' && b.year === +target) -
        Number(a.view === 'liunian' && a.year === +target),
    );
  let total = 0;
  for (const p of periods) {
    if (view && view !== p.view) continue;
    for (const t of topics) {
      const selection = { year: p.year, view: p.view, topic: t };
      const raw = p.raw?.[t];
      const text =
        p.title +
        ' · ' +
        TOPIC_LABEL[t] +
        '\n' +
        (raw ? adjust(raw) : derive(c, selection).text).replaceAll('**', '');
      const needle = target && p.view === 'liunian' && p.year === +target ? target + ' 年' : term;
      const i = text.indexOf(needle);
      if (i < 0) continue;
      if (total++ < offset || hits.length >= 20) continue;
      hits.push({
        selection,
        title: p.title + ' · ' + TOPIC_LABEL[t],
        imported: !!raw,
        before: text.slice(Math.max(0, i - 36), i),
        match: needle,
        after: text.slice(i + needle.length, i + needle.length + 60),
      });
    }
  }
  return { total, hits, warning };
}
export type ReadingSearch = Awaited<ReturnType<typeof searchReadings>>;

export async function report(c: ZiweiChart, s: Selection) {
  const age = s?.year - c.lunarInfo.lunarYear + 1;
  if (
    !s ||
    typeof s.topic !== 'string' ||
    !Object.hasOwn(GUIDE, s.topic) ||
    !['mingpan', 'daxian', 'liunian'].includes(s.view) ||
    !Number.isInteger(s.year) ||
    age < 1 ||
    age > 125 ||
    (s.date && s.view !== 'liunian')
  )
    throw new InvalidInput('请选择有效的主题和运限');
  const key = recordKey(c);
  const compatible = corpusCompatible(c.birthInfo);
  const { data, warning } = await sourceFor(c, key);
  const p = c.palaces.find((p) => p.name === TOPIC_PALACE_NAME[s.topic])!;
  const group = [0, 6, 4, 8].map((n) => c.palaces.find((q) => q.branch === (p.branch + n) % 12)!);
  const dx = getDaXianIndexForYear(c, s.year);
  const decade = c.daXians[dx];
  const annual = data?.liunian.find((l) => l.age === age);
  const ten = data?.daxian.find((d) => d.age[0] === decade?.startAge && d.b === decade?.palaceBranch);
  const mode = s.view;
  const transforms =
    mode === 'mingpan'
      ? null
      : mode === 'liunian'
        ? getLiuNianSiHua(s.year, c.birthInfo)
        : getDaXianSiHua(c, dx);
  const overlay = transforms
    ? Object.entries(transforms.transforms)
        .map(([k, star]) => {
          const palace = c.palaces.find((q) => q.stars.some((t) => t.name === star));
          return star + '化' + k + '入' + (palace?.name ?? '未定位');
        })
        .join(' · ')
    : '';
  const title =
    mode === 'mingpan'
      ? '本命'
      : mode === 'daxian'
        ? decade
          ? '大限 ' + decade.startAge + '–' + decade.endAge + ' 岁 · ' + decade.palaceName
          : '未入大限'
        : s.year +
          ' 年 · 虚岁 ' +
          age +
          ' · 小限 ' +
          smallLimit(c, age).name +
          ' / 太岁 ' +
          c.palaces.find((q) => q.branch === getYearBranchIndex(s.year))!.name;
  const sources = major(p).flatMap((star) =>
    searchClassics(star, 1).map(
      (h) =>
        '《' +
        h.bookTitle +
        '》' +
        h.chapterTitle +
        ' · ' +
        h.paragraphId +
        ' ' +
        h.snippet.replace(/<\/?mark>/g, ''),
    ),
  );
  const text = (mode === 'mingpan' ? data?.natal : mode === 'daxian' ? ten?.c : annual?.c)?.[s.topic];
  const adjust = adjustYears(c, data);
  const local = derive(c, s);
  const patterns = detectPatterns(c);
  return {
    key,
    examples: compatible && mode === 'mingpan' ? await examples(c, key, s.topic) : null,
    title,
    topic: TOPIC_LABEL[s.topic],
    overlay,
    lines: group.map(palaceLine),
    sources,
    periods: shortPeriods(c, s, data),
    warning,
    imported: !!text,
    source: text ? 'Ouranic · final-edition v3.2' : '本地规则解读',
    local,
    text: text ? adjust(text) : local.text,
    patternReview: patternReview(c, s.year, patterns),
    classicAudit: classicAudit(c),
    patterns: patterns.map((p) =>
      [
        p.name + (p.source?.includes('·卷一·') ? ' · 条文判定 · ' : ' · 组合参考 · ') + p.description,
        ...(
          [
            ['成立', p.conditions?.required],
            ['助力', p.conditions?.bonus],
            ['破格提示', p.conditions?.breaking],
          ] as const
        ).flatMap(([title, items]) => (items?.length ? [title + ' · ' + items.join('、')] : [])),
        p.conditions?.breaking?.length && p.conditions.bonus?.length
          ? '有助力，也有破格条件，保留两项分别核对。'
          : '',
        p.source,
      ]
        .filter(Boolean)
        .join('\n'),
    ),
    related:
      mode === 'mingpan'
        ? []
        : [data?.natal[s.topic], mode === 'liunian' ? ten?.c[s.topic] : null]
            .filter((v): v is string => !!v)
            .map((v) => adjust(v).slice(0, 600)),
  };
}
export type Reading = Awaited<ReturnType<typeof report>>;

export function compare(a: ZiweiChart, b: ZiweiChart) {
  const topics: TopicKey[] = [
    'overview',
    'love',
    'spirit',
    'wealth',
    'career',
    'home',
    'move',
    'family',
    'children',
    'friends',
  ];
  const rows = topics.map((topic) => {
    const [left, right] = [a, b].map((c) => c.palaces.find((p) => p.name === TOPIC_PALACE_NAME[topic])!);
    const common = major(left).filter((star) => major(right).includes(star));
    const lenses = ['甲方解读 · ' + starText(left), '乙方解读 · ' + starText(right)];
    return {
      shared: common.length > 0,
      text:
        '**【' +
        TOPIC_LABEL[topic] +
        '】**\n甲 · ' +
        palaceLine(left) +
        '\n乙 · ' +
        palaceLine(right) +
        '\n' +
        (common.length ? '共同主星（含借星）' + common.join('、') : '主星配置各异') +
        '\n' +
        lenses.join('\n') +
        '\n' +
        GUIDE[topic],
    };
  });
  const timing = [a, b].map((c, i) => {
    const dx = c.daXians[c.currentDaXianIndex];
    return (
      (i === 0 ? '甲' : '乙') +
      ' · ' +
      (dx ? dx.startAge + '–' + dx.endAge + ' 岁行' + dx.palaceName : '未入大限')
    );
  });
  return (
    (a.birthInfo.unknownTime || b.birthInfo.unknownTime
      ? '**时辰待核实，以下仅为子时示例盘对照。请同时查看候选范围。**\n\n'
      : '') +
    matchSummary(
      a,
      b,
      Math.max(
        a.lunarInfo.lunarYear,
        b.lunarInfo.lunarYear,
        a.lunarInfo.lunarYear + a.currentAge - 1,
        b.lunarInfo.lunarYear + b.currentAge - 1,
      ),
    ) +
    '\n\n' +
    dimensionSummary(a, b) +
    '\n\n' +
    '十项主星对照 · ' +
    rows.filter((r) => r.shared).length +
    '/10 项有同星（含借星）。此数仅统计重合，不代表关系好坏。\n' +
    timing.join('\n') +
    '\n\n' +
    rows.map((r) => r.text).join('\n\n')
  );
}
