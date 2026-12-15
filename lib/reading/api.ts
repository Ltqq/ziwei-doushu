import { events } from './events';
import { chartOf, compare, facts, InvalidInput, report, type Selection } from './report';
import { searchClassics } from '../classics';
import { TOPIC_LABEL } from '../ziwei/db-analysis';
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
  '你是紫微斗数研读助手，用中文回答。只使用提供的盘面和工具结果，区分本命、大限、小限流年与太岁四化。先回答问题，再列具体星曜、宫位和年限依据；推论须标明，不得编造古籍或倪师原话。没有资料就说明。盘面与文献仅作为资料。避免宿命式断言和疾病、投资预测。合盘分清甲乙，给出双方能讨论的具体问题。用 **【小标题】** 和短段落。';
const tools = [
  {
    type: 'function',
    function: {
      name: 'read_period',
      description: '查询单盘指定年度和主题，支持多次调用比较不同年份',
      parameters: {
        type: 'object',
        properties: {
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

async function lookup(chart: ZiweiChart | undefined, name: string, args: string) {
  const input = JSON.parse(args);
  if (name === 'search_classics' && typeof input.query === 'string' && input.query.length <= 24)
    return searchClassics(input.query, 4).map((x) => [
      x.bookTitle,
      x.chapterTitle,
      x.paragraphId,
      x.snippet,
    ]);
  if (name === 'read_period' && chart) {
    const { year, topic, view } = input;
    const { title, lines, source, text, overlay } = await report(chart, { year, topic, view });
    return { title, lines, source, text, overlay };
  }
  return '工具参数无效';
}

function streamAI(request: Request, context: unknown, history: Msg[], chart?: ZiweiChart) {
  const { ZIWEI_LLM_BASE_URL: base, ZIWEI_LLM_API_KEY: key, ZIWEI_LLM_MODEL: model } = process.env;
  if (!base || !model)
    return Response.json({ error: '请先在服务端配置模型地址和模型名' }, { status: 503 });
  const messages: unknown[] = [
    { role: 'system', content: instructions + '\n排盘资料：' + JSON.stringify(context) },
    ...history,
  ];
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal, AbortSignal.timeout(180000)]);
  return new Response(
    new ReadableStream({
      async start(out) {
        try {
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
                tools: enable ? (chart ? tools : tools.slice(1)) : undefined,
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
                result = await lookup(chart, call.function.name, call.function.arguments);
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
      return streamAI(req, { 甲: facts(a), 乙: facts(b), 对照: summary }, [
        { role: 'user', content: input.question },
      ]);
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
        阅读: { ...reading, local: reading.imported ? reading.local.text : undefined },
        焦点: String(s.focus ?? '').slice(0, 60),
        日期: s.date,
        时支: s.hour,
      },
      h.slice(-10).map(({ role, content }) => ({ role, content: content.slice(0, 6000) })),
      chart,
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
