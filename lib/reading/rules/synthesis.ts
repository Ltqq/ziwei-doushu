import type { Star, Palace } from '../../ziwei/types';
import type { TopicKey } from '../../ziwei/db-analysis';

import actions from './actions.json';
const choices: Record<TopicKey, Record<string, string>> = actions;
const scenes: Record<TopicKey, string> = {
  overview: '面对需要自己做主的事情',
  personality: '计划临时被打乱时',
  love: '两个人对未来安排有分歧时',
  career: '接手一个职责还不清楚的项目时',
  wealth: '安排收入和开销时',
  health: '工作挤占休息时间时',
  family: '和亲近的人一起办事时',
  children: '晚辈遇到难题时',
  move: '考虑去异地发展时',
  friends: '第一次与新伙伴合作时',
  home: '商量搬家或共同居住时',
  spirit: '想从忙碌中恢复精力时',
  parents: '长辈的意见与你不同时',
};
export function synthesize(
  topic: TopicKey,
  p: Palace,
  friction: string,
  a: {
    primary: Star[];
    positions: Palace[];
    risk: string[];
    help: string[];
    bright: string[];
    dim: string[];
  },
) {
  const [lead, other] = a.primary;
  const focus = a.primary.find((s) => s.siHua === '忌');
  const advice = choices[topic];
  const support = a.positions
    .flatMap((x) => x.stars)
    .filter((x) => x.siHua !== '忌')
    .map((x) => x.name);
  const aids = [
    ['左辅', '右弼', '分工与协作'],
    ['文昌', '文曲', '书面记录和沟通'],
    ['天魁', '天钺', '前辈的提携'],
  ].flatMap(([l, r, use]) =>
    support.includes(l) && support.includes(r) ? [l + '、' + r + '同见，可借助' + use] : [],
  );
  const source = (p.isEmpty ? '借对宫' : '') + a.primary.map((x) => x.name).join('、');
  const opening =
    scenes[topic] +
    '，' +
    source +
    '提示你可以先' +
    advice[lead.name] +
    (other ? '，再' + advice[other.name] : '') +
    '。';
  const warning = focus
    ? (a.bright.some((x) => x.startsWith(focus.name))
        ? focus.name + '虽有发挥空间，生年化忌也落在同一颗星上。'
        : '生年化忌落在' + focus.name + '。') +
      '这时更要留意' +
      friction +
      '。'
    : a.dim.length
      ? '环境不配合时，可以把这一步拆小。'
      : '';
  const balance = aids.length
    ? aids.join('。') + '。'
    : a.help.length && a.risk.length
      ? a.help[0] + '提供支持，但仍要单独处理' + a.risk[0] + '带来的牵制。'
      : a.help.length
        ? '可借力之处在' + a.help.slice(0, 2).join('、') + '。'
        : a.risk.length
          ? '先关注' + a.risk.slice(0, 2).join('、') + '带来的阻力。'
          : '';

  return opening + warning + balance;
}
