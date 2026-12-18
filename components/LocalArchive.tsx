'use client';
import { useState } from 'react';
import { collect, seal, openArchive, restore, type Archive } from '@/lib/ziwei/archive';
export default function LocalArchive() {
  const [password, setPassword] = useState(''),
    [message, status] = useState(''),
    [busy, setBusy] = useState(false);
  const [pending, preview] = useState<Archive>();
  async function run(file?: File) {
    if (!crypto.subtle) return status('请在本机 localhost 或 HTTPS 下使用加密备份。');
    if (password.length < 8) return status('请使用至少 8 个字符的口令。');
    setBusy(true);
    preview(undefined);
    try {
      if (file) {
        const data = await openArchive(file, password);
        preview(data);
        status(
          '已解密，含 ' +
            JSON.parse(data.ziwei_history ?? '[]').length +
            ' 条出生资料，另有 ' +
            Object.keys(data).filter((k) => k !== 'ziwei_history').length +
            ' 组档案数据。',
        );
      } else {
        const rows = collect(localStorage);
        if (!Object.keys(rows).length) return status('尚无已保存的资料。');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(await seal(rows, password));
        a.download = '紫微个人备份-' + new Date().toISOString().slice(0, 10) + '.ziwei';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        status('已生成加密备份，请妥善保存文件和口令。');
      }
      setPassword('');
    } catch {
      status(file ? '口令错误或备份文件无效，未改动现有资料。' : '备份失败，请检查浏览器存储权限。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="my-4">
      <summary>整库加密备份与恢复</summary>
      <p>
        包含本浏览器保存的出生资料、事件、解读、已保存对话和个人背景。只有导出的文件加密，浏览器内仍为明文。口令丢失无法恢复。
      </p>
      <label>
        备份口令{' '}
        <input
          type="password"
          autoComplete="new-password"
          value={password}
          disabled={busy}
          onChange={(e) => {
            setPassword(e.target.value);
            preview(undefined);
          }}
        />
      </label>
      <nav>
        <button disabled={busy} onClick={() => run()}>
          下载加密备份
        </button>
        <label>
          读取加密备份{' '}
          <input
            type="file"
            accept=".ziwei"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void run(f);
            }}
          />
        </label>
      </nav>
      <p role="status">{message}</p>
      {pending && (
        <>
          <p>事件和解读合并去重。保留现有背景，最近命盘最多十条，超出部分跳过。</p>
          <nav>
            <button
              onClick={() => {
                try {
                  const n = restore(localStorage, pending);
                  window.dispatchEvent(new Event('history-updated'));
                  preview(undefined);
                  status('已恢复，跳过 ' + n + ' 条冲突或超限记录。');
                } catch {
                  status('写入失败，请检查可用空间。');
                }
              }}
            >
              确认合并
            </button>
            <button
              onClick={() => {
                preview(undefined);
                status('已取消');
              }}
            >
              取消
            </button>
          </nav>
        </>
      )}
    </details>
  );
}
