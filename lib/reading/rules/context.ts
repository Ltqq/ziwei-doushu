import type { Palace, Star, ZiweiChart } from '../../ziwei/types';
const traits: Record<string, [string, string]> = {
  紫微: ['掌握决定权、组织分工', '责任过度集中'],
  天机: ['反复思考、随变化调整计划', '频繁改变方向'],
  太阳: ['主动出面、为别人承担责任', '付出太多却缺少回应'],
  武曲: ['独立执行、把资源和数字算清楚', '只看结果而忽略沟通'],
  天同: ['寻求稳定舒适的节奏', '为了和气搁置分歧'],
  廉贞: ['划清界限、重视规则与评价', '对立场上的分歧过于敏感'],
  天府: ['守住积累、稳定分配资源', '过度求稳而错过转换机会'],
  太阴: ['细致规划、慢慢积累安全感', '把压力留给自己'],
  贪狼: ['扩大交际、多方尝试新机会', '被太多选择分散注意力'],
  巨门: ['追问细节、以沟通澄清争议', '讨论变成口舌之争'],
  天相: ['协调双方、把分工落到实处', '过分顾及他人的期待'],
  天梁: ['提供支持、替人处理难题', '把帮助变成干涉'],
  七杀: ['独立决策、在压力下推进', '行动快过准备'],
  破军: ['打破原有安排、推动变动', '低估调整的代价'],
};
export function orientation(p: Palace, primary: Star[]) {
  const [a, b] = primary;
  const left = traits[a.name],
    right = b && traits[b.name];
  return (
    p.name +
    (p.isEmpty ? '借对宫' : '坐') +
    primary.map((x) => x.name).join('、') +
    '，' +
    (right
      ? '可同时看到两种倾向，一是' + left[0] + '，二是' + right[0] + '。'
      : '可以留意自己是否习惯' + left[0] + '。') +
    '如果发挥过头，容易' +
    (b && (b.siHua === '忌' || b.brightnessRaw === '陷') ? right[1] : left[1]) +
    '。'
  );
}
export function lifeAxis(c: ZiweiChart) {
  const p = c.palaces.find((x) => x.branch === c.mingGongBranch)!;
  const q = c.palaces.find((x) => x.branch === c.shenGongBranch)!;
  const names = (x: Palace) =>
    x.isEmpty
      ? '借' + x.borrowedStars?.join('、')
      : x.stars
          .filter((t) => t.type === 'major')
          .map((t) => t.name)
          .join('、');
  const body =
    q === p
      ? '命身同宫，行动侧重点与命宫合看，不重复计权。'
      : '身宫在' + q.name + '（' + names(q) + '），可把这一领域的实际投入与命宫倾向对照。';
  return (
    '命宫' +
    names(p) +
    '。' +
    body +
    (c.mingZhu && c.shenZhu ? '命主' + c.mingZhu + '、身主' + c.shenZhu + '仅作旁证。' : '')
  );
}
