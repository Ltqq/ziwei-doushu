import { orientation, lifeAxis } from './context';
import { adjacent } from '../paths';
import { associations, synthesisEvidence } from './evidence';
import { synthesize } from './synthesis';
import type { Palace, ZiweiChart, Star, SiHua } from '../../ziwei/types';
import { BRANCHES } from '../../ziwei/constants';
import { SCHOOL_AX } from '../../ziwei/school-tables.generated';
import { getDaXianIndexForYear } from '../../ziwei/yunxian-context';
import { getYearBranchIndex, getSiHuaByStem, getLiuNianSiHua } from '../../ziwei/sihua';
import { TOPIC_LABEL, TOPIC_PALACE_NAME, type TopicKey } from '../../ziwei/db-analysis';
import stars from './stars.json';
import pairs from './pairs.json';
import transforms from './transforms.json';

const traits: Record<string, Record<string, string>> = stars;
const combinations: Record<string, string> = pairs;
const hua: Record<SiHua, Record<string, string>> = transforms;
const strong = new Set(['左辅', '右弼', '文昌', '文曲', '天魁', '天钺', '禄存']);
const sha = new Set(['擎羊', '陀罗', '火星', '铃星', '地空', '地劫']);
const topics: Record<TopicKey, [string, string, string]> = {
  overview: [
    '自己拿主意、向外争取机会',
    '同时扛下几件超出精力的事',
    '先选一件最重要的事，分别列出可调动的人、时间和预算。',
  ],
  personality: [
    '在熟悉的节奏中发挥长处',
    '压力下把惯常做法当作唯一选择',
    '回顾一次临时变化，区分当时的第一反应与最后的选择。',
  ],
  love: [
    '说清双方对关系的期待',
    '一方以为已经说清，另一方仍在猜测',
    '先各说一件想保留的个人习惯，再谈一起生活时怎样协调。',
  ],
  career: [
    '争取职责明确的项目',
    '责任先落到自己身上，授权和资源却没跟上',
    '开始新任务前，把目标、决策人和验收条件写清楚。',
  ],
  wealth: [
    '梳理稳定的收入来源',
    '把未落实的收入提前算进可用余额',
    '将已经到账、尚待结算和固定支出分开记录。',
  ],
  health: [
    '建立能持续的休息节奏',
    '连续忙碌后忽略自己的感受',
    '传统星象不用于诊断。可以记录作息与感受，身体不适请咨询医生。',
  ],
  family: [
    '与熟悉的人分工协作',
    '因关系亲近而略过责任边界',
    '共同办事前先确认谁负责、谁决定、费用怎样分。',
  ],
  children: [
    '陪伴晚辈形成自己的方法',
    '把关心变成替对方决定',
    '先问对方需要建议还是示范，留出独立尝试的空间。',
  ],
  move: [
    '在新环境里拓展合作',
    '把更换地点当成解决所有问题的办法',
    '先短期试住或试合作，核对通勤、成本和支持条件。',
  ],
  friends: ['通过熟人介绍建立合作', '口头承诺与实际投入不一致', '初次合作先约定一项小任务和交付时间。'],
  home: [
    '安排长期稳定的居住方式',
    '共同生活时忽略各自的空间需求',
    '先区分公共区域和个人区域，再讨论预算与维护责任。',
  ],
  spirit: [
    '找到能恢复精力的活动',
    '休息时仍反复推演未完成的事',
    '比较独处、运动和交谈后自己的精力变化。',
  ],
  parents: [
    '吸收长辈和前辈的经验',
    '把尊重意见等同于接受所有安排',
    '先复述对方的顾虑，再说明哪些决定希望自己做。',
  ],
};
export const named = (c: ZiweiChart, name: string) => c.palaces.find((p) => p.name === name)!;
export const major = (p: Palace) =>
  p.isEmpty ? (p.borrowedStars ?? []) : p.stars.filter((s) => s.type === 'major').map((s) => s.name);
export const starReading = (star: string, palace: string) => traits[star]?.[palace];
const at = (c: ZiweiChart, b: number) => c.palaces.find((p) => p.branch === (b + 12) % 12)!;
const label = (p: Palace) => p.name + '（' + BRANCHES[p.branch] + '）';
const show = (s: Star) =>
  s.name + (s.brightnessRaw ? '·' + s.brightnessRaw : '') + (s.siHua ? '化' + s.siHua : '');
