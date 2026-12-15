import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';

export function proxy(req: NextRequest) {
  const password = process.env.ZIWEI_PASSWORD;
  if (password) {
    const expected = Buffer.from('Basic ' + Buffer.from('ziwei:' + password).toString('base64'));
    const given = Buffer.from(req.headers.get('authorization') ?? '');
    if (given.length !== expected.length || !timingSafeEqual(given, expected))
      return new NextResponse('需要登录', {
        status: 401,
        headers: { 'WWW-Authenticate': 'Basic realm="Ziwei", charset="UTF-8"' },
      });
  }
  if (req.method === 'POST' && req.headers.get('sec-fetch-site') === 'cross-site')
    return new NextResponse(null, { status: 403 });
  return NextResponse.next();
}
