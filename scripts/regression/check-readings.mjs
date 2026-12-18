import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chartOf, recordKey } = require('../../lib/reading/report.ts');
const { smallLimit } = require('../../lib/reading/rules/index.ts');
const { getYearBranchIndex } = require('../../lib/ziwei/sihua.ts');
const dir = process.env.ZIWEI_DATA_DIR || './data';
const files = readdirSync(dir).filter((name) =>
  /^\d\d-\d\d-\d\d-\d+-(male|female)\.json\.gz$/.test(name),
);
assert.ok(files.length, '请先导入至少一张公开命盘');
let decades = 0,
  years = 0,
  palaces = 0;
for (const file of files) {
  const d = JSON.parse(gunzipSync(readFileSync(join(dir, file))));
  const [year, month, day] = d.refSolar.split('-').map(Number);
  const c = chartOf({ year, month, day, hour: d.h, gender: d.g });
  assert.deepEqual(
    [recordKey(c), c.wuxingJuName, c.mingGongBranch, c.shenGongBranch],
    [d.k, d.wxj, d.mingBranch, d.shenBranch],
    file,
  );
  for (const f of d.flow12) {
    const p = c.palaces.find((p) => p.branch === f.b);
    const stars = p.stars
      .filter((s) => s.type === 'major')
      .map(
        (s) =>
          s.name +
          (s.brightnessRaw ? '(' + s.brightnessRaw + ')' : '') +
          (s.siHua ? '化' + s.siHua : ''),
      );
    assert.deepEqual(stars.sort(), f.major.sort(), file + ' 宫位 ' + f.b);
    palaces++;
  }
  for (const [i, x] of d.daxian.entries()) {
    const dx = c.daXians[i];
    assert.deepEqual([dx.startAge, dx.endAge, dx.palaceBranch], [...x.age, x.b], file);
    decades++;
  }
  for (const x of d.liunian) {
    assert.deepEqual(
      [smallLimit(c, x.age).branch, getYearBranchIndex(c.lunarInfo.lunarYear + x.age - 1)],
      [x.b, x.taisuiBranch],
      file,
    );
    years++;
  }
}
console.log({ charts: files.length, palaces, decades, years });
