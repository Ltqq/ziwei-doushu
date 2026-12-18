# 紫微斗数个人自部署版

此分支以 Renhuai123/ziwei-doushu 的排盘算法为基础，保留原仓库的 MIT 声明。适合个人或家庭私有实例。可独立运行，不需要 Ouranic 账号。新增服务端实现与官网私有引擎互不依赖。

[十年时间轴、校时、完整报告与 1 万盘评测](./reading-evaluation.md)

[新工作台、离线包、模型复核、向量检索与评测](./validation.md)

[60 分片摘要索引、文本统计与语义评测](./research.md)

## 独立运行包

从源码构建使用 Node.js 22.13 或更新的 22.x。在项目根目录执行以下命令。

```sh
npm ci
npm run bundle
node .next/standalone/start.cjs
```

运行目录是 `.next/standalone`，复制时要包含内部的隐藏目录 `.next`，在同类系统上进入运行目录执行 `node start.cjs` 即可。已附带 Linux x64 运行时的压缩包可直接用 `./start.sh`。浏览器打开 <http://127.0.0.1:3000/chart>。默认不需要模型、数据分片或数据库。按需导入时系统需有 zstd。

独立包运行目录里可将 `.env.example` 复制为 `.env`。修改后重启生效。默认仅在本机监听，设置 PORT 可换端口。重建前将配置和 data 目录移出构建目录，建议用绝对路径设置 ZIWEI_DATA_DIR。新版本启动前保留旧版本和加密备份。不同浏览器、域名或端口之间不会自动共享记录。

## 浏览器档案

