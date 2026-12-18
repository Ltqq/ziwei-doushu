import 'server-only';
import { ALL_BOOKS, searchClassics, type SearchHit } from '../classics';

// Chinese bigrams give an offline ranking even without a tokenizer or external provider.
function grams(s: string) {
  const tokens = Array.from(s.matchAll(/(?=([\u3400-\u9fff]{2}))/g), (m) => m[1]);
  return new Set(tokens.length ? tokens : [s]);
}
function overlap(a: Set<string>, b: Set<string>) {
  let hits = 0;
  for (const g of a) if (b.has(g)) hits++;
  return hits / Math.sqrt(a.size * b.size);
}

async function request(kind: 'EMBED' | 'RERANK', body: unknown) {
  const base = process.env['ZIWEI_' + kind + '_BASE_URL']!;
  const key = process.env['ZIWEI_' + kind + '_API_KEY'];
  const res = await fetch(base.replace(/\/$/, '') + (kind === 'EMBED' ? '/embeddings' : '/rerank'), {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error('search upstream');
  return res.json();
}
export async function similarity(query: string, docs: string[]) {
  const q = grams(query);
  const lexical = docs.map((d) => overlap(q, grams(d)));
  if (!docs.length) return [];
  let scores = lexical;
  if (process.env.ZIWEI_EMBED_BASE_URL && process.env.ZIWEI_EMBED_MODEL) {
    try {
      const response = await request('EMBED', {
        model: process.env.ZIWEI_EMBED_MODEL,
        input: [query, ...docs],
      });
      const vectors: number[][] = [];
      for (const row of response.data) vectors[row.index] = row.embedding;
      const [v, ...others] = vectors;
      const norm = (x: number[]) => Math.sqrt(x.reduce((s, t) => s + t * t, 0));
      scores = lexical.map((x, i) => {
        const w = others[i];
        const cos = v.reduce((s, t, j) => s + t * w[j], 0) / (norm(v) * norm(w));
        return Number.isFinite(cos) ? 0.25 * x + 0.75 * cos : x;
      });
    } catch {
      /* Keep lexical scores if the optional provider is offline. */
    }
  }
  if (process.env.ZIWEI_RERANK_BASE_URL && process.env.ZIWEI_RERANK_MODEL) {
    try {
      const response = await request('RERANK', {
        model: process.env.ZIWEI_RERANK_MODEL,
        query,
        documents: docs,
        top_n: docs.length,
      });
      for (const r of response.results)
        if (
          Number.isInteger(r.index) &&
          r.index >= 0 &&
          r.index < docs.length &&
          Number.isFinite(r.relevance_score)
        )
          scores[r.index] = (scores[r.index] + r.relevance_score) / 2;
    } catch {
      /* Keep the first ranking. */
    }
  }
  return scores;
}
export async function rankedClassics(query: string, limit: number) {
  const variants = [
    query,
    ...[
      '事业|工作|升职|官禄',
      '婚姻|伴侣|夫妻',
      '财富|财运|财帛',
      '搬家|房产|田宅',
      '出门|外地|迁移',
      '朋友|交友|仆役',
      '压力|休息|福德',
    ].flatMap((s) => (s.split('|').some((t) => query.includes(t)) ? [s.split('|').at(-1)!] : [])),
  ];
  const terms = [...new Set([...variants, ...grams(query)])].slice(0, 10);
  const unique = new Map<string, SearchHit>();
  for (const term of terms)
    for (const row of searchClassics(term, 200)) {
      if (!unique.has(row.paragraphId)) unique.set(row.paragraphId, row);
    }
  const rows = [...unique.values()];
  const pool = ALL_BOOKS.flatMap((book) => rows.filter((x) => x.bookSlug === book.slug).slice(0, 8));
  const scores = await similarity(
    query,
    pool.map((x) => x.snippet.replace(/<\/?mark>/g, '')),
  );
  const ordered = pool
    .map((row, i) => ({ row, score: scores[i] + Number(row.text.includes(query)) }))
    .sort((a, b) => b.score - a.score);
  const best = ALL_BOOKS.flatMap((book) =>
    ordered.filter((x) => x.row.bookSlug === book.slug).slice(0, 1),
  );
  return [...new Set([...best, ...ordered])].slice(0, limit).map((x) => x.row);
}
