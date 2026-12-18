import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { handle } from '../../lib/reading/api';
import { events } from '../../lib/reading/events';
import { similarity } from '../../lib/reading/retrieve';

async function run() {
  let round = 0;
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const bytes of req) raw += bytes;
    const body = JSON.parse(raw);
    if (req.url === '/embeddings') {
      assert.equal(req.headers.authorization, 'Bearer embedding-key');
      assert.deepEqual(body.input, ['条件', '甲', '乙']);
      return res.end(
        JSON.stringify({
          data: [
            [1, 0],
            [0, 1],
            [1, 0],
          ]
            .map((embedding, index) => ({ index, embedding }))
            .reverse(),
        }),
      );
    }
    if (req.url === '/rerank') {
      assert.equal(req.headers.authorization, 'Bearer rerank-key');
      return res.end(
        JSON.stringify({
          results: [
            { index: 1, relevance_score: 1 },
            { index: 0, relevance_score: 0 },
          ],
        }),
      );
    }
    if (req.url === '/review/chat/completions') {
      assert.equal(req.headers.authorization, 'Bearer reviewer');
      return res.end(JSON.stringify({ choices: [{ message: { content: '复核完成' } }] }));
    }
    assert.equal(req.headers.authorization, 'Bearer analyst');
    assert.equal(body.model, 'research');
    assert.match(body.messages[1].content, /关注转岗/);
    assert.equal(body.stream_options.include_usage, true);
    assert.match(body.messages[0].content, /冲突及不同解释/);
    const calls = ['inspect_chart', 'flight_paths', 'day_hour', 'contrast_hours'];
    const args = { topic: 'career', year: 2026, hour: 3, date: '2026-04-01' };
    if (round++) {
      const results = body.messages.slice(-4);
      for (const [i, pattern] of [/patterns/, /outgoing/, /流日/, /候选时支/].entries())
        assert.match(results[i].content, pattern);
    }
    const delta =
      round === 1
        ? {
            tool_calls: calls.map((name, index) => ({
              index,
              id: 'q' + index,
              function: { name, arguments: JSON.stringify(args) },
            })),
          }
        : { content: '2026 年虚岁 22' };
    res.end(
      'data: ' +
        JSON.stringify({ choices: [{ delta }] }) +
        '\n\ndata: ' +
        JSON.stringify({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 20 } }) +
        '\n\ndata: [DONE]\n\n',
    );
  });
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const base = 'http://127.0.0.1:' + addr.port;
    Object.assign(process.env, {
      ZIWEI_LLM_BASE_URL: base,
      ZIWEI_LLM_API_KEY: 'analyst',
      ZIWEI_LLM_MODEL: 'primary',
      ZIWEI_DEEP_MODEL: 'research',
      ZIWEI_DEEP_INPUT_PRICE: '1',
      ZIWEI_DEEP_OUTPUT_PRICE: '5',
      ZIWEI_TOOLS: '1',
      ZIWEI_STREAM_USAGE: '1',
      ZIWEI_INPUT_PRICE: '1',
      ZIWEI_OUTPUT_PRICE: '5',
      ZIWEI_REVIEW_MODEL: 'review',
      ZIWEI_REVIEW_BASE_URL: base + '/review',
      ZIWEI_REVIEW_API_KEY: 'reviewer',
      ZIWEI_EMBED_BASE_URL: base,
      ZIWEI_EMBED_API_KEY: 'embedding-key',
      ZIWEI_EMBED_MODEL: 'embed',
      ZIWEI_RERANK_BASE_URL: base,
      ZIWEI_RERANK_API_KEY: 'rerank-key',
      ZIWEI_RERANK_MODEL: 'rerank',
    });
    assert.deepEqual(await similarity('条件', ['甲', '乙']), [0, 0.875]);
    delete process.env.ZIWEI_EMBED_BASE_URL;
    delete process.env.ZIWEI_RERANK_BASE_URL;
    const response = await handle(
      new Request(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birthInfo: { year: 1984, month: 2, day: 2, hour: 0, gender: 'male' },
          selection: { topic: 'career', view: 'mingpan', year: 2026 },
          style: '专业',
          memory: '关注转岗',
          review: true,
          messages: [{ role: 'user', content: '事业如何' }],
        }),
      }),
      'interpret',
    );
    let output = '',
      stats;
    for await (const msg of events(response.body!)) {
      output += msg.delta.text;
      if (msg.metrics) stats = msg.metrics;
    }
    assert.match(output, /应为虚岁 43/);
    assert.match(output, /复核完成/);
    assert.equal(stats.cost, 0.0004);
    assert.equal(stats.requests, 2);
    assert.equal(stats.route, 'DEEP');
    assert.equal(stats.reported, 2);
    console.log('四种新工具、按模型分离密钥、嵌入、重排、复核与费用统计通过');
  } finally {
    server.close();
  }
}
void run();
