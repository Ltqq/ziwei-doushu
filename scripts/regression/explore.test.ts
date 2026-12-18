import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { handle } from '../../lib/reading/api';
import { events } from '../../lib/reading/events';
import { chartOf, report } from '../../lib/reading/report';
import { timeline, perspectives, rankHours } from '../../lib/reading/explore';
import { verifyAnswer } from '../../lib/reading/verify';
import { dimensions } from '../../lib/reading/match';
import { TOPIC_LABEL, type TopicKey } from '../../lib/ziwei/db-analysis';

import actions from '../../lib/reading/rules/actions.json';
import stars from '../../lib/reading/rules/stars.json';

async function run() {
  assert.deepEqual(Object.keys(actions).sort(), Object.keys(TOPIC_LABEL).sort());
  for (const table of Object.values(actions))
    assert.deepEqual(Object.keys(table).sort(), Object.keys(stars).sort());
  assert.doesNotMatch(Object.values(actions.health).join(''), /带队|汇报|交付标准/);
  const birthInfo = { year: 1984, month: 2, day: 2, hour: 0, gender: 'male' as const };
  const a = chartOf(birthInfo);
  const b = chartOf({ ...birthInfo, year: 1991, gender: 'female' });
  const rows = timeline(a, 'career', 2026, 10);
  assert.equal(rows[0].small, '福德');
  assert.equal(rows[0].tai, '官禄');
  assert.ok(rows[0].signals.includes('太岁入官禄'));
  assert.equal(rows.at(-1)?.year, 2035);
  const reading = await report(a, {
    year: 2026,
    date: '2026-11-26',
    view: 'liunian',
    hour: 2,
    topic: 'career',
  });
  assert.match(reading.local.text, /太阳虽有发挥空间/);
  assert.doesNotMatch(reading.local.text, /姻缘多经/);
  assert.ok(reading.periods.every((x) => x.includes('本地叠盘')));
  const event = { year: 2026, topic: 'career' as const, note: '转岗' };
  const candidates = rankHours(
    Array.from({ length: 12 }, (_, hour) => chartOf({ ...birthInfo, hour })),
    [event, event],
  );
  assert.equal(candidates.length, 12);
  assert.equal(candidates[0].hits, 1);
  assert.equal(candidates.at(-1)?.hits, 0);
  assert.deepEqual(
    verifyAnswer('甲方太阳在官禄宫，2026 年文昌化科〔出处:p1〕', [a, b], new Set(['p1'])),
    [],
  );
  assert.equal(verifyAnswer('甲方太阳在命宫，2026 年文昌化忌〔出处:p2〕', [a, b], new Set()).length, 3);
  assert.equal(dimensions(a, b).length, 5);
  for (let year = 1960; year < 2020; year++) {
    const c = chartOf({ ...birthInfo, month: 6, year, hour: year % 12 });
    for (const topic of Object.keys(TOPIC_LABEL) as TopicKey[]) {
      const groups = perspectives(c, topic);
      assert.equal(groups.length, 3);
      assert.equal(groups[1].lines.length, 5);
      assert.doesNotMatch(JSON.stringify(groups), /undefined|取。/);
    }
  }
  let count = 0;
  const gateway = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const { messages } = JSON.parse(body);
    const calls = [
      ['timeline', { person: '乙', topic: 'career', year: 2026, count: 3 }],
      ['perspectives', { person: '甲', topic: 'love' }],
      ['search_classics', { query: '紫微' }],
    ] as const;
    if (count === 1) {
      const tools = messages.slice(-3);
      assert.deepEqual(JSON.parse(tools[0].content), timeline(b, 'career', 2026, 3));
      assert.deepEqual(JSON.parse(tools[1].content), perspectives(a, 'love'));
      assert.ok(JSON.parse(tools[2].content).length);
    }
    const delta =
      count++ === 0
        ? {
            tool_calls: calls.map(([name, args], index) => ({
              index,
              id: 'i' + index,
              type: 'function',
              function: { name, arguments: JSON.stringify(args) },
            })),
          }
        : { content: '甲方太阳在命宫。〔出处:假的〕' };
    res.end('data: ' + JSON.stringify({ choices: [{ delta }] }) + '\n\ndata: [DONE]\n\n');
  });
  gateway.listen(0, '127.0.0.1');
  try {
    await once(gateway, 'listening');
    const addr = gateway.address();
    assert.ok(addr && typeof addr !== 'string');
    process.env.ZIWEI_LLM_BASE_URL = 'http://127.0.0.1:' + addr.port + '/v1';
    process.env.ZIWEI_LLM_MODEL = 'local';
    process.env.ZIWEI_TOOLS = '1';
    const response = await handle(
      new Request('http://localhost/api/heming', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chartA: { birthInfo },
          chartB: { birthInfo: b.birthInfo },
          question: '对照两盘',
        }),
      }),
      'heming',
    );
    let text = '',
      traces = 0;
    for await (const chunk of events(response.body!)) {
      text += chunk.delta.text;
      if (chunk.trace) traces++;
    }
    assert.equal(count, 2);
    assert.equal(traces, 3);
    assert.match(text, /太阳实坐官禄/);
    assert.match(text, /未返回段落/);
  } finally {
    gateway.close();
  }
  console.log('时间轴、校时、流派、合盘工具、古籍及流式纠错通过');
}
void run();
