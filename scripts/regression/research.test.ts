import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { derive } from '../../lib/reading/rules';
import { annualCalendar } from '../../lib/reading/calendar';
import { rankHours } from '../../lib/reading/explore';
import { questionPlan } from '../../lib/reading/plan';
import { handle } from '../../lib/reading/api';
import { chartOf, report } from '../../lib/reading/report';
import { events } from '../../lib/reading/events';

async function run() {
  const birthInfo = { year: 1984, month: 2, day: 2, hour: 0, gender: 'male' as const };
  const chart = chartOf(birthInfo);
  const hits = derive(chart, { topic: 'overview', view: 'mingpan', year: 2026 }).research;
  assert.ok(hits.some((x) => x.feature === '借天机、太阴' && x.holdout[1] >= 50));
  const leap = annualCalendar(chart, 'wealth', 2025).periods;
  assert.equal(leap.length, 14);
  assert.deepEqual(
    leap.filter((x) => x.name.startsWith('闰')).map((x) => [x.date, x.end]),
    [
      ['2025-07-25', '2025-08-08'],
      ['2025-08-09', '2025-08-22'],
    ],
  );
  for (const [i, p] of leap.entries()) {
    if (i) assert.equal(Date.parse(p.date) - Date.parse(leap[i - 1].end), 86400000);
  }
  assert.equal(annualCalendar(chart, 'career', 2026).periods.length, 12);
  const plan = questionPlan(chart, '2025 年至 2027 年工作如何？按飞星逐月分析', 'love', 2026);
  assert.equal(plan.topic, '事业职业');
  assert.deepEqual(
    plan.records.map((r) => r.name),
    ['年份对照', '月历', '流派对读'],
  );
  assert.equal(plan.records[0].data.length, 3);
  assert.equal(questionPlan(chart, '过去20年', 'career', 2026).records[0].data.length, 20);
  const event = { year: 2026, topic: 'career' as const, note: '测试' };
  const [r] = rankHours([chart], [event, { ...event, weight: 3 }]);
  assert.equal(r.score, 3);
  assert.equal(r.hits, 1);
  if (process.env.TEST_INDEX) {
    const reading = await report(chart, { topic: 'career', view: 'mingpan', year: 2026 });
    assert.ok(reading.examples?.quote.includes('职责'));
    assert.equal(reading.examples?.similar.length, 2);
    assert.equal(new Set(reading.examples?.similar.map((x) => x.quote)).size, 2);
  }
  const requests: string[] = [];
  const gateway = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    requests.push(input.model);
    if (input.model === 'review') {
      res.end(JSON.stringify({ choices: [{ message: { content: '已核对年份' } }] }));
      return;
    }
    const delta =
      input.messages.at(-1).role === 'tool'
        ? { content: '已查月历' }
        : {
            tool_calls: [
              {
                index: 0,
                id: 'year',
                type: 'function',
                function: {
                  name: 'annual_calendar',
                  arguments: JSON.stringify({ year: 2025, topic: 'career' }),
                },
              },
            ],
          };
    res.end('data: ' + JSON.stringify({ choices: [{ delta }] }) + '\n\ndata: [DONE]\n\n');
  });
  gateway.listen(0, '127.0.0.1');
  try {
    await once(gateway, 'listening');
    const a = gateway.address();
    assert.ok(a && typeof a !== 'string');
    Object.assign(process.env, {
      ZIWEI_LLM_BASE_URL: 'http://127.0.0.1:' + a.port,
      ZIWEI_LLM_MODEL: 'primary',
      ZIWEI_REVIEW_MODEL: 'review',
      ZIWEI_TOOLS: '1',
    });
    for (const review of [false, true]) {
      const response = await handle(
        new Request('http://localhost/api/interpret', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            birthInfo,
            review,
            selection: { topic: 'career', view: 'mingpan', year: 2025 },
            messages: [{ role: 'user', content: '看2025年逐月事业' }],
          }),
        }),
        'interpret',
      );
      let text = '';
      for await (const part of events(response.body!)) text += part.delta.text;
      assert.match(text, /已查月历/);
      assert.equal(text.includes('已核对年份'), review);
    }
    assert.deepEqual(requests, ['primary', 'primary', 'primary', 'primary', 'review']);
  } finally {
    gateway.close();
  }
  console.log('闰月、年度计划、加权事件、公开摘要和可选复核通过');
}
void run();
