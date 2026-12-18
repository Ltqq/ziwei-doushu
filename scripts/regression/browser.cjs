const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const pack = process.env.BUNDLED_CHROMIUM ? require('@sparticuz/chromium').default : null;
  const b = await chromium.launch(
    pack ? { executablePath: await pack.executablePath(), args: pack.args } : {},
  );
  const folder = require('node:fs').mkdtempSync(
    require('node:path').join(require('node:os').tmpdir(), 'ziwei-test-'),
  );
  console.log(folder);
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 960 } });
    p.setDefaultTimeout(25000);
    const errors = [];
    p.on('pageerror', (x) => {
      console.log('PAGEERROR', x.message);
      errors.push(x.message);
    });
    const click = (t) => p.getByText(t, { exact: true }).first().click();
    const wait = (t) => p.getByText(t).first().waitFor();
    const width = async (t) => {
      await p.waitForTimeout(200);
      const w = await p.evaluate(() => document.documentElement.scrollWidth);
      console.log(t, w);
      assert.equal(w, 390);
    };
    async function fill(f, y) {
      for (const [i, v] of [y, '2', '2', '0', '0'].entries())
        await f.locator('select').nth([0, 1, 2, 7, 8][i]).selectOption(v);
    }
    const url = 'http://127.0.0.1:' + (process.env.PORT || 3000);
    await p.goto(url + '/chart');
    await p.waitForTimeout(1400);
    await fill(p, '1984');
    await p.locator('button[type=submit]').click();
    await wait('保存本次解读');
    await click('调整排盘口径');
    await p.getByLabel('主盘亮度表').selectOption('XD1');
    await p.getByLabel('主盘庚干禄权科忌').selectOption('GYWFX');
    await click('应用口径');
    await wait('非默认排盘口径');
    assert.match(await p.locator('#board small').first().innerText(), /XD1.*天府、天相/);
    await click('恢复默认口径');
    await click('调整排盘口径');
    await click('事业职业');
    await wait('保存本次解读');
    await click('保存本次解读');
    if (process.env.TEST_INDEX) {
      await click('本盘摘要与相似盘');
      await wait('十二宫实坐主星相同');
    }
    await click('公开语料 · 模板与判档分布');
    await wait('按原文去重后');
    await click('飞化图');
    await wait('独立算式核对');
    assert.equal(await p.locator('.wheel [role=button]').count(), 12);
    await p.locator('summary').filter({ hasText: '自选飞化路径' }).click();
    await click('清空路径');
    await click('追化权');
    await click('退一步');
    await p.locator('summary').filter({ hasText: '格局条件与运限对照' }).click();
    await wait('三奇加会 ·');
    await click('《全书》四表 · 49 条逐项核对');
    await p.getByLabel('查格名或条件').fill('風雲際會');
    await wait('1. 风云际会');
    await p.setViewportSize({ width: 1800, height: 1050 });
    await click('繁體');
    await wait('1. 風雲際會');
    await click('简体');
    await wait('1. 风云际会');
    assert.equal(await p.locator('.work-area').evaluate((e) => getComputedStyle(e).display), 'grid');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 1800);
    await click('切换双栏');
    assert.equal(await p.locator('.work-area').evaluate((e) => getComputedStyle(e).display), 'block');
    await click('切换三栏');
    await p.setViewportSize({ width: 1366, height: 960 });
    console.log('wide & script');
    await click('飞入');
    await click('飞出');
    await click('双盘对照');
    await click('比较宫位');
    await wait('年度对照');
    await click('人生曲线');
    await click('120 年');
    await click('年度月历');
    await wait('逐月研读');
    await click('十年时间轴');
    await click('2027');
    await wait('2027 年 · 虚岁 44');
    console.log('year');
    await click('流派与古籍');
    await wait('钦天四化要点');
    await click('对照亮度表与庚干四化');
    await wait('只列出变化');
    await p.getByPlaceholder('输入星名或古籍原词').fill('事业');
    await click('关联检索及多书对照');
    await click('检索原文');
    await p.locator('.toolbox > p').last().filter({ hasText: '《' }).waitFor();
    if (process.env.TEST_DENSE) {
      await click('全库语义检索');
      await p.getByPlaceholder('输入星名或古籍原词').fill('升职');
      await click('检索原文');
      await wait('公开摘要 ·');
      await p.getByLabel('限定摘要主题').selectOption('career');
      await click('检索原文');
      await wait('公开摘要 · 事业职业');
      assert.equal(
        await p.locator('.toolbox > p').filter({ hasText: '公开摘要 · 事业职业' }).count(),
        6,
      );
    }
    console.log('references');
    await click('档案与校时');
    await p.getByPlaceholder('备注，例如换工作').fill('转岗');
    await click('保存事件');
    await click('复盘当年');
    await p.locator('.replay').waitFor();
    await click('比较十二时辰');
    await wait('子时 · 命中');
    assert.equal(await p.locator('.toolbox details').count(), 13);
    await click('人生曲线');
    await wait('2027 年已记录');
    await click('十年时间轴');
    await wait('◆ 已记录');
    await click('档案与校时');
    await click('按钟表时间比较');
    await wait('13 个候选');
    await p.locator('.toolbox details').first().locator('summary').click();
    await click('用此候选看全盘');
    await wait('正在查看候选盘');
    await click('返回原盘');
    await click('搜本盘');
    await p.getByLabel('本盘关键词').fill('2027年');
    await p.getByLabel('检索运限').selectOption('liunian');
    await click('搜索解读');
    await p.locator('.toolbox article button').first().click();
    await wait('2027 年 · 虚岁 44');
    console.log('journal');
    await click('完整报告');
    await wait('十二宫星曜');
    await p.getByLabel('报告类型').selectOption({ label: '十年' });
    const [dl] = await Promise.all([p.waitForEvent('download'), click('导出 JSON')]);
    await dl.saveAs(folder + '/readout.json');
    assert.equal(require(folder + '/readout.json').rows.length, 10);
    await p.pdf({ path: folder + '/test.pdf', preferCSSPageSize: true, printBackground: true });
    await p.setViewportSize({ width: 390, height: 840 });
    for (const t of [
      '飞化图',
      '双盘对照',
      '人生曲线',
      '年度月历',
      '十年时间轴',
      '档案与校时',
      '流派与古籍',
      '搜本盘',
      '完整报告',
    ]) {
      await click(t);
      await width(t);
    }
    await p.goto(url + '/library/quanshu/6');
    await wait('本站白话导读');
    await p.getByText('对读与辨析').first().click();
    await wait('双禄的定义有分歧');
    await p.goto(url + '/chart');
    await p.waitForTimeout(800);
    await p.getByLabel(/在此浏览器保存出生资料/).check();
    await p.getByPlaceholder('请输入姓名').fill('甲测试');
    await fill(p, '1984');
    await p.locator('button[type=submit]').click();
    await wait('保存本次解读');
    await click('档案与校时');
    await wait('发现同盘的旧版或未署名资料');
    assert.equal(await p.getByText('复盘当年', { exact: true }).count(), 0);
    await click('发现同盘的旧版或未署名资料');
    await click('复制到当前档案');
    await wait('复盘当年');
    await click('← 重新起盘');
    await p.getByPlaceholder('请输入姓名').fill('乙测试');
    await p.locator('button[type=submit]').click();
    await wait('保存本次解读');
    await click('档案与校时');
    await wait('发现同盘的旧版或未署名资料');
    assert.equal(await p.getByText('复盘当年', { exact: true }).count(), 0);
    await click('← 重新起盘');
    await click('整库加密备份与恢复');
    const pass = p.getByLabel('备份口令');
    await pass.fill('test-password');
    const [backup] = await Promise.all([p.waitForEvent('download'), click('下载加密备份')]);
    const path = folder + '/test.ziwei';
    await backup.saveAs(path);
    assert.ok(!require('node:fs').readFileSync(path).includes('甲测试'));
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await p.waitForTimeout(800);
    await click('整库加密备份与恢复');
    const upload = p.getByLabel('读取加密备份');
    await pass.fill('wrong-password');
    await upload.setInputFiles(path);
    await wait('口令错误');
    assert.equal(await p.evaluate(() => localStorage.getItem('ziwei_history')), null);
    for (let i = 0; i < 2; i++) {
      await pass.fill('test-password');
      await upload.setInputFiles(path);
      await wait('含 2 条出生资料');
      await click('确认合并');
      await wait('已恢复');
      await wait('甲测试');
    }
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('ziwei_history')).length), 2);
    assert.equal(
      await p.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem(
              Object.keys(localStorage).find((k) => k.includes('@') && k.endsWith(':events')),
            ),
          ).length,
      ),
      1,
    );
    console.log('backup');
    await p.goto(url + '/heming');
    await p.waitForTimeout(1200);
    await p.getByLabel('甲方最近命盘').selectOption({ index: 2 });
    await p.getByLabel('乙方最近命盘').selectOption({ index: 1 });
    await p
      .getByPlaceholder('请输入姓名')
      .first()
      .evaluate((el) => el.value);
    assert.equal(await p.getByPlaceholder('请输入姓名').first().inputValue(), '甲测试');
    await fill(p.locator('form').nth(1), '1985');
    await click('开始合盘分析');
    await wait('五个相处维度');
    await click('关系专题 · 自定义权重与十年对照');
    await click('合作伙伴');
    await wait('合作伙伴 · 专题分');
    await width('heming');
    await p
      .locator('form')
      .first()
      .getByLabel(/时辰不详/)
      .check();
    await click('重新对照双方盘面');
    await wait('种有效盘面组合');
    await width('unknown');
    await p.goto(url + '/offline');
    await p.waitForTimeout(1200);
    await click('保存离线包');
    await wait('已准备好');
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForTimeout(1500);
    await p.getByLabel('离线最近命盘').selectOption({ index: 1 });
    assert.equal(await p.getByPlaceholder('请输入姓名').inputValue(), '乙测试');
    await p.locator('button[type=submit]').click();
    await wait('三方四正');
    await width('offline');
    assert.deepEqual(errors, []);
    console.log('PASS');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
