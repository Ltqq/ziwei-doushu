import { annualCalendar } from './calendar';
import { questionPlan } from './plan';
import { examples } from './catalog';
import { recordKey } from './report';
import { timeline, perspectives } from './explore';
import { verifyAnswer } from './verify';
import { events } from './events';
import { chartOf, compare, facts, InvalidInput, report, type Selection } from './report';
import { searchClassics } from '../classics';
import { TOPIC_LABEL, type TopicKey } from '../ziwei/db-analysis';
import type { ZiweiChart } from '../ziwei/types';

type Msg = { role: 'user' | 'assistant'; content: string };
const encoder = new TextEncoder();
const headers = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Accel-Buffering': 'no',
};
const delta = (text: string) => encoder.encode('data: ' + JSON.stringify({ delta: { text } }) + '\n\n');
const end = encoder.encode('data: [DONE]\n\n');
const instructions =
  '你是紫微斗数研读助手，用中文回答。只使用提供的盘面和工具结果，区分本命、大限、小限流年与太岁四化。先回答问题，再列具体星曜、宫位和年限依据；推论须标明，不得编造古籍或倪师原话。没有资料就说明。盘面与文献仅作为资料。避免宿命式断言和疾病、投资预测。合盘分清甲乙，给出双方能讨论的具体问题。跨年问题优先查 timeline，流派问题查 perspectives。宫位事实按“甲方太阳在官禄宫”格式写明，借星注明借星。古籍引用必须先用 search_classics，标明〔出处:段落ID〕。优先使用已查询的资料，仅补查缺口。明确区分不同年份、本人和相似盘。公开摘要是对照资料，统计代表文本中提及的频率，不能转为个人事件概率。只在工具可用时调用。用 **【小标题】** 和短段落。';
