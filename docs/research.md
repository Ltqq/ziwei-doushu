# 本地解读、公开摘要与复测

起盘后展开「公开文本统计」可看与本盘有关的摘要特征。代码附带汇总表，无需联网。规则解读同时考虑空宫借星、本宫与对宫的四化归属、三方会照的成对煞星、禄权科与忌以及运限之间的不同信号。文本统计单列展示，不调整合盘分数。

「人生曲线」按 10、30、60、120 年查看主题宫位被引动的条目数，可对照事业、财富和感情。数值没有吉凶方向。「档案与校时」可按事件权重对照时辰、还原当年解读。重复事件不会重复加分。「年度月历」列出农历月对应的公历区间、宫位与四化。闰月按十五日分段。完整报告可从浏览器打印。

配置[模型服务](./self-host.md)后，可问“2025 年至 2027 年工作如何？按飞星逐月分析”。系统先查年份、首个指定年的月历与流派信息。连续年份最多取 20 年。支持工具调用的模型可设置 `ZIWEI_TOOLS=1` 继续查月历和相似盘。可选 `ZIWEI_REVIEW_MODEL` 默认沿用主服务，可单独配置地址和密钥，界面勾选复核后会额外发送资料和回答，可能产生费用。测试使用本地协议服务，未评测商业模型回答质量。

## 构建自己的摘要索引

仓库只含统计结果。查看「本盘摘要与相似盘」需在实例上另建索引。数据来自 [Ouranic final-edition](https://github.com/Renhuai123/ziwei-doushu/releases/tag/final-edition)，本项目节选、分组、计数并建立检索表。授权与署名见 [DATASET-LICENSE](../DATASET-LICENSE)。

```bash
docker compose up -d --build
docker compose build index
# 先尝试甲子、乙丑两片
docker compose run --rm index --discard-download 0 1
# 省略编号时补齐全部分片
docker compose run --rm index --discard-download
```

也可以在主机上用 Python 3.12 直接运行，数据目录应与应用的 ZIWEI_DATA_DIR 一致。

```bash
python -m pip install zstandard==0.25.0
python scripts/eval/index_shards.py --root ./data --discard-download
TEST_INDEX=1 ZIWEI_DATA_DIR=./data node --conditions=react-server --import tsx scripts/regression/research.test.ts
# 开发者需要重新生成统计表时执行，完成后重新构建应用
python scripts/eval/mine.py ./data lib/reading/rules/associations.json
```

全量下载约 38.58 GB。默认逐片处理，建议预留至少 3 GB。断点续跑会跳过已完成分片。上面的清理选项只移除本次新下载且处理成功的压缩文件，保留预置文件。索引包含本命各主题首句或首段节选、十二宫特征、定位表，不含大限和流年全文。需要原文可[按盘导入](./self-host.md)，或另加 `--full` 展开全部单盘 gzip，后者需另外规划数百 GB 空间，本次未做全量展开或 Docker 实跑。

本次逐片核对清单和压缩文件 SHA-256，60 片各 8,640 条。回读 518,400 个盘键，核对偏移并检查 6,739,200 条非空摘要。相似盘检索按十二宫实坐主星组合，每片每组取首张代表盘。仅展示主题宫星曜和摘要均有差别的最多两张。无对照时只显示本盘。

## 3,829 条统计关联的含义

前 48 片共 414,720 张盘用于选词，后 12 片共 103,680 张用于复筛。排除健康主题，按 14 组关键词在每条摘要中是否出现计数。实坐或借入主星组与该主题全体对比，附加辅煞、亮度或四化的组合与同主星组对比。每个特征只选前组提及率提升最大的标签。前组至少 200 例且高出 12 个百分点，后组至少 50 例、命中至少 20 例且高出 8 个百分点。更改词表或提取逻辑后需更新 mine.py 内的缓存版本。

后组参与筛选，不能作为独立测试。相近盘共用模板，词表也可能命中否定句。统计只能描述公开解读中的用语倾向，无法推断现实事件发生概率。

## 本命断语的语义区分度

从[此前乙丑样本](./reading-evaluation.md)按盘键 SHA-256 从小到大取 128 张，每张 13 个主题。对比基线 7dd765b 与本次本地正文，去掉标题标记与空白后截取前 160 字。每条正文与同主题 128 条参考文本计算归一化 CLS 向量余弦相似度。错配为其余 127 条的均值，名次按严格高于本盘的条数加一，并列时偏乐观。

|主题|旧版同盘|旧版错配|新版同盘|新版错配|旧版前十|新版前十|
|---|---:|---:|---:|---:|---:|---:|
|career|0.62289|0.61105|0.63223|0.61844|20|20|
|children|0.59491|0.58319|0.60450|0.58721|18|26|
|family|0.66255|0.64852|0.67873|0.66043|17|18|
|friends|0.60302|0.59727|0.61473|0.60619|9|12|
|health|0.59944|0.59252|0.59873|0.59165|9|11|
|home|0.65813|0.65124|0.66672|0.65783|17|20|
|love|0.63979|0.62830|0.65013|0.63559|19|23|
|move|0.65159|0.63808|0.66291|0.64665|20|25|
|overview|0.64319|0.62169|0.65353|0.62480|22|26|
|parents|0.65505|0.64393|0.66586|0.65292|12|10|
|personality|0.58887|0.57134|0.60681|0.58400|20|27|
|spirit|0.63510|0.62197|0.65457|0.63827|18|25|
|wealth|0.66591|0.65637|0.66905|0.65728|19|23|
|overall|0.63234|0.62042|0.64296|0.62779|220|266|

共 1,664 条，同盘与错配均值差从 0.01192 升到 0.01517。事业持平，父母主题退步。仅一片的样本，文本区分度仍有限，也未与官网私有引擎做盲评。不能由此推出预测准确率。

### 复测

先按前述样本说明生成 sample1.jsonl 和 charts1.jsonl。将 [Xenova/bge-small-zh-v1.5](https://huggingface.co/Xenova/bge-small-zh-v1.5) 的 tokenizer.json 和 onnx/model_quantized.onnx 放在同一目录 data/model 下。测试所用模型 SHA-256 为 15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc。

```bash
python -m pip install -r scripts/eval/requirements.txt
node --import tsx scripts/eval/semantic-input.mjs data/sample1.jsonl data/charts1.jsonl . > data/input.jsonl
python scripts/eval/semantic.py data/input.jsonl data/model data/score.json
```

基线复测时把第三个参数的点替换为已安装依赖的旧版仓库路径，另存输入和结果。