export function smallLimit(c: ZiweiChart, age: number) {
  const start = SCHOOL_AX.XIAOXIAN[c.lunarInfo.yearBranch + 1] - 1;
  return at(c, start + ((age - 1) % 12) * (c.birthInfo.gender === 'male' ? 1 : -1));
}
export function starText(p: Palace) {
  const names = major(p);
  const pair =
    names.length === 2
      ? combinations[names.join('')] || combinations[[...names].reverse().join('')]
      : null;
  return [
    ...names.map(
      (n) => (p.isEmpty ? '借' + n + '看' : n + '在') + p.name + '：' + starReading(n, p.name) + '。',
    ),
    ...(pair && p.name !== '疾厄' ? ['双星合看：' + pair + '。'] : []),
  ].join('\n');
}

const factors: Record<string, string> = {
  命宫: '个人选择',
  兄弟: '同辈分工',
  夫妻: '长期合作与承诺',
  子女: '培养与交接',
  财帛: '预算与回报',
  疾厄: '精力与作息',
  迁移: '外部环境',
  仆役: '协作网络',
  官禄: '工作职责',
  田宅: '居住与家庭安排',
  福德: '精神负担与休息',
  父母: '长辈或前辈的意见',
};
function influence(focus: Palace, dest: Palace, kind: SiHua, period = false) {
  if (focus === dest && !period) return hua[kind][dest.name];
  const effect = {
    禄: '可能提供可利用的资源',
    权: '需要明确谁来做决定',
    科: '可借助记录、反馈或他人认可',
    忌: '容易反复，先确认各方的底线',
  }[kind];
  return (
    '从' +
    factors[focus.name] +
    '来看，' +
    (focus === dest ? '这段时间' : factors[dest.name] + '这一环') +
    effect
  );
}
type Finding = { rule: string; where: string; detail: string };
function assess(c: ZiweiChart, p: Palace, axisOnly = false, focus = p) {
  const positions = (axisOnly ? [0, 6] : [0, 6, 4, 8]).map((n) => at(c, p.branch + n));
  const findings: Finding[] = [];
  const risk: string[] = [],
    help: string[] = [];
  positions.forEach((q, i) => {
    const where = ['本宫', '对宫', '三合', '三合'][i] + ' ' + label(q);
    for (const star of q.stars) {
      const item = label(q) + '的' + show(star);
      if (star.siHua) {
        const mark = star.siHua;
        findings.push({
          rule: '生年化' + mark,
          where,
          detail: star.name + '化' + mark + '，' + influence(focus, q, mark) + '。',
        });
        (mark === '忌' ? risk : help).push(item);
      } else if (strong.has(star.name)) {
        help.push(item);
        findings.push({ rule: '辅曜', where, detail: show(star) });
      }
      if (sha.has(star.name)) {
        const bright = ['庙', '旺', '得'].includes(star.brightnessRaw ?? '');
        findings.push({
          rule: bright ? '煞曜得地' : '煞曜会照',
          where,
          detail: show(star) + (bright ? '，先看应变与处理阻力的能力。' : '，需给进度和协作留余地。'),
        });
        if (!bright) risk.push(item);
      }
    }
  });
  const primary = positions[p.isEmpty ? 1 : 0].stars.filter((t) => t.type === 'major');
  const bright = primary.filter((s) => ['庙', '旺', '得'].includes(s.brightnessRaw ?? '')).map(show);
  const dim = primary.filter((s) => ['陷', '不'].includes(s.brightnessRaw ?? '')).map(show);
  const ji = findings.filter((f) => f.rule === '生年化忌');
  const tone = ji.length
    ? '先看化忌'
    : risk.length
      ? help.length
        ? '助力与阻力并见'
        : '留意阻力'
      : help.length
        ? '有助力'
        : '平稳';
  const reason = ji.length
    ? ji.map((f) => f.where + ' ' + f.detail).join('')
    : [...risk.slice(0, 2), ...help.slice(0, 2)].join('、') || '所看宫位未见六煞失地或生年化忌';
  return { tone, reason, findings, help, risk, ji, bright, dim, positions, primary };
}

