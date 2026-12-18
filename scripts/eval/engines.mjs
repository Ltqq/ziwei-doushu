// node --import tsx scripts/eval/engines.mjs ../zhenyi-ziwei | PYTHONPATH=../ZiweiForge python scripts/eval/engines.py
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
const { generateChart } = require('../../lib/ziwei/algorithm.ts');
const src = resolve(process.argv[2], 'src');
globalThis.Astro = require(src + '/astro.js');
globalThis.Cal = require(src + '/calendar.js');
const engine = require(src + '/ziwei.js');
const cases = [
  [1984, 2, 2],
  [1999, 12, 31],
  [2000, 2, 29],
  [2025, 7, 25],
  [2025, 8, 8],
  [2025, 8, 9],
  [2025, 8, 22],
  [2033, 12, 22],
  [2024, 2, 9],
  [2024, 2, 10],
];
for (let i = 0; i < 470; i++) {
  const date = new Date(Date.UTC(1901, 0, 1 + i * 113));
  cases.push([date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()]);
}
for (const [i, [year, month, day]] of cases.entries()) {
  const hour = (i * 7) % 12,
    gender = i % 2 ? 'female' : 'male';
  const local = generateChart({ year, month, day, hour, gender });
  const z = engine.generate({ year, month, day, timeMode: 'branch', branch: hour, gender });
  const major = (c) =>
    Array.from({ length: 12 }, (_, b) =>
      c.palaces
        .find((p) => p.branch === b)
        .stars.filter((x) => x.type === 'major')
        .map((x) => x.name)
        .sort(),
    );
  console.log(
    JSON.stringify({
      year,
      month,
      day,
      hour,
      gender,
      local: [local.mingGongBranch, local.shenGongBranch, local.wuxingJuName, major(local)],
      zhenyi: [z.ming, z.shen, z.juName, major(z)],
    }),
  );
}
