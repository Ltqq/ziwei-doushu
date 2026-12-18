// Four strata, unique normalized days that exist in every month. No dependence on interpretation results.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Lunar } from 'lunar-javascript';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
const { generateChart } = require('../../lib/ziwei/algorithm.ts');
const { checkCore } = require('../../lib/reading/paths.ts');
const [root = 'data', ...sources] = process.argv.slice(2);
const models = (sources.length ? sources : ['.']).map(
  (src) => require(resolve(src, 'lib/reading/rules/index.ts')).derive,
);
const clean = (t) =>
  t
    .replace(/\*\*【[^】]+】\*\*/g, '')
    .replace(/[\s*]/g, '')
    .slice(0, 160);
for (const id of [7, 28, 49, 59]) {
  const dir = root + '/idx/' + id + '/';
  const index = JSON.parse(readFileSync(dir + 'keys.json'));
  const blob = readFileSync(dir + 'brief.bin');
  const keys = Object.keys(index)
    .filter((k) => Number(k.split('-')[2]) <= 28)
    .map((k) => [createHash('sha256').update(k).digest('hex'), k])
    .sort()
    .slice(0, 32);
  for (const [, k] of keys) {
    const [pos, size] = index[k];
    const { brief } = JSON.parse(gunzipSync(blob.subarray(pos, pos + size)));
    const [, m, d, h, gender] = k.split('-');
    const day = Lunar.fromYmd(1924 + id, +m, +d).getSolar();
    const c = generateChart({
      year: day.getYear(),
      month: day.getMonth(),
      day: day.getDay(),
      hour: +h,
      gender,
    });
    if (checkCore(c).length) throw Error(k);
    for (const [topic, ref] of Object.entries(brief)) {
      const texts = models.map((f) =>
        clean(f(c, { topic, year: 2026, view: 'mingpan', experimental: true }).text),
      );
      console.log(
        JSON.stringify({ k, topic, ref: clean(ref), local: texts.at(-1), baseline: texts[0] }),
      );
    }
  }
}
