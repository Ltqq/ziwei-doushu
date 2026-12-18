// 将 Next 独立运行目录与浏览器资源、导入工具和许可放在一起。
import { cp, mkdir, copyFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
const root = '.next/standalone';
await access(join(root, 'server.js'));
await mkdir(join(root, 'scripts'), { recursive: true });
for (const path of [
  'public',
  '.next/static',
  'scripts/import-readings.mjs',
  'LICENSE',
  'DATASET-LICENSE',
  '.env.example',
  'docs/self-host.md',
]) {
  await cp(path, join(root, path), { recursive: true });
}
await copyFile('lib/reading/rules/LICENSE', join(root, 'LICENSE-ziwei-research'));
for (const p of ['LICENSE', 'LICENSES', 'THIRD_PARTY_LICENSES.md']) {
  await cp('node_modules/opencc-js/' + p, join(root, 'licenses/opencc-js', p), { recursive: true });
}
await writeFile(
  join(root, 'start.cjs'),
  `process.chdir(__dirname);
if(require('node:fs').existsSync('.env'))process.loadEnvFile('.env');
process.env.HOSTNAME=process.env.ZIWEI_BIND || '127.0.0.1';
require('./server.js');
`,
);
console.log('启动命令  node .next/standalone/start.cjs');
