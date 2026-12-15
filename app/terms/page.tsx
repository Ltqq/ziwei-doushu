export default function TermsPage() {
  return (
    <main className="study mx-auto max-w-2xl px-5 py-10">
      <a href="/">← 首页</a>
      <h1>自部署版使用说明</h1>
      <p>
        本站用于传统文化学习与盘面比对。解读和 AI 输出可能有误，请勿用来替代医疗、投资或其他专业意见。
      </p>
      <h2>来源与许可</h2>
      <p>
        排盘基于 <a href="https://github.com/Renhuai123/ziwei-doushu">Renhuai123/ziwei-doushu</a> 与
        iztro。本地研读卡、十项对照和 AI 提示由本分支独立实现。
      </p>
      <p>
        按需使用的
        <a href="https://github.com/Renhuai123/ziwei-doushu/releases/tag/final-edition">
          紫微斗数全量开源数据集最终版
        </a>
        来自 <a href="https://ouranic.cn">Ouranic</a>。按虚岁调整跨甲子年份，地点索引来自 Ouranic 与
        GeoNames，采用 <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
        。引文另有授权边界，详见仓库 DATASET-LICENSE。
      </p>
    </main>
  );
}
