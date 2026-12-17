import { searchClassics, getParagraphById } from '@/lib/classics';
export function GET(request: Request) {
  const q = new URL(request.url).searchParams.get('q')?.trim();
  if (!q || q.length > 24) return Response.json([], { status: 400 });
  return Response.json(
    searchClassics(q, 8).map((x) => {
      const source = getParagraphById(x.paragraphId)!;
      return {
        href: '/library/' + x.bookSlug + '/' + source.chapterIdx + '#' + x.paragraphId,
        title: '《' + x.bookTitle + '》' + x.chapterTitle + ' · ' + x.paragraphId,
        excerpt: x.snippet.replace(/<\/?mark>/g, ''),
      };
    }),
  );
}
