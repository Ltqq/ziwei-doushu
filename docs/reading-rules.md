# 本地断语和合盘分

打开 /chart 选择主题和年份。「本地判断依据」列出命中规则与宫位。导入 Ouranic 数据后，展开「对照本地规则解读」即可比较。打开 /heming 填写两份出生资料，首次分析由服务器直接计算，主动追问才使用模型。

[新版 1 万盘验证与评测边界](./reading-evaluation.md)

## 单盘怎样生成

[规则入口](../lib/reading/rules/index.ts)按主题定位目标宫。命格与性格均取命宫，关注的问题不同。空宫借对宫主星，四化只查实际坐星。主星行动建议有 14 × 13 条，主星宫义有 14 × 12 条，另有 24 组双星与 4 × 12 条四化宫义。生年忌单列，辅曜不能把它抵消。六煞遇庙、旺、得与其他亮度分开处理。判断依据中的「有助力」等字样综合该层所见的生年四化、辅曜和煞曜，以及运限四化是否直入主题宫。

大限看本宫、对宫和两处三合宫。小限从生年支查起点，男顺女逆，看本宫与对宫。太岁另外列示。大限宫干和流年年干各自推四化，落入主题三方四正时才写入主题正文。旁宫用它与主题的联系来解释。月、日、时使用 iztro 移宫，附宫位星义或已导入的 flow12 摘要。

例如 1984 年 2 月 2 日子时男命，2026 年看事业。太阳在午宫旺且生年化忌，属于本命信息。小限走福德，太岁在官禄，文昌流年化科在财帛。不能把本命太阳化忌写成当年新增的化忌。

## 合盘怎样复算

[合盘实现](../lib/reading/match.ts)移植自[紫微研究的 Go 公式](https://github.com/dawang20250107/ziweidoushu/blob/947166fc45cd7c8c0849da1bd870f570972a7172/internal/ai/heming_reading.go)。以 60 分起算，最后限制在 20 至 100。

| 项目 | 计分 |
| --- | --- |
| 年支 | 按顺序只取首个符合项。六合 +12，三合 +10，六冲 −12，刑含自刑 −8，害 −6，同支 +2，其他 0 |
| 双向四化 | 甲生年四化星实际坐乙命宫或夫妻宫时，禄 +8、权 +3、科 +5、忌 −8。交换后再算一次 |
| 夫妻与命宫互映 | 甲夫妻宫和乙命宫有共同主星加 8，含借星，单向最多一次。交换后再算一次 |

十项主星重合度只供比较。十年窗口以当前农历年为起点，每人每年单独统计太岁入夫妻 +2、流鸾喜照命或夫妻 +2、流禄入夫妻 +1、流忌入夫妻 −1。双方均达到 2 才列出，年份和重合度均不计入总分。

这些是传统文化规则。分值不代表关系成功概率，公开资料也无法验证官网私有权重或现实预测效果。

## 复核记录

| 项目与样本 | 实际核对范围 |
| --- | --- |
| [Ouranic final-edition](https://github.com/Renhuai123/ziwei-doushu/releases/tag/final-edition) | 甲子分片 27 盘，覆盖男女和十二个月。盘键、五行局、命身宫、324 个宫位的实坐主星及亮度四化、324 段大限起止及落宫、3,240 个虚岁的小限和太岁地支一致。未逐字比对正文 |
| [紫微研究 947166f](https://github.com/dawang20250107/ziweidoushu/tree/947166f) | 原项目 internal/ziwei、internal/ai 测试通过。120 对公历生辰分别在 Go 和本项目排盘，2026 起十年共同年份和总分全部相同，其中 97 对有共同年份。交换顺序后总分一致 |
| [x-ziwei 16f19c6](https://github.com/x-haose/x-ziwei/tree/16f19c6/tests/fixtures/horoscope) | 对照公开 day、hour 样例的宫位。晚子时使用次日子时输入，未运行 Rust 服务 |
| [Ziwei Agent ca2e81f](https://github.com/hangyuRen/ziwei-agent/tree/ca2e81f) | 原项目 test_astrology.py 6 项通过，含真太阳时、夏令时与排盘 |
| [太卜 4b2a51a](https://github.com/hhszzzz/taibu/tree/4b2a51a) | 原项目紫微和八字合盘相关测试 52 项通过，八字分数不作紫微基准 |
| [Ziwei Chart 614d6e1](https://github.com/ziweiknows/ziwei-chart/tree/614d6e1) | 原项目 4 个测试文件共 28 项通过，合盘依赖模型 |
| [Ziwei AI Station 931ecc6](https://github.com/wuy97940-ship-it/ziwei-ai-station/tree/931ecc6) | 执行合盘消息构造，未请求外部模型 |
| [Ziwei Chat ceef938](https://github.com/ziweiknows/ziwei-chat/tree/ceef938) 和 [DeepSeek Oracle b7199cf](https://github.com/Bald0Wang/DeepSeek-Oracle/tree/b7199cf) | 分别调用 createChart 和公历排盘接口，1990 年 6 月 15 日午时男命的十二宫实坐主星相符。共用 iztro，不能视为独立算法验证 |

运行以下命令复核。第一项读取固定的 Go 对照值，并为 240 张盘逐一生成 13 主题流年，检查层次与缺失字段。第二项遍历数据目录中已导入的公开盘，数量随本机数据变化。

```sh
node --conditions=react-server --import tsx scripts/regression/reading-rules.test.ts
ZIWEI_DATA_DIR=./data node --conditions=react-server --import tsx scripts/regression/check-readings.mjs
```

[对照样本](../scripts/regression/heming-go.json)每行依次为男方、女方、Go 总分、共同年份。公历年月日后为时辰索引，子时为 0。复算时在上述 Go 仓库内分别调用 ziwei.Generate，Options.ReferenceYear 设为 2026，再调用 ai.Interpreter.BuildHemingReading，取 Score 和 Timing 中的 Year。样本为合成数据，不含真实用户资料。

星宫、四化和双星数据改编自同一版本 internal/ai 下的 reading_starpalace.go、reading_sihua_palace.go 与 reading.go。调整标点、部分双星措辞和健康主题，增加按主题与时间分层的解释。原作者版权及 [MIT 许可证](../lib/reading/rules/LICENSE)随代码和镜像保留。
