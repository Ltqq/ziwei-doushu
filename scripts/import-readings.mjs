// 每个参数是一个排盘页给出的公开盘键，不接收姓名或原始生日。
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { gzipSync } from 'node:zlib';

const root = process.env.ZIWEI_DATA_DIR || './data';
const base = 'https://github.com/Renhuai123/ziwei-doushu/releases/download/final-edition/';
const keys = new Set(process.argv.slice(2));
const locations = keys.delete('--locations');
if (
  (!keys.size && !locations) ||
  [...keys].some(
    (k) => !/^[0-5]\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|30)-([0-9]|1[01])-(male|female)$/.test(k),
  )
) {
  throw Error('用法：node scripts/import-readings.mjs 00-01-01-0-male [其他盘键...]');
}
await mkdir(root, { recursive: true });

async function asset(name, hash) {
  const path = join(root, name);
  const temp = path + '.' + process.pid;
  let source = path;
  try {
    const digest = createHash('sha256');
    try {
      for await (const chunk of createReadStream(path)) digest.update(chunk);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      console.log('下载', name);
      const response = await fetch(base + name);
      if (!response.ok) throw Error('下载失败 ' + response.status);
      source = temp;
      await pipeline(
        response.body,
        async function* (chunks) {
          for await (const chunk of chunks) {
            digest.update(chunk);
            yield chunk;
          }
        },
        createWriteStream(temp),
      );
    }
    if (digest.digest('hex') !== hash) throw Error(name + ' 校验失败，请移除损坏文件并重试');
    if (source === temp) await rename(temp, path);
    return realpath(path);
  } finally {
    await rm(temp, { force: true });
  }
}

const manifest = JSON.parse(
  await readFile(
    await asset('MANIFEST.json', 'ee6b26647853886431531c3ef3b80e824b1e7cebf3ce298fa34fcd12b6d3e7dd'),
    'utf8',
  ),
);
if (locations) {
  const assetInfo = manifest.upfrontAssets.find((a) => a.role === 'true-solar-time');
  const file = await asset(assetInfo.file, assetInfo.sha256);
  const rows = execFileSync('zstd', ['-dc', '--long=27', file], {
    maxBuffer: 32 * 1024 * 1024,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
    .filter((row) => row.type === 'location')
    .map(({ country, region, city, cityEn, lon, utcOffsetMin }) => ({
      region: [country, region].filter(Boolean).join(' · '),
      city: [city, cityEn].filter(Boolean).join(' '),
      lon,
      utcOffsetMin,
    }));
  await writeFile(join(root, 'locations.json'), JSON.stringify(rows));
  console.log('已导入地点', rows.length);
}
for (const id of new Set([...keys].map((k) => Number(k.slice(0, 2))))) {
  const shard = manifest.shards.find((s) => s.jz === id);
  const path = await asset(shard.file, shard.sha256);
  const wanted = new Set([...keys].filter((k) => Number(k.slice(0, 2)) === id));
  const proc = spawn('zstd', ['-q', '-dc', '--long=27', path], { stdio: ['ignore', 'pipe', 'inherit'] });
  const done = new Promise((resolve) => {
    proc.once('error', (e) => resolve(e.message));
    proc.once('close', (code) => resolve(code));
  });
  // 每行约 4.5 MB。只解析目标行，避免将 39 GB 分片解压到磁盘。
  let parts = [];
  try {
    scan: for await (const chunk of proc.stdout) {
      let start = 0;
      for (let end; (end = chunk.indexOf(10, start)) !== -1; start = end + 1) {
        parts.push(chunk.subarray(start, end));
        const head = Buffer.concat(parts, 100).toString();
        const key = /^\{"k":"([^"]+)"/.exec(head)?.[1];
        if (wanted.has(key)) {
          const row = Buffer.concat(parts);
          const d = JSON.parse(row);
          if (
            d.k !== key ||
            d.engine !== 'ouranic-v3.2' ||
            d.liunian.length !== 120 ||
            d.daxian.length !== 12
          )
            throw Error('分片格式不匹配');
          const dest = join(root, key + '.json.gz');
          await writeFile(dest + '.' + process.pid, gzipSync(row));
          await rename(dest + '.' + process.pid, dest);
          console.log('已导入', key);
          wanted.delete(key);
          if (!wanted.size) {
            proc.kill();
            break scan;
          }
        }
        parts = [];
      }
      if (start < chunk.length) parts.push(chunk.subarray(start));
    }
  } finally {
    proc.kill();
  }
  const code = await done;
  if (wanted.size) throw Error('未导入 ' + [...wanted] + '，zstd 状态：' + code);
}
