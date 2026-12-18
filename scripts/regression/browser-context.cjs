// 在独立运行包的 loopback 地址校验用户选中资料前后的实际模型请求。
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
async function run() {
  const sent = [];
  const gateway = createServer(async (req, res) => {
    let text = '';
    req.setEncoding('utf8');
    for await (const part of req) text += part;
    sent.push(text);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(
      'data: ' +
        JSON.stringify({ choices: [{ delta: { content: '回执第' + sent.length + '次' } }] }) +
        '\n\ndata: [DONE]\n\n',
    );
  });
  gateway.listen(0, '127.0.0.1');
  await once(gateway, 'listening');
  const root = resolve(process.argv[2] || '.next/standalone');
  const port = process.env.TEST_PORT || '3185';
  const host = 'http://127.0.0.1:' + port;
  const app = spawn(process.argv[3] || process.execPath, process.argv[3] ? [] : ['start.cjs'], {
    cwd: root,
    stdio: 'inherit',
    env: {
      PATH: process.env.PATH,
      PORT: port,
      ZIWEI_LLM_BASE_URL: 'http://127.0.0.1:' + gateway.address().port,
      ZIWEI_LLM_MODEL: 'local-test',
    },
  });
  let browser;
  try {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(host + '/chart')).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const pack = process.env.BUNDLED_CHROMIUM ? require('@sparticuz/chromium').default : null;
    browser = await chromium.launch(
      pack ? { executablePath: await pack.executablePath(), args: pack.args } : {},
    );
    const p = await browser.newPage();
    p.setDefaultTimeout(12000);
    await p.goto(host + '/chart', { waitUntil: 'networkidle' });
    const click = (t) => p.getByText(t, { exact: true }).first().click();
    for (const [i, v] of ['1984', '2', '2', '0', '0'].entries())
      await p.locator('form select').nth([0, 1, 2, 7, 8][i]).selectOption(v);
    await p.getByPlaceholder('请输入姓名').fill('不可传姓名');
    await p.locator('button[type=submit]').click();
    await click('档案与校时');
    const note = p.getByPlaceholder('备注，例如换工作');
    await note.fill('允许加入的事件');
    await click('保存事件');
    await p.getByLabel('留作复核').check();
    await note.fill('只作复核的事件');
    await click('保存事件');
    await click('本盘长期背景');
    await click('从已记录事件选入背景');
    await click('加入草稿');
    assert.equal(await p.getByText('加入草稿', { exact: true }).count(), 1);
    await click('AI 深度解读');
    await p.getByText('回执第1次').first().waitFor();
    await p.getByLabel('随本次对话发送').check();
    await click('AI 深度解读');
    await p.getByText('回执第2次').first().waitFor();
    assert.equal(sent.length, 2);
    assert.doesNotMatch(sent[0], /允许加入的事件/);
    assert.match(sent[1], /允许加入的事件/);
    assert.doesNotMatch(sent.join(''), /不可传姓名|只作复核的事件/);
    console.log('PASS 个人背景与复核事件隔离');
  } finally {
    await browser?.close();
    app.kill();
    gateway.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
