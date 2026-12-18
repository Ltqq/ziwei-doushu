import assert from 'node:assert/strict';
import { chartOf, report } from '../../lib/reading/report';
import { rankHours, followUp } from '../../lib/reading/explore';
import { relationship, relations } from '../../lib/reading/match';
import { offsetsAt } from '../../lib/ziwei/timezone';
import { checkCore, flightStudy, mapFlights } from '../../lib/reading/paths';
import { rankedClassics, similarity } from '../../lib/reading/retrieve';
import { dialogueFocus } from '../../lib/reading/plan';
import { formToBirthInfo } from '../../lib/ziwei/share';
import { annualCalendar } from '../../lib/reading/calendar';
import { verifyAnswer } from '../../lib/reading/verify';

async function run() {
  assert.deepEqual(offsetsAt('America/New_York', 2024, 3, 10, 2, 30), []);
  assert.deepEqual(offsetsAt('America/New_York', 2024, 11, 3, 1, 30), [-240, -300]);
  assert.deepEqual(offsetsAt('Asia/Shanghai', 1990, 7, 1, 10, 30), [540]);
  const form = {
    year: '2000',
    month: '2',
    day: '29',
    clockHour: '23',
    clockMinute: '15',
    gender: 'male' as const,
    unknownTime: false,
    province: '',
    city: '',
    name: '',
    longitude: 120,
  };
  assert.equal(formToBirthInfo(form).day, 1);
  assert.equal(formToBirthInfo({ ...form, lateZishi: 'current-day' }).day, 29);
  const b = { year: 2025, month: 8, day: 9, hour: 5, gender: 'female' as const };
  const split = chartOf(b),
    previous = chartOf({ ...b, leapMonthPolicy: 'prev-month' });
  assert.notEqual(split.mingGongBranch, previous.mingGongBranch);
  const notPublic = await report(previous, { year: 2026, topic: 'career', view: 'mingpan' });
  assert.equal(notPublic.examples, null);
  const periods = annualCalendar(previous, 'career', 2026).periods;
  const short = await report(previous, {
    year: 2026,
    topic: 'career',
    view: 'liunian',
    date: periods[2].date,
    hour: 0,
  });
  assert.ok(short.periods[0].includes(periods[2].palace));
  const charts = Array.from({ length: 12 }, (_, hour) =>
    chartOf({ year: 1984, month: 2, day: 2, hour, gender: 'male' }),
  );
  for (const c of [...charts, split, previous]) {
    assert.deepEqual(checkCore(c), []);
    const f = mapFlights(c, 2027);
    assert.equal(f.natal.length, 48);
    assert.equal(flightStudy(c, 'career', 2027).outgoing.length, 4);
    for (const e of [...f.periods, ...f.natal])
      assert.ok(c.palaces.find((p) => p.name === e.dest)?.stars.some((x) => x.name === e.star));
  }
  const [a, z] = charts;
  for (const mode of Object.keys(relations) as (keyof typeof relations)[]) {
    const f = relationship(a, z, mode, [1, 2, 4, 5], 2026),
      g = relationship(z, a, mode, [1, 2, 4, 5], 2026);
    assert.equal(f.score, g.score);
    assert.deepEqual(
      f.years.map((x) => x.left),
      g.years.map((x) => x.right),
    );
  }
  const event = { year: 2023, topic: 'career' as const, note: '', weight: 2 };
  const other = { ...event, year: 2024, endYear: 2025, holdout: true };
  const ranking = rankHours(charts, [event, other]);
  assert.deepEqual(
    ranking.map((x) => x.score),
    rankHours(charts, [event]).map((x) => x.score),
  );
  assert.equal(rankHours(charts, [other, { ...event, year: 2025 }])[0].matches.length, 0);
  assert.ok(followUp(charts, [event], 2025));
  assert.equal(dialogueFocus(['问事业', '明年呢'], 'love'), 'career');
  assert.ok((await rankedClassics('事业', 8)).length > 0);
  const scores = await similarity('事业方向', ['事业方向', '家庭开支']);
  assert.ok(scores[0] > scores[1]);
  assert.ok(verifyAnswer('本命太阳化禄', [a], new Set()).length);
  console.log('时区、闰月、独立盘面、飞化、合盘、校时、关联检索及核对通过');
}
void run();
