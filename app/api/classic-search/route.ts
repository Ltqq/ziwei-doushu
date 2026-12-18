import { searchClassics, getParagraphById } from '@/lib/classics';
import { TOPIC_LABEL, type TopicKey } from '@/lib/ziwei/db-analysis';
import { rankedClassics } from '@/lib/reading/retrieve';
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const q = params.get('q')?.trim();
  if (!q || q.length > 24) return Response.json([], { status: 400 });
  if (params.get('mode') === 'dense') {
    const topic = params.get('topic');
    if (topic !== null && !Object.hasOwn(TOPIC_LABEL, topic))
      return Response.json({ error: '未知主题' }, { status: 400 });
    const base = process.env.ZIWEI_DENSE_URL;
    if (!base) return Response.json({ error: '未启用本地向量索引' }, { status: 503 });
    try {
      const res = await fetch(new URL('/search', base), {
        method: 'POST',
        redirect: 'error',
        body: JSON.stringify({ query: q, topic }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw Error();
      const data: {
        books: { id: string; text: string }[];
        summaries: { topic: TopicKey; text: string; uses: number }[];
      } = await res.json();
      const hits = data.books.map(({ id, text }) => {
        const ref = getParagraphById(id);
        if (!ref || ref.paragraph.text !== text) throw Error();
        return {
          title: '《' + ref.book.title + '》' + id,
          href: '/library/' + ref.book.slug + '/' + ref.chapterIdx + '#' + id,
          excerpt: text,
        };
      });
      return Response.json([
        ...hits,
        ...data.summaries.map((row) => ({
          title: '公开摘要 · ' + TOPIC_LABEL[row.topic] + ' · 复用 ' + row.uses + ' 次',
          excerpt: row.text,
        })),
      ]);
    } catch {
      return Response.json(
        { error: '索引不可用或段落已变更，请检查本地服务并重建索引' },
        { status: 503 },
      );
    }
  }
  return Response.json(
    (params.get('mode') === 'related' ? await rankedClassics(q, 8) : searchClassics(q, 8)).map((x) => {
      const source = getParagraphById(x.paragraphId)!;
      return {
        href: '/library/' + x.bookSlug + '/' + source.chapterIdx + '#' + x.paragraphId,
        title: '《' + x.bookTitle + '》' + x.chapterTitle + ' · ' + x.paragraphId,
        excerpt: x.snippet.replace(/<\/?mark>/g, ''),
      };
    }),
  );
}
