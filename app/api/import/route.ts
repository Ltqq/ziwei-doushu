import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chartOf, recordKey } from '@/lib/reading/report';

export const runtime = 'nodejs';
let importing = false;

export async function POST(request: Request) {
  // 私人实例使用 proxy.ts 校验站点密码。未启用认证时只允许命令行导入。
  if (!process.env.ZIWEI_PASSWORD || process.env.ZIWEI_WEB_IMPORT !== '1')
    return Response.json({ error: '未启用网页导入' }, { status: 403 });
  if (!request.headers.get('content-type')?.includes('application/json'))
    return Response.json({ error: '需要 JSON 请求' }, { status: 415 });
  let key: string;
  try {
    key = recordKey(chartOf((await request.json()).birthInfo));
  } catch {
    return Response.json({ error: '出生资料无效' }, { status: 400 });
  }
  if (importing) return Response.json({ error: '正在导入其他命盘，请稍后重试' }, { status: 409 });
  importing = true;
  try {
    await promisify(execFile)(process.execPath, ['scripts/import-readings.mjs', key], {
      timeout: 1800000,
    });
    return Response.json({ key });
  } catch {
    return Response.json(
      { error: '导入失败，请用命令行检查 GitHub 连接、磁盘空间与 zstd' },
      { status: 500 },
    );
  } finally {
    importing = false;
  }
}
