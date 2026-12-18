import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const { lunarCore } = createRequire(import.meta.url)('../../lib/ziwei/core.ts');
const root = process.argv[2] || 'data';
const file = readFileSync(root + '/MANIFEST.json');
if (
  createHash('sha256').update(file).digest('hex') !==
  'ee6b26647853886431531c3ef3b80e824b1e7cebf3ce298fa34fcd12b6d3e7dd'
)
  throw Error('manifest');
let charts = 0,
  errors = 0,
  palaces = 0;
for (const { jz, sha256 } of JSON.parse(file).shards) {
  const dir = root + '/idx/' + jz + '/';
  if (readFileSync(dir + 'ready', 'utf8') !== sha256) throw Error(dir);
  const keys = JSON.parse(readFileSync(dir + 'keys.json')),
    blob = readFileSync(dir + 'brief.bin');
  for (let m = 1; m <= 12; m++)
    for (let d = 1; d <= 30; d++)
      for (let h = 0; h < 12; h++)
        for (const g of ['male', 'female']) {
          const k = [jz, m, d].map((n) => String(n).padStart(2, '0')).join('-') + '-' + h + '-' + g;
          const [start, size, sig] = keys[k],
            ref = JSON.parse(gunzipSync(blob.subarray(start, start + size)));
          const c = lunarCore(jz % 10, m, d, h);
          if (
            k !== ref.k ||
            c.ming !== ref.ming ||
            c.shen !== ref.shen ||
            c.wxj !== ref.wxj ||
            String(c.signature) !== String(sig)
          ) {
            if (++errors <= 5) console.log(k, c, ref.wxj, ref.ming, ref.shen, sig);
          }
          charts++;
          palaces += 12;
        }
}
console.log({ charts, palaces, errors });
if (errors || charts !== 518400) process.exitCode = 1;
