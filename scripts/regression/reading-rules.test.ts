import assert from 'node:assert/strict';
import { match, yearRelation } from '../../lib/reading/match';
import { chartOf, report } from '../../lib/reading/report';
import { derive } from '../../lib/reading/rules';
import { TOPIC_LABEL, type TopicKey } from '../../lib/ziwei/db-analysis';
import cases from './heming-go.json';

function chart([year, month, day, hour]: number[], gender: 'male' | 'female') {
  return chartOf({ year, month, day, hour, gender });
}

async function run() {
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 12; j++) assert.equal(yearRelation(i, j).points, yearRelation(j, i).points);
  for (const [left, right, expected, years] of cases as [number[], number[], number, number[]][]) {
    const a = chart(left, 'male'),
      b = chart(right, 'female');
    const r = match(a, b, 2026);
    assert.equal(r.score, expected, JSON.stringify([left, right]));
    assert.equal(
      r.entries.reduce((sum, e) => sum + e.points, 60),
      r.raw,
    );
    assert.deepEqual(
      r.years.map((x) => x.year),
      years,
    );
    assert.equal(match(b, a, 2026).score, expected);
    for (const c of [a, b]) {
      for (const topic of Object.keys(TOPIC_LABEL) as TopicKey[]) {
        const reading = derive(c, { view: 'liunian', topic, year: 2026 });
        assert.doesNotMatch(JSON.stringify(reading), /undefined|NaN/);
        assert.equal(reading.layers.length, 3);
        assert.match(reading.text, /三方四正/);
      }
    }
  }
  const c = chart([2000, 8, 16, 2], 'female');
  const input = { view: 'liunian' as const, year: 2026, topic: 'overview' as const, hour: 0 };
  const day = await report(c, { ...input, date: '2026-11-26' });
  assert.match(day.title, /小限 福德 .*太岁 命宫/);
  assert.deepEqual(
    day.local.layers.map((x) => x.palace),
    ['命宫', '夫妻', '福德'],
  );
  assert.match(day.periods[0], /流月 · 仆役/);
  assert.match(day.periods[1], /流日 · 夫妻/);
  const next = await report(c, { ...input, date: '2026-11-27' });
  assert.match(next.periods[1], /流日 · 兄弟/);
  assert.match(next.periods[2], /流时 · 兄弟/);
  console.log('合盘 Go 对照、互换、13 主题与运限样例通过');
}
void run();
