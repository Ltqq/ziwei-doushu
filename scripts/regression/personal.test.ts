import { classicAudit, patternReview } from '../../lib/reading/pattern-review';
import { detectPatterns } from '../../lib/ziwei/patterns';
import assert from 'node:assert/strict';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateChart } from '../../lib/ziwei/algorithm';
import { formToBirthInfo } from '../../lib/ziwei/share';
import { clockCandidates, invariantPalaces } from '../../lib/reading/candidates';
import { rankHours, stability } from '../../lib/reading/explore';
import { sensitivity, match, relationship } from '../../lib/reading/match';
import { report, recordKey, searchReadings, InvalidInput } from '../../lib/reading/report';
import { handle } from '../../lib/reading/api';
async function run() {
  const form = {
    year: '1984',
    month: '2',
    day: '2',
    clockHour: '0',
    clockMinute: '0',
    name: '',
    province: '',
    city: '',
    longitude: 120,
    gender: 'male' as const,
    unknownTime: true,
  };
  const c = generateChart(formToBirthInfo(form));
  // 香港天文台公农历对照表，覆盖跨引擎诊断中相差一天的两组日期。
  for (const [year, month, day, lm, ld] of [
    [1914, 12, 4, 10, 18],
    [1916, 2, 29, 1, 27],
  ]) {
    const historical = generateChart({ year, month, day, hour: 6, gender: 'male' });
    const lunar = historical.lunarInfo;
    assert.deepEqual([lunar.lunarYear, lunar.lunarMonth, lunar.lunarDay], [year, lm, ld]);
    assert.equal(recordKey(historical).slice(3, 8), String(lm).padStart(2, '0') + '-' + ld);
  }
  const slots = clockCandidates(c);
  assert.equal(slots.length, 13);
  assert.equal(slots[12].chart.birthInfo.day, 3);
  assert.equal(slots[12].chart.birthInfo.hour, 0);
  assert.equal(
    clockCandidates(generateChart(formToBirthInfo({ ...form, lateZishi: 'current-day' }))).length,
    12,
  );
  const ny = {
    ...form,
    year: '2024',
    month: '3',
    day: '10',
    longitude: -74,
    province: 'NY',
    zone: 'America/New_York',
    utcOffsetMinutes: -300,
  };
  assert.deepEqual(clockCandidates(generateChart(formToBirthInfo(ny)), 120, 179), []);
  assert.throws(() => formToBirthInfo({ ...ny, unknownTime: false, clockHour: '5' }), /时区偏移/);
  const nov = generateChart(formToBirthInfo({ ...ny, month: '11', day: '3' }));
  const fold = clockCandidates(nov, 90, 90);
  assert.equal(fold.length, 2);
  assert.ok(fold.some((x) => x.label.includes('UTC-4')) && fold.some((x) => x.label.includes('UTC-5')));
  const charts = slots.map((x) => x.chart);
  assert.equal(invariantPalaces(charts).length, 12);
  const audit = classicAudit(c);
  assert.equal(audit.natal.flatMap((g) => g.items).length, 41);
  assert.equal(audit.periods.length, 8);
  for (const chart of charts) {
    const ming = chart.palaces.find((p) => p.name === '命宫')!;
    const z = detectPatterns(chart).find((p) => p.name === '紫微入命');
    if (z) assert.equal(ming.stars.filter((s) => s.type === 'major').length, 1);
    const check = patternReview(chart, 2026);
    for (const w of check.windows) assert.ok(w.startAge! <= 43 && w.endAge! >= 43);
  }
  const e = { year: 2026, topic: 'career' as const, note: '' };
  const positive = rankHours(charts, [e]);
  const quiet = rankHours(charts, [{ ...e, quiet: true }]);
  for (const r of positive) assert.equal(r.score + quiet.find((x) => x.index === r.index)!.score, 1);
  assert.equal(stability(rankHours(charts, []))!.tied, 13);
  const holdout = [
    { ...e, holdout: true },
    { ...e, year: 2025, endYear: 2026, holdout: true },
    { ...e, year: 2025 },
  ];
  assert.equal(rankHours(charts, holdout)[0].matches.length, 0);
  const years = clockCandidates(generateChart(formToBirthInfo({ ...form, day: '1' })), 1379, 1380);
  assert.equal(years.length, 2);
  assert.equal(
    rankHours(
      years.map((x) => x.chart),
      [{ ...e, year: 1983 }],
    )[0].skipped,
    1,
  );
  const weights = [1, 3, 4, 2];
  const scope = sensitivity(charts, charts, '朋友', weights)!;
  assert.equal(scope.count, 169);
  const pairs = charts.flatMap((a) =>
    charts.map((b) => ({
      base: match(a, b, 2026).score,
      topic: relationship(a, b, '朋友', weights, 2026).score,
    })),
  );
  for (const k of ['base', 'topic'] as const)
    assert.deepEqual(scope[k], [
      Math.min(...pairs.map((x) => x[k])),
      Math.max(...pairs.map((x) => x[k])),
    ]);
  const old = process.env.ZIWEI_DATA_DIR;
  const dir = await mkdtemp(join(tmpdir(), 'personal-reading-'));
  try {
    process.env.ZIWEI_DATA_DIR = dir;
    const opts = { topic: 'career' as const, view: 'liunian' as const, query: '三方四正' };
    const s = await searchReadings(c, opts);
    assert.equal(s.total, 120);
    assert.equal(s.hits.length, 20);
    assert.equal((await searchReadings(c, { ...opts, offset: 20 })).hits[0].selection.year, 2004);
    await assert.rejects(() => searchReadings(c, { query: '' }), InvalidInput);
    await writeFile(join(dir, recordKey(c) + '.json.gz'), 'damaged');
    const result = await report(c, { ...opts, year: 2026 });
    assert.ok(result.warning && result.text && !result.imported);
    if (process.env.TEST_FINAL_EDITION && old) {
      const name = recordKey(c) + '.json.gz';
      const record = JSON.parse(gunzipSync(await readFile(join(old, name))).toString());
      for (const row of [record.flow12[0], record.daxian[1], record.liunian[119]]) {
        const branch = row.b;
        row.b = (branch + 1) % 12;
        await writeFile(join(dir, name), gzipSync(JSON.stringify(record)));
        const fallback = await report(c, { ...opts, year: 2026 });
        assert.ok(fallback.warning && !fallback.imported);
        row.b = branch;
      }
    }
    const res = await handle(
      new Request('http://localhost/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birthInfo: c.birthInfo,
          query: '三方四正',
          view: 'daxian',
          topic: 'career',
        }),
      }),
      'search',
    );
    assert.equal(res.status, 200);
    assert.equal((await res.json()).total, 12);
  } finally {
    await rm(dir, { recursive: true });
    if (old) process.env.ZIWEI_DATA_DIR = old;
    else delete process.env.ZIWEI_DATA_DIR;
  }
  if (process.env.TEST_FINAL_EDITION) {
    const r = await searchReadings(c, { query: '日光', view: 'mingpan', topic: 'career' });
    assert.equal(r.hits[0].imported, true);
    assert.equal(
      (await searchReadings(c, { query: '2026 年', view: 'liunian', topic: 'career' })).hits[0].selection
        .year,
      2026,
    );
  }
  console.log('钟表候选、夏令时、留出复核、169 组合及本盘搜索通过');
}
void run();
