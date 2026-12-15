import { handle } from '@/lib/reading/api';
export const runtime = 'nodejs';
export function POST(request: Request) {
  return handle(request, 'interpret');
}
