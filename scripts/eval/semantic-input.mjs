// Input: the matching pair of sample.py and charts.mjs outputs, in the same order.
import { createRequire } from 'node:module';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
const [samples, cache, source = '.', size = '128'] = process.argv.slice(2);
const { derive } = createRequire(import.meta.url)(resolve(source, 'lib/reading/rules/index.ts'));
const lines = (path) => createInterface({ input: createReadStream(path) });
const charts = lines(cache)[Symbol.asyncIterator]();
const selected = [];
for await (const line of lines(samples)) {
  const d = JSON.parse(line),
    c = JSON.parse((await charts.next()).value);
  if (d.k !== c.k) throw Error('样本顺序不一致');
  if (!c.chart) continue;
  const hash = createHash('sha256').update(d.k).digest('hex');
  selected.push({ hash, chart: c.chart, k: d.k, natal: d.natal });
  selected.sort((x, y) => x.hash.localeCompare(y.hash));
  if (selected.length > Number(size)) selected.pop();
}
for (const { k, chart, natal } of selected) {
  for (const [topic, ref] of Object.entries(natal)) {
    const local = derive(chart, { topic, view: 'mingpan', year: 2026 }).text;
    const clean = (t) =>
      t
        .replace(/\*\*【[^】]+】\*\*/g, '')
        .replace(/[\s*]/g, '')
        .slice(0, 160);
    console.log(JSON.stringify({ k, topic, ref: clean(ref), local: clean(local) }));
  }
}