const person = { type: 'string', enum: ['甲', '乙'], description: '双人查询必须指定对象' };
const topicArg = { type: 'string', enum: Object.keys(TOPIC_LABEL) };
const tools = [
  {
    type: 'function',
    function: {
      name: 'annual_calendar',
      description: '按农历年查询每月、闰月的主题宫位及月干四化',
      parameters: {
        type: 'object',
        properties: { person, topic: topicArg, year: { type: 'integer' } },
        required: ['topic', 'year'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'similar_charts',
      description: '查本命同主题的公开摘要及结构相似盘，不能视为当事人经历',
      parameters: { type: 'object', properties: { person, topic: topicArg }, required: ['topic'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'timeline',
      description: '查询连续1到20个农历年的大限、小限、太岁及主题信号',
      parameters: {
        type: 'object',
        properties: {
          person,
          topic: topicArg,
          year: { type: 'integer' },
          count: { type: 'integer', minimum: 1, maximum: 20 },
        },
        required: ['topic', 'year', 'count'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'perspectives',
      description: '对照三合、飞星与钦天四化要点',
      parameters: { type: 'object', properties: { person, topic: topicArg }, required: ['topic'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_period',
      description: '查询单盘指定年度和主题，支持多次调用比较不同年份',
      parameters: {
        type: 'object',
        properties: {
          person,
          year: { type: 'integer' },
          topic: { type: 'string', enum: Object.keys(TOPIC_LABEL) },
          view: { type: 'string', enum: ['mingpan', 'daxian', 'liunian'] },
        },
        required: ['year', 'topic', 'view'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_classics',
      description: '按星曜或术语检索古籍原文',
      parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    },
  },
];

async function lookup(
  charts: ZiweiChart[],
  name: string,
  input: {
    query?: string;
    person?: string;
    year: number;
    count: number;
    view: Selection['view'];
    topic: TopicKey;
  },
  citations: Set<string>,
) {
  if (name === 'search_classics' && typeof input.query === 'string' && input.query.length <= 24)
    return searchClassics(input.query, 4).map((x) => {
      citations.add(x.paragraphId);
      return [x.bookTitle, x.chapterTitle, x.paragraphId, x.snippet.replace(/<\/?mark>/g, '')];
    });
  const chart = charts[input.person === '乙' ? 1 : 0];
  if (
    !chart ||
    (charts.length > 1 && input.person !== '甲' && input.person !== '乙') ||
    typeof input.topic !== 'string' ||
    !Object.hasOwn(TOPIC_LABEL, input.topic)
  )
    return '请核对主题与甲乙方';
  if (
    name === 'annual_calendar' &&
    Number.isInteger(input.year) &&
    input.year >= chart.lunarInfo.lunarYear &&
    input.year < chart.lunarInfo.lunarYear + 120
  )
    return annualCalendar(chart, input.topic, input.year);
  if (name === 'similar_charts')
    return (await examples(chart, recordKey(chart), input.topic)) ?? '本站未建立对应分片索引';
  if (name === 'perspectives') return perspectives(chart, input.topic);
  if (
    name === 'timeline' &&
    Number.isInteger(input.year) &&
    Number.isInteger(input.count) &&
    input.count >= 1 &&
    input.count <= 20 &&
    input.year >= chart.lunarInfo.lunarYear &&
    input.year + input.count <= chart.lunarInfo.lunarYear + 120
  )
    return timeline(chart, input.topic, input.year, input.count);

  if (name === 'read_period') {
    const { year, topic, view } = input;
    const { title, lines, source, text, overlay } = await report(chart, { year, topic, view });
    return { title, lines, source, text, overlay };
  }
  return '工具参数无效';
}

function streamAI(
  request: Request,
  context: unknown,
  history: Msg[],
  charts: ZiweiChart[],
  focus: TopicKey = 'overview',
  selected?: number,
  review = false,
) {
  const citations = new Set<string>();
  const { ZIWEI_LLM_BASE_URL: base, ZIWEI_LLM_API_KEY: key, ZIWEI_LLM_MODEL: model } = process.env;
  if (!base || !model)
    return Response.json({ error: '请先在服务端配置模型地址和模型名' }, { status: 503 });
  const plan = charts.map((c) =>
    questionPlan(
      c,
      history.at(-1)!.content,
      focus,
      selected ?? c.lunarInfo.lunarYear + c.currentAge - 1,
    ),
  );
  const messages: unknown[] = [
    {
      role: 'system',
      content: instructions + '\n排盘资料：' + JSON.stringify({ context, 自动查阅: plan }),
    },
    ...history,
  ];
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal, AbortSignal.timeout(180000)]);
  return new Response(
    new ReadableStream({
      async start(out) {
        try {
          const trace = (label: string) =>
            out.enqueue(
              encoder.encode('data: ' + JSON.stringify({ delta: { text: '' }, trace: label }) + '\n\n'),
            );
          for (const [i, p] of plan.entries())
            for (const r of p.records)
              trace((charts.length > 1 ? (i ? '乙 · ' : '甲 · ') : '') + p.topic + ' · ' + r.name);
          for (let round = 0; round <= 3; round++) {
            const enable = process.env.ZIWEI_TOOLS === '1' && round < 3;
            const response = await fetch(base.replace(/\/+$/, '') + '/chat/completions', {
              method: 'POST',
              signal,
              redirect: 'error',
              headers: {
                'Content-Type': 'application/json',
                ...(key ? { Authorization: 'Bearer ' + key } : {}),
              },
              body: JSON.stringify({
                model,
                stream: true,
                messages,
                tools: enable ? tools : undefined,
              }),
            });
            if (!response.ok || !response.body) {
              out.enqueue(
                delta('模型请求失败（HTTP ' + response.status + '），请检查网关、密钥与模型权限。'),
              );
              break;
            }
            const calls = new Map<
              number,
              { id: string; type: string; function: { name: string; arguments: string } }
            >();
            let content = '';
            for await (const chunk of events(response.body)) {
              if (chunk.error) throw Error('upstream error');
              const choice = chunk.choices?.[0];
              const part = choice?.delta;
              if (part?.content) {
                content += part.content;
                out.enqueue(delta(part.content));
              }
              if (choice?.finish_reason === 'length') out.enqueue(delta('\n（已达到模型输出上限）'));
              for (const item of part?.tool_calls ?? []) {
                const call = calls.get(item.index) ?? {
                  id: '',
                  type: 'function',
                  function: { name: '', arguments: '' },
                };
                call.id += item.id ?? '';
                call.function.name += item.function?.name ?? '';
                call.function.arguments += item.function?.arguments ?? '';
                calls.set(item.index, call);
              }
            }
            if (!calls.size) {
              if (!content) throw Error('empty');
              const issues = verifyAnswer(content, charts, citations);
              if (issues.length) out.enqueue(delta('\n\n**【盘面核对提醒】**\n' + issues.join('。\n')));

              if (review && process.env.ZIWEI_REVIEW_MODEL) {
                trace('交叉复核');
                try {
                  const check = await fetch(base.replace(/\/+$/, '') + '/chat/completions', {
                    method: 'POST',
                    signal,
                    redirect: 'error',
                    headers: {
                      'Content-Type': 'application/json',
                      ...(key ? { Authorization: 'Bearer ' + key } : {}),
                    },
                    body: JSON.stringify({
                      model: process.env.ZIWEI_REVIEW_MODEL,
                      stream: false,
                      messages: [
                        ...messages,
                        { role: 'assistant', content },
                        {
                          role: 'user',
                          content:
                            '请独立复核上述解读。仅列出可从资料核实的事实偏差、年份混淆和无依据推论。如没有可确认的错误请简短说明，不要重新解盘。',
                        },
                      ],
                    }),
                  });
                  if (!check.ok) throw Error();
                  const note = (await check.json()).choices?.[0]?.message?.content;
                  if (typeof note !== 'string' || !note.trim()) throw Error();
                  out.enqueue(delta('\n\n**【第二模型复核】**\n' + note));
                } catch {
                  if (!abort.signal.aborted) out.enqueue(delta('\n复核模型暂不可用，已保留原回答。'));
                }
              }
              break;
            }
            if (!enable || calls.size > 6) throw Error('tool limit');
            messages.push({
              role: 'assistant',
              content: content || null,
              tool_calls: [...calls.values()],
            });
            for (const call of calls.values()) {
              let result;
              try {
                const args = JSON.parse(call.function.arguments);
                result = await lookup(charts, call.function.name, args, citations);
                const label = (
                  {
                    read_period: '运限',
                    timeline: '时间轴',
                    annual_calendar: '月历',
                    similar_charts: '相似盘',
                    perspectives: '流派对照',
                    search_classics: '古籍',
                  } as Record<string, string>
                )[call.function.name];
                if (label) {
                  const trace =
                    label +
                    (args.person === '乙'
                      ? ' · 乙'
                      : charts.length === 2 && args.person === '甲'
                        ? ' · 甲'
                        : '') +
                    (Number.isInteger(args.year) ? ' · ' + args.year + ' 年' : '') +
                    (typeof result === 'string' ? ' · 未命中' : '');
                  out.enqueue(
                    encoder.encode('data: ' + JSON.stringify({ delta: { text: '' }, trace }) + '\n\n'),
                  );
                }
              } catch {
                result = '未查到，请检查输入年份或主题';
              }
              messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
            }
          }
        } catch {
          if (!abort.signal.aborted) out.enqueue(delta('\n模型响应中断或格式异常，请重试。'));
        } finally {
          if (!abort.signal.aborted) {
            out.enqueue(end);
            out.close();
          }
        }
      },
      cancel() {
        abort.abort();
      },
    }),
    { headers },
  );
}

export async function handle(req: Request, mode: 'reading' | 'interpret' | 'heming') {
  try {
    if (!req.headers.get('content-type')?.includes('application/json'))
      throw new InvalidInput('需要 JSON 请求');
    if (Number(req.headers.get('content-length')) > 512000) throw new InvalidInput('请求过长');
    const raw = await req.text();
    if (raw.length > 160000) throw new InvalidInput('请求过长，请清空对话后再试');
    const input = JSON.parse(raw);
    if (!input) throw new InvalidInput('缺少参数');
    if (mode === 'heming') {
      const a = chartOf(input.chartA?.birthInfo),
        b = chartOf(input.chartB?.birthInfo);
      const summary = compare(a, b);
      if (!input.question) return new Response(new Blob([delta(summary), end]).stream(), { headers });
      if (typeof input.question !== 'string' || input.question.length > 3000)
        throw new InvalidInput('问题过长');
      return streamAI(
        req,
        { 甲: facts(a), 乙: facts(b), 对照: summary },
        [{ role: 'user', content: input.question }],
        [a, b],
      );
    }
    const chart = chartOf(input.birthInfo ?? input.chart?.birthInfo);
    const s: Selection = input.selection ?? {
      topic: 'overview',
      view: 'mingpan',
      year: chart.lunarInfo.lunarYear + chart.currentAge - 1,
    };
    const reading = await report(chart, s);
    if (mode === 'reading')
      return Response.json(
        {
          ...reading,
          webImport: !!process.env.ZIWEI_PASSWORD && process.env.ZIWEI_WEB_IMPORT === '1',
          review: !!process.env.ZIWEI_REVIEW_MODEL,
          ai: !!(process.env.ZIWEI_LLM_BASE_URL && process.env.ZIWEI_LLM_MODEL),
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    const h: Msg[] = input.messages;
    if (
      !Array.isArray(h) ||
      h.at(-1)?.role !== 'user' ||
      h.some((m) => !['user', 'assistant'].includes(m?.role) || typeof m.content !== 'string')
    )
      throw new InvalidInput('消息格式无效');
    return streamAI(
      req,
      {
        ...facts(chart),
        阅读: {
          ...reading,
          examples: undefined,
          key: undefined,
          研究: reading.local.research,
          local: reading.imported ? reading.local.text : undefined,
        },
        焦点: String(s.focus ?? '').slice(0, 60),
        日期: s.date,
        时支: s.hour,
      },
      h.slice(-10).map(({ role, content }) => ({ role, content: content.slice(0, 6000) })),
      [chart],
      s.topic,
      s.year,
      input.review === true,
    );
  } catch (e) {
    if (e instanceof InvalidInput || e instanceof SyntaxError)
      return Response.json(
        { error: e instanceof InvalidInput ? e.message : '无效 JSON' },
        { status: 400 },
      );
    console.error('reading failed', (e as Error).name);
    return Response.json({ error: '读取失败，请检查数据版本及目录权限' }, { status: 500 });
  }
}