function relation(p: Palace, q: Palace, axisOnly: boolean) {
  const d = Math.abs(p.branch - q.branch);
  if (!d) return '直接进入';
  if (d === 6) return '从对宫牵动';
  if (!axisOnly && (d === 4 || d === 8)) return '从三合宫牵动';
  return '';
}

export function derive(
  c: ZiweiChart,
  s: { experimental?: boolean; topic: TopicKey; year: number; view: 'mingpan' | 'daxian' | 'liunian' },
) {
  const p = named(c, TOPIC_PALACE_NAME[s.topic]);
  const natal = assess(c, p);
  const [chance, friction, action] = topics[s.topic];
  const title = TOPIC_LABEL[s.topic];
  const intro = p.isEmpty ? '为空宫，借对宫' + label(natal.positions[1]) + '的' : '坐';
  const synthesis = synthesize(s.topic, p, friction, natal);
  const links = synthesisEvidence(p, natal.positions, natal.primary);
  const research = associations(p, natal.primary, s.topic);
  const text = [
    '**【' + title + ' · ' + natal.tone + '】**',
    s.experimental === true && s.topic !== 'health' ? orientation(p, natal.primary) : '',
    synthesis,
    '**【主星与宫位】**',
    starText(p),
    s.topic === 'overview' || s.topic === 'personality' ? lifeAxis(c) : '',
    ...links.slice(0, 2),
    ...adjacent(c, p),
    label(p) +
      intro +
      natal.primary.map(show).join('、') +
      '。' +
      (natal.help.length ? '有利的一面在于' + chance + '。' : '可以从' + chance + '入手。') +
      (natal.risk.length && !synthesis.includes(friction) ? '需要留意' + friction + '。' : ''),
  ];
  if (natal.bright.length || natal.dim.length)
    text.push(
      [
        natal.bright.length ? natal.bright.join('、') + '，主星的特性较容易表现出来。' : '',
        natal.dim.length ? natal.dim.join('、') + '，发挥时更依赖环境与配合。' : '',
      ].join(''),
    );
  const support = natal.help.slice(0, 3).join('、');
  const tension = natal.risk.slice(0, 3).join('、');
  text.push(
    '**【三方四正】**',
    natal.positions
      .slice(1)
      .map(
        (q, i) => (i ? '三合' : '对宫') + label(q) + (q.isEmpty ? '空宫借' : '坐') + major(q).join('、'),
      )
      .join('；') + '。',
    (support && !synthesis.includes(support) ? '助力见于' + support + '。' : '') +
      (tension && !synthesis.includes(tension) ? '阻力见于' + tension + '。' : '') +
      (natal.ji.length ? '化忌单独列出，吉曜不能直接抵消。' : ''),
  );
  for (const f of natal.findings.filter((f) => f.rule.startsWith('生年')))
    text.push(f.where + ' · ' + f.detail);
  const age = s.year - c.lunarInfo.lunarYear + 1;
  const dx = c.daXians[getDaXianIndexForYear(c, s.year)];
  const layers = [{ name: '本命', palace: p.name, tone: natal.tone, findings: natal.findings }];
  function addPeriod(q: Palace, name: string, annual: boolean) {
    const a = assess(c, q, annual, p);
    const link = relation(q, p, annual);
    const marks = annual
      ? getLiuNianSiHua(s.year, c.birthInfo).transforms
      : getSiHuaByStem(q.stem, c.birthInfo);
    const scope = annual ? '流年' : '大限';
    const overlay: Finding[] = [];
    for (const kind of Object.keys(marks) as SiHua[]) {
      const star = marks[kind];
      const dest = natal.positions.find((x) => x.stars.some((t) => t.name === star));
      if (!dest) continue;
      const original = dest.stars.find((t) => t.name === star)?.siHua;
      const repeat =
        original === kind
          ? '与生年同化，重复出现。'
          : original
            ? '生年化' + original + '，两层分开看。'
            : '';
      overlay.push({
        rule: scope + '化' + kind,
        where: label(dest),
        detail:
          star +
          scope +
          '化' +
          kind +
          '入' +
          label(dest) +
          '，' +
          influence(p, dest, kind, true) +
          '。' +
          repeat,
      });
    }
    const direct = overlay.filter((f) => f.where === label(p));
    const adverse = direct.some((f) => f.rule.endsWith('忌'));
    const helpful = direct.some((f) => !f.rule.endsWith('忌'));
    const mixed = (adverse && (helpful || a.help.length > 0)) || (helpful && a.risk.length > 0);
    const tone = mixed ? '助力与阻力并见' : adverse ? '先看化忌' : helpful ? '有助力' : a.tone;
    const conclusion = mixed
      ? scope + '与本命合看，仍可' + chance + '，但要防止' + friction + '。两种信号分别对应机会和约束。'
      : direct.length
        ? scope +
          '四化直接落入' +
          label(p) +
          '，' +
          (adverse ? '需留意' + friction : '可着重' + chance) +
          '。'
        : link
          ? (a.risk.length ? '特别留意' + friction : '可把重点放在' + chance) + '。'
          : '就' + title + '而言，仍以本命为主，' + scope + '只作背景参考。';
    const context = link
      ? name + link + label(p) + '。'
      : '运限所在宫与' + label(p) + '没有直接会照，另看四化落点。';
    text.push(
      '**【' + name + ' · ' + tone + '】**',
      '落本命' +
        label(q) +
        '，' +
        (annual ? '看本宫和对宫' : '看本宫、对宫及两处三合宫') +
        '。' +
        context,
      '判断依据：' + a.reason + '。',
      conclusion,
    );
    if (overlay.length) text.push(...overlay.map((f) => f.detail));
    else text.push(scope + '四化没有落在' + label(p) + '的三方四正。');
    layers.push({ name, palace: q.name, tone, findings: [...a.findings, ...overlay] });
  }
  if (s.view !== 'mingpan') {
    if (dx) {
      addPeriod(at(c, dx.palaceBranch), dx.startAge + '–' + dx.endAge + ' 岁大限', false);
      if (s.view === 'daxian') {
        const years = [];
        for (let n = dx.startAge; n <= dx.endAge; n++) {
          const focus = smallLimit(c, n);
          const link = relation(focus, p, true);
          if (link)
            years.push(c.lunarInfo.lunarYear + n - 1 + ' 年（虚岁 ' + n + '）小限' + link + label(p));
        }
        if (years.length) text.push('十年内的相关年份：' + years.join('；') + '。');
      }
    } else text.push('虚岁 ' + age + ' 尚无对应大限，不借用其他十年。');
  }
  if (s.view === 'liunian') {
    addPeriod(smallLimit(c, age), s.year + ' 年小限', true);
    const tai = at(c, getYearBranchIndex(s.year));
    text.push('太岁另落本命' + label(tai) + '。小限按生年支起宫，男顺女逆。');
    const next = smallLimit(c, age + 1);
    const nextLink = relation(next, p, true);
    if (age < 120)
      text.push(
        '下一年小限移至' +
          label(next) +
          '，' +
          (nextLink ? '小限' + nextLink + label(p) + '。' : '不在' + label(p) + '这条轴线上。') +
          (dx && age === dx.endAge && c.daXians.some((d) => d.startAge === age + 1)
            ? '同时换大限。'
            : ''),
      );
  }
  if (s.view === 'liunian' && layers.length === 3) {
    const influences = layers
      .slice(1)
      .map((l) => l.findings.filter((f) => f.where === label(p) && /^(大限|流年)化/.test(f.rule)));
    const [long, short] = influences;
    if (long.length || short.length) {
      const adverse = (f: Finding) => f.rule.endsWith('忌');
      const detail =
        long.length && short.length
          ? long.some(adverse) !== short.some(adverse)
            ? short.some(adverse)
              ? '大限提供了条件，今年却有化忌直接入宫。把长期方向和今年能承受的成本拆开评估。'
              : '大限有化忌，今年出现了可用条件。可以先验证一个小目标，再判断长期限制是否真的解除。'
            : long.some(adverse)
              ? '大限与流年都见化忌。两层提示指向同一主题，先核实限制是否持续，不作两次扣减。'
              : '大限与流年均有四化引动，适合把长期目标拆成今年可检验的进展。'
          : short.length
            ? '变化集中在今年，暂不将它外推到整个大限。'
            : '信号主要在大限层，今年没有同宫的流年四化加重或改变方向。';
      text.push('**【十年与当年合看】**', detail);
    }
  }
  text.push('**【实际建议】**', action);
  return { text: text.filter(Boolean).join('\n\n').replaceAll('。。', '。'), layers, research };
}
