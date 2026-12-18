import assert from 'node:assert/strict';
import { seal, openArchive } from '../../lib/ziwei/archive';
import { searchClassics } from '../../lib/classics';
import { simplified } from '../../lib/ziwei/script';
async function run() {
  const key = 'ziwei:study:1984-2-2-0-male-candidate-prev-month@%E7%94%B2';
  const rows = {
    [key + ':notes']: JSON.stringify([{ title: '檢查', at: '2026', text: '测试记录' }]),
    [key + ':context']: '仅供本人参考',
  };
  const password = '回归测试专用-口令';
  const file = await seal(rows, password);
  assert.deepEqual(await openArchive(file, password), rows);
  await assert.rejects(openArchive(file, 'incorrect'));
  const modified = new Uint8Array(await file.arrayBuffer());
  modified[modified.length - 1] ^= 1;
  await assert.rejects(openArchive(new Blob([modified]), password));
  const invalid: Record<string, string>[] = [
    { other: 'unrelated' },
    { [key + ':events']: '[{}]' },
    { ziwei_history: '[{}]' },
  ];
  for (const wrong of invalid) {
    const bad = await seal(wrong, password);
    await assert.rejects(openArchive(bad, password));
  }
  assert.equal(simplified('風雲際會'), '风云际会');
  const hits = searchClassics('命宫');
  assert.ok(hits.length);
  assert.deepEqual(searchClassics('命宮'), hits);
  console.log('档案加密、防篡改与古籍简繁检索通过');
}
void run();
