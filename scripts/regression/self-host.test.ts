import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { handle } from '../../lib/reading/api';
import { chartOf, report, recordKey } from '../../lib/reading/report';
import { getAllKnowledgeRoutes } from '../../lib/seo/knowledge';
import { events } from '../../lib/reading/events';
import { Solar } from 'lunar-javascript';

async function run() {
  const birthInfo = { year: 1984, month: 2, day: 2, hour: 0, gender: 'male' as const };
  assert.equal(recordKey(chartOf({ ...birthInfo, year: 1906, month: 6, day: 21 })), '42-05-30-0-male');
  const c = chartOf(birthInfo);
  assert.equal(recordKey(c), '00-01-01-0-male');
  assert.equal(getAllKnowledgeRoutes().length, 182);
  const selection = {
    view: 'liunian' as const,
    topic: 'career' as const,
    year: 2026,
    date: '2026-12-15',
    hour: 2,
  };
  const r = await report(c, selection);
  assert.equal(r.periods.length, 3);
  assert.match(r.title, /虚岁 43/);
  assert.match(r.overlay, /化忌/);
  assert.equal(r.lines.length, 4);
  if (process.env.TEST_FINAL_EDITION) {
    assert.equal(r.imported, true);
    assert.match(r.text, /2026\s*年/);
    const c2 = chartOf({ ...birthInfo, year: 2044, month: 1, day: 30 });
    assert.equal(Solar.fromYmd(2044, 1, 30).getLunar().getDay(), 1);
    assert.equal(recordKey(c2), recordKey(c));
    const later = await report(c2, { view: 'liunian', topic: 'overview', year: 2044 });
    assert.match(later.text, /2044\s*年/);
    assert.doesNotMatch(later.text, /1984\s*年/);
    assert.match((await report(c, { view: 'daxian', topic: 'career', year: 1990 })).source, /Ouranic/);
  }
  const post = (mode: Parameters<typeof handle>[1], payload: object) =>
    handle(
      new Request('http://localhost/api/' + mode, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
      mode,
    );
  assert.equal((await post('reading', { birthInfo: { ...birthInfo, hour: 13 } })).status, 400);
  assert.equal(
    (await post('reading', { birthInfo, selection: { ...selection, topic: 'constructorX' } })).status,
    400,
  );
  const pair = await post('heming', {
    chartA: { birthInfo },
    chartB: { birthInfo: { ...birthInfo, gender: 'female' } },
  });
  assert.equal(((await pair.text()).match(/【/g) ?? []).length, 10);
  let count = 0;
  const gateway = createServer(async (req, res) => {
    let raw = '';
    for await (const part of req) raw += part;
    const { messages } = JSON.parse(raw);
    assert.equal(req.url, '/v1/chat/completions');
    assert.ok(!raw.includes('PRIVATE_NAME'));
    const delta =
      count++ === 0
        ? {
            tool_calls: [
              {
                index: 0,
                id: 'call',
                function: {
                  name: 'read_period',
                  arguments: JSON.stringify({ year: 2027, view: 'liunian', topic: 'career' }),
                },
              },
            ],
          }
        : { content: '研读结果' };
    if (count === 2) assert.match(messages.at(-1).content, /2027 年/);
    res.setHeader('Content-Type', 'text/event-stream');
    const bytes = Buffer.from(
      'data: ' + JSON.stringify({ choices: [{ delta }] }) + '\r\n\r\ndata: [DONE]\n\n',
    );
    for (const byte of bytes) res.write(Buffer.from([byte]));
    res.end();
  });
  gateway.listen(0, '127.0.0.1');
  await once(gateway, 'listening');
  try {
    const addr = gateway.address();
    assert.ok(addr && typeof addr !== 'string');
    process.env.ZIWEI_LLM_BASE_URL = 'http://127.0.0.1:' + addr.port + '/v1';
    process.env.ZIWEI_LLM_MODEL = 'local';
    process.env.ZIWEI_TOOLS = '1';
    const response = await post('interpret', {
      birthInfo: { ...birthInfo, name: 'PRIVATE_NAME' },
      selection,
      messages: [{ role: 'user', content: '明年呢？' }],
    });
    let text = '';
    for await (const part of events(response.body!)) text += part.delta.text;
    assert.equal(text, '研读结果');
    assert.equal(count, 2);
  } finally {
    gateway.close();
  }
  console.log('自部署排盘、知识库、合盘、工具与流式响应通过');
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
