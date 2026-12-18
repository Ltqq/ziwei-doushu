import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { createReadStream, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const require = createRequire(import.meta.url);
const { derive } = require('../../lib/reading/rules/index.ts');
const { TOPIC_PALACE_NAME } = require('../../lib/ziwei/db-analysis.ts');
const { recordKey } = require('../../lib/reading/report.ts');
const [sample, cache, output] = process.argv.slice(2);
const concepts = [
  /争执|口舌|争论|是非|争吵|冲突/,
  /晚婚|迟婚|晚成婚/,
  /分离|聚少离多|分居|异地/,
  /领导|管理|掌权|主导|主事|带队/,
  /独立|自主|自己做主|单干/,
  /贵人|提拔|提携|扶持|相助/,
  /守财|积蓄|储蓄|积财|存钱/,
  /漏财|破财|散财|花钱|开销/,
  /搬迁|搬家|迁居/,
  /外地|出外|远方|异乡/,
  /变动|多变|变化|反复/,
  /压力|操劳|劳心|劳碌|辛劳/,
  /孤独|独处|孤单|孤僻/,
  /沟通|表达|口才|善辩/,
  /犹豫|迟疑|举棋不定/,
];
const stats = {
  charts: 0,
  missing: 0,
  mismatch: 0,
  palaces: 0,
  wrongPalaces: 0,
  topics: 0,
  invalid: 0,
  repeated: 0,
  unsupported: 0,
  conflict: 0,
  referenceTags: 0,
  shared: 0,
  localTags: 0,
};
const seen = new Set(),
  review = [],
  key = [],
  errors = [];
const rows = (path) => createInterface({ input: createReadStream(path) });
const references = rows(sample)[Symbol.asyncIterator]();
const digest = (s) => createHash('sha256').update(s).digest('hex');
for await (const line of rows(cache)) {
  const { k, chart: c } = JSON.parse(line),
    d = JSON.parse((await references.next()).value);
  if (k !== d.k) throw Error('样本顺序不一致');
  stats.charts++;
  if (!c) {
    stats.missing++;
    continue;
  }
  if (
    recordKey(c) !== k ||
    c.wuxingJuName !== d.wxj ||
    c.mingGongBranch !== d.mingBranch ||
    c.shenGongBranch !== d.shenBranch
  ) {
    stats.mismatch++;
    errors.push(k);
    continue;
  }
  for (const [b, name, major] of d.flow12) {
    const p = c.palaces.find((x) => x.branch === b);
    const stars = p.stars
      .filter((x) => x.type === 'major')
      .map(
        (s) =>
          s.name +
          (s.brightnessRaw ? '(' + s.brightnessRaw + ')' : '') +
          (s.siHua ? '化' + s.siHua : ''),
      );
    stats.palaces++;
    if (p.name !== name || String(stars.sort()) !== String(major.sort())) {
      stats.wrongPalaces++;
      errors.push([k, b, stars, major]);
    }
  }
  for (const [topic, palace] of Object.entries(TOPIC_PALACE_NAME)) {
    const { text, layers } = derive(c, { view: 'mingpan', topic, year: 2026 });
    const p = c.palaces.find((x) => x.name === palace);
    const target = p.isEmpty ? c.palaces.find((x) => x.branch === (p.branch + 6) % 12) : p;
    const primary = target.stars
      .filter((x) => x.type === 'major')
      .map((x) => x.name)
      .sort();
    const mentioned = [
      ...text.matchAll(
        /(?:借|^)(紫微|天机|太阳|武曲|天同|天府|太阴|贪狼|巨门|天相|天梁|七杀|破军|廉贞)(?:在|看)\S{2}：/gm,
      ),
    ]
      .map((m) => m[1])
      .sort();
    if (String(primary) !== String(mentioned)) stats.unsupported++;
    if (!text || /undefined|NaN/.test(text) || (!layers[0].findings.length && text.includes('先看化忌')))
      stats.invalid++;
    if (/· (平稳|有助力)】/.test(text) && text.includes('阻力见于')) stats.conflict++;
    stats.topics++;
    const intro = text.split('**【主星与宫位')[0].replace(/（[子丑寅卯辰巳午未申酉戌亥]）/g, '');
    const hash = digest(intro);
    if (seen.has(hash)) stats.repeated++;
    seen.add(hash);
    const ref = d.natal[topic],
      local = text.slice(0, 650);
    for (const tag of concepts) {
      const a = tag.test(ref),
        b = tag.test(local);
      stats.referenceTags += Number(a);
      stats.localTags += Number(b);
      stats.shared += Number(a && b);
    }
    const seed = digest(k + topic);
    if (seed.startsWith('00') && review.length < 100) {
      const flip = parseInt(seed[2], 16) % 2;
      review.push({
        id: review.length,
        topic,
        A: flip ? local : ref,
        B: flip ? ref : local,
        winner: '',
        reason: '',
      });
      key.push({ id: key.length, k, local: flip ? 'A' : 'B' });
    }
  }
}
if (!(await references.next()).done) throw Error('命盘缓存不完整');
for (const [name, data] of Object.entries({ review, key, errors, stats }))
  writeFileSync(output + '.' + name + '.json', JSON.stringify(data, null, 2));
console.log(stats);
