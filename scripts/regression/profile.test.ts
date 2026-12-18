import assert from 'node:assert/strict';
import { ALL_BOOKS, getParagraphById } from '../../lib/classics';
import { parallels } from '../../lib/classics/parallels';
import { brightnessTables, corpusCompatible, type Geng } from '../../lib/ziwei/profile';
import { schoolStarBrightness } from '../../lib/ziwei/school-data';
import { chartOf, report } from '../../lib/reading/report';
import { mapFlights, traceRoute } from '../../lib/reading/paths';
import { patternReview } from '../../lib/reading/pattern-review';
import { verifyAnswer } from '../../lib/reading/verify';
import { getLiuNianSiHua, getDaXianSiHua, getLiuShiSiHua } from '../../lib/ziwei/sihua';

async function run() {
  const b = { year: 1990, month: 7, day: 15, hour: 3, gender: 'male' as const };
  const expected = {
    GYWYT: '太阴天同',
    GYWTY: '天同太阴',
    GYWFT: '天府天同',
    GYWFX: '天府天相',
    GYWTX: '天同天相',
  };
  const original = chartOf(b);
  let count = 0;
  for (const geng of Object.keys(expected) as Geng[])
    for (const brightnessSchool of brightnessTables)
      for (let hour = 0; hour < 12; hour++) {
        const c = chartOf({ ...b, geng, brightnessSchool, hour });
        const marked = c.palaces.flatMap((p) => p.stars).filter((s) => s.siHua);
        assert.equal(marked.length, 4);
        const pair = expected[geng];
        assert.equal(
          marked.find((s) => s.siHua === '科')!.name + marked.find((s) => s.siHua === '忌')!.name,
          pair,
        );
        for (const p of c.palaces)
          for (const s of p.stars) {
            const brightness = schoolStarBrightness(s.name, p.branch, brightnessSchool);
            if (brightness) assert.equal(s.brightnessRaw, brightness);
          }
        const f = mapFlights(c, 2030);
        assert.equal(f.natal.length, 48);
        for (const layer of ['生年', '流年'])
          assert.equal(
            f.periods
              .filter((x) => x.source === layer)
              .slice(2)
              .map((x) => x.star)
              .join(''),
            pair,
          );
        const dx = c.daXians.findIndex(
          (d) => c.palaces.find((p) => p.branch === d.palaceBranch)!.stem === 6,
        );
        if (dx >= 0) assert.equal(getDaXianSiHua(c, dx)!.transforms.忌, pair.slice(2));
        const flow = getLiuNianSiHua(2030, c.birthInfo);
        assert.equal(flow.transforms.科, pair.slice(0, 2));
        assert.equal(getLiuShiSiHua(0, 6, c.birthInfo).transforms.忌, pair.slice(2));
        assert.deepEqual(verifyAnswer('2030 年' + pair.slice(2) + '化忌', [c], new Set()), []);
        const route = traceRoute(c, '命宫', Array(13).fill('忌'));
        assert.ok(route.path.length <= 12 && route.cycle !== null);
        const review = patternReview(c, 2030);
        for (const x of review.checks)
          assert.equal(
            review.contacts.some((p) => p.name === x.name),
            !x.missing.length,
            x.name,
          );
        count++;
      }
  assert.deepEqual(chartOf(b), original);
  assert.throws(() => chartOf({ ...b, geng: 'toString' as Geng }));
  assert.throws(() => chartOf({ ...b, brightnessSchool: 'bad' as any }));
  const custom = chartOf({ ...b, geng: 'GYWFX' });
  assert.equal(corpusCompatible(custom.birthInfo), false);
  const reading = await report(custom, { topic: 'career', view: 'liunian', year: 2030 });
  assert.equal(reading.imported, false);
  const ids = ALL_BOOKS.flatMap((b) => b.chapters.flatMap((c) => c.paragraphs.map((p) => p.id)));
  assert.equal(new Set(ids).size, 75);
  for (const id of ids) assert.ok(getParagraphById(id)?.paragraph.translation);
  for (const group of parallels) for (const id of group.ids) assert.ok(getParagraphById(id));
  console.log(count, '盘、四化流派隔离、飞化闭环、格局条件与导读通过');
}
void run();