- 起盘时勾选保存出生资料后，合盘双方与离线排盘都可选用最近十条记录。姓名相同或均留空，且排盘日期、时支、性别、时辰确认状态与闰月口径相同的档案共用。不同姓名分开保存。升级前旧资料可在「档案与校时」中手动复制，复制前核对归属。
- 在起盘页展开「整库加密备份与恢复」，用至少八个字符的口令下载 .ziwei 文件。恢复时输入原口令、选择文件、检查预览再确认。解读和事件合并去重，已有个人背景优先。文件用 PBKDF2-SHA256 和 AES-GCM 加密，口令无法找回。仅本机或 HTTPS 安全上下文可用。单盘 JSON 导出和浏览器存储仍为明文。删除起盘历史不会删除档案。
- AI 提问时，可从本盘长期背景选取非复核事件加入草稿。核对文字后再勾选发送，编辑草稿会取消勾选。外部模型可能收到主动附加的内容，勿粘贴敏感信息。
- 页面顶端可切换简繁显示，使用 [OpenCC-JS](https://github.com/nk2028/opencc-js) 在浏览器内转换。表单输入、导出的数据和古籍底本保持原样。古籍、本盘和格名搜索接受繁体词。宽度至少 1600 像素且工具展开时支持三栏与双栏切换，整页报告保持独立阅读布局。

## Docker Compose

```bash
git clone -b feat/self-hosted https://github.com/Ltqq/ziwei-doushu.git
cd ziwei-doushu
cp .env.example .env
docker compose up -d --build
```

打开 [起盘页](http://127.0.0.1:3000/chart)。默认仅绑定本机。远程使用可通过 SSH 端口转发或有认证的 HTTPS 反向代理，流式问答需关闭代理响应缓冲。密码为空时没有访问控制，切勿直接暴露到公网。单用户账号为 `ziwei`，设置 `ZIWEI_PASSWORD` 后使用浏览器登录。建议使用随机长密码。

不使用 Docker 时需要 Node.js 22、npm、zstd。复制 .env.example 为 .env.local，依次运行下列命令。

```bash
npm ci
npm run build -- --webpack
npm start -- --hostname 127.0.0.1
```

## 本地规则与公开数据对照

不配置模型、不下载分片，也可以生成十三主题本命、大限与流年断语，查看三方四正、格局、古籍节选和逐层依据。双人合盘列出规则分、每一项加减分、未来十年的共同信号和十项主题对照。算法、来源与测试见[规则说明](./reading-rules.md)。

导入后默认显示公开版正文，可展开「对照本地规则解读」查看同一命盘的两种解释。第一次建议用 1984 年 2 月 2 日 00:00、男、不选地点。页面上的盘键应为 `00-01-01-0-male`。请使用本人盘面显示的盘键，不要把未校正的钟点直接拼入键。

- 网页方式需要设置站点密码和 `ZIWEI_WEB_IMPORT=1`。启动后在本地解读下方展开「导入 Ouranic 公开解读」，点击下载。导入耗时取决于带宽与分片中记录的位置。若反向代理超时，可稍后点击「重新读取」。
- 命令行方式支持一次输入多张盘键，同一分片只扫描一次。可单独运行 `--locations` 导入全球地点数据。

```bash
docker compose exec ziwei node scripts/import-readings.mjs --locations
docker compose exec ziwei node scripts/import-readings.mjs 00-01-01-0-male 00-01-01-1-female
```

非 Docker 环境去掉命令前的 `docker compose exec ziwei`。命令行默认读取项目根目录 data，不自动加载 .env.local。如果设置了自定义 ZIWEI_DATA_DIR，请同时导出给脚本和服务器。Compose 使用 readings 卷，删除卷会清空导入数据。

脚本从 [Ouranic 最终版](https://github.com/Renhuai123/ziwei-doushu/releases/tag/final-edition) 读取固定校验值的 MANIFEST.json，校验分片 SHA-256，流式解压并另存目标盘的 gzip。单个甲子压缩分片约 640 MB，60 片总计约 38.58 GB，按需使用。提取后可以移除原始 .zst 节省空间，下次导入同片其他盘时需重新下载。离线可将 MANIFEST.json 与对应分片预先放入数据目录。不要把数据目录提交到 Git。

正文遵循默认闰月分半，虚岁按农历年计算。跨甲子按参考年平移带「年」的四位年份。月日时使用 iztro 的命宫位置关联 flow12，年干四化作为盘面叠层单独展示。地点库采用固定标准时区，可用历史时区查询处理夏令时。日期输入为公历，时辰不详按子时。

## 模型

按需配置 OpenAI 兼容的 Chat Completions 服务。下面的地址仅为示例，换成自己的网关和可用模型。容器中的 localhost 指向容器自身。修改 .env 后再次执行 docker compose up -d。密钥只存服务端，不能写入公开仓库。

```dotenv
ZIWEI_LLM_BASE_URL=https://gateway.example.com/v1
ZIWEI_LLM_API_KEY=
ZIWEI_LLM_MODEL=
ZIWEI_TOOLS=0
```

只有主动追问才会把问题和盘面摘要发给模型。单盘保留最近十条消息，切换主题或运限会清空对话。合盘每次按最新表单独立分析。网关支持流式工具调用时可设 ZIWEI_TOOLS=1，让模型按甲乙方查询年份、主题、时间轴、流派或古籍。工具最多三轮。模型回答不保证与官网一致。

## 验证

```bash
npm run typecheck
npm test
# 导入示例盘后，在项目目录运行真实数据集测试
TEST_FINAL_EDITION=1 node --conditions=react-server --import tsx scripts/regression/self-host.test.ts
```

本分支参考了 [Ziwei Chat](https://github.com/ziweiknows/ziwei-chat) 的盘面事实与知识分离思路、[太卜](https://github.com/hhszzzz/taibu) 的按需工具方式和 [Ziwei AI Station](https://github.com/wuy97940-ship-it/ziwei-ai-station) 的网关适配方式。主星宫义、四化、双星和合盘算法改编自[紫微研究](https://github.com/dawang20250107/ziweidoushu)，保留 [MIT 声明](../lib/reading/rules/LICENSE)。此版本不包含商业会员、支付、跨设备账号或官网私有评分。

按需导入的数据来自 Ouranic（[中国站](https://ouranic.cn) / [国际站](https://ouranic.ai)）的紫微斗数全量开源数据集 final-edition，地点含 GeoNames 数据。引擎正文与地点信息采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，使用时保留署名和变更说明。倪海厦《天纪》原话另受授权限制，详见 [DATASET-LICENSE](../DATASET-LICENSE)。

## 选配本地语义检索

供本机 Node 服务使用。在项目根目录执行。先按[研究说明](research.md)准备 60 片摘要索引和 Xenova/bge-small-zh-v1.5 的 tokenizer.json、model_quantized.onnx。依赖包括 Node 开发依赖、带 FTS5 的 SQLite 和 Python 评测环境。若已生成 templates-v1.db，可跳过模板审计命令。

```bash
python -m pip install -r scripts/eval/requirements.txt
python scripts/eval/template_audit.py data data/templates.json
python scripts/eval/dense.py data/model data/dense.npz --build data/templates-v1.db
python scripts/eval/dense.py data/model data/dense.npz --query '工作升职'
python scripts/eval/dense.py data/model data/dense.npz --port 3191
```

保持检索进程运行，设置 `ZIWEI_DENSE_URL=http://127.0.0.1:3191` 后重启 Node 服务。在「流派与古籍」勾选「全库语义检索」，可以只查一个摘要主题。查询只附带关键词及可选主题，分别取收录选段与摘要各前六条。没有配置该服务时仍可用原词和关联搜索。模型或收录文本更新后须重新构建索引并重启检索进程。

服务仅监听本机回环地址，适合个人使用，不提供独立鉴权。Compose 会传递该环境变量，但不启动 Python 进程。容器内的回环地址指向容器自身，需另行提供容器可访问的内部服务。不要直接对公网暴露检索端口。索引包含公开摘要原文，按数据集许可保留署名，不随源码提交。

## 按任务选用模型

主模型配置保留。可在同一兼容网关增加 `ZIWEI_DEEP_MODEL` 和 `ZIWEI_FAST_MODEL`。合盘提问、专业模式或包含对比、比较、交叉、矛盾、复盘、多流派、未来十年的问题优先使用深度模型。其他简洁模式可走快速模型。未指定对应模型时用主模型，不自动重试失败的请求。各档输入与输出价格分别使用 `ZIWEI_DEEP_INPUT_PRICE`、`ZIWEI_DEEP_OUTPUT_PRICE`、`ZIWEI_FAST_INPUT_PRICE`、`ZIWEI_FAST_OUTPUT_PRICE`，单位为人民币元每百万 token。缺少价格时不借用其他模型价格。

「本盘长期背景」为用户自行维护的 1200 字以内文本。按命盘保存在当前浏览器，明文存储，不随档案导出。本次对话默认不发送，只有主动勾选时才附在 AI 请求中。此前已发送的回答可能包含这些信息，清除本机背景不会删除已有消息、模型日志或已保存快照。

## 个人研读

- 时辰不确定时勾选时辰未知，进入「档案与校时」缩小当地钟表时间范围。系统按分钟换算，合并相同排盘日和时支，保留晚子换日、经度修正和已选历史时区的影响。可先比较共同点，再打开候选盘查看差异。复核事件留到最后，匹配分只供比较。候选与确认盘分开保存，姓名和出生参数均相同的同类档案仍可能共用，请先备份。
- 合盘时留意双方时辰对分数的影响。分数范围来自可用候选的实际组合，不能解释为关系成功率。
- 在解读中展开「《全书》四表」按格名或条件查找。宽松组合与古籍条件分开显示，无法判定的项目保留说明。运限按农历出生年计算虚岁。
- 「搜本盘」在自部署服务中直接查本盘本命、十二大限与 120 个流年，每个时段含 13 个主题，每页 20 条。无需向量库或模型密钥。未导入对应记录时搜索本地规则文本。分片损坏或与盘面不符时会提示并回退，修复后可重新搜索。

已导入 00-01-01-0-male 时，在仓库根目录执行以下命令可复核真实数据。测试只改写临时副本。

```sh
ZIWEI_DATA_DIR="$PWD/data" TEST_FINAL_EDITION=1 node --conditions=react-server --import tsx scripts/regression/personal.test.ts
```
