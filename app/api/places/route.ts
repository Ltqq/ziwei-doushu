import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';
type Place = { region: string; city: string; lon: number; utcOffsetMin: number };
let locations: Place[] | undefined;

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get('q')?.trim().toLowerCase();
  if (!q || q.length > 80) return Response.json([]);
  try {
    locations ??= JSON.parse(
      await readFile(join(process.env.ZIWEI_DATA_DIR || './data', 'locations.json'), 'utf8'),
    ) as Place[];
    const found = locations.filter((row) => row.city.toLowerCase().includes(q));
    found.sort((a, b) => a.city.toLowerCase().indexOf(q) - b.city.toLowerCase().indexOf(q));
    return Response.json(found.slice(0, 12));
  } catch {
    return Response.json([], { status: 503 });
  }
}
