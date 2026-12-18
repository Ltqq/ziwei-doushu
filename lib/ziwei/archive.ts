import type { HistoryEntry } from './history';
import { formToBirthInfo } from './share';
import { generateChart } from './algorithm';
import { TOPIC_LABEL } from './db-analysis';

const pattern =
  /^ziwei:study:\d{4}-\d{1,2}-\d{1,2}-\d{1,2}-(?:fe)?male(?:-candidate)?(?:-(?:prev|origin|next)-month)?(?:@[^:]*)?:(events|notes|context)$/;
const encoder = new TextEncoder();
const magic = encoder.encode('ZIWEI-01');
export type Archive = Record<string, string>;
export function collect(store: Storage) {
  const result: Archive = {};
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i)!;
    if (k === 'ziwei_history' || pattern.test(k)) result[k] = store.getItem(k)!;
  }
  return result;
}
async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>) {
  const secret = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    secret,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function seal(rows: Archive, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await keyFor(password, salt),
    encoder.encode(JSON.stringify(rows)),
  );
  return new Blob([magic, salt, iv, data], { type: 'application/octet-stream' });
}
export async function openArchive(file: Blob, password: string) {
  if (file.size > 32 * 1024 * 1024) throw Error();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!magic.every((v, i) => bytes[i] === v)) throw Error();
  const data = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(24, 36) },
    await keyFor(password, bytes.slice(8, 24)),
    bytes.slice(36),
  );
  const rows: Archive = JSON.parse(new TextDecoder().decode(data));
  for (const [k, v] of Object.entries(rows)) {
    const type = pattern.exec(k)?.[1];
    if (typeof v !== 'string' || (!type && k !== 'ziwei_history')) throw Error();
    if (type === 'context') continue;
    const items = JSON.parse(v);
    if (!Array.isArray(items) || (k === 'ziwei_history' && items.length > 10)) throw Error();
    for (const item of items) {
      if (type === 'notes') {
        if (![item.title, item.at, item.text].every((x) => typeof x === 'string')) throw Error();
      } else if (type === 'events') {
        if (
          !Number.isInteger(item.year) ||
          !Number.isInteger(item.endYear ?? item.year) ||
          (item.endYear ?? item.year) < item.year ||
          (item.endYear ?? item.year) - item.year >= 120 ||
          !Object.hasOwn(TOPIC_LABEL, item.topic) ||
          typeof item.note !== 'string' ||
          ![1, 2, 3].includes(item.weight ?? 1)
        )
          throw Error();
      } else {
        const { id, label, form }: HistoryEntry = item;
        if (
          typeof id !== 'string' ||
          typeof label !== 'string' ||
          ![
            form.name,
            form.year,
            form.month,
            form.day,
            form.clockHour,
            form.clockMinute,
            form.province,
            form.city,
          ].every((x) => typeof x === 'string')
        )
          throw Error();
        generateChart(formToBirthInfo(form));
      }
    }
  }
  return rows;
}
export function restore(store: Storage, rows: Archive) {
  const prev = collect(store);
  const changes: Archive = {};
  let skipped = 0;
  for (const [k, v] of Object.entries(rows)) {
    if (prev[k] === undefined) changes[k] = v;
    else if (k === 'ziwei_history') {
      const current: HistoryEntry[] = JSON.parse(prev[k]);
      const extra: HistoryEntry[] = JSON.parse(v);
      for (const h of extra) {
        if (current.some((x) => x.id === h.id || JSON.stringify(x.form) === JSON.stringify(h.form)))
          continue;
        if (current.length === 10) skipped++;
        else current.push(h);
      }
      changes[k] = JSON.stringify(current);
    } else if (k.endsWith(':context')) {
      if (v !== prev[k]) skipped++;
    } else {
      const items = [...JSON.parse(prev[k]), ...JSON.parse(v)];
      changes[k] = JSON.stringify([...new Map(items.map((x) => [JSON.stringify(x), x])).values()]);
    }
  }
  const written: string[] = [];
  try {
    for (const [k, v] of Object.entries(changes)) {
      store.setItem(k, v);
      written.push(k);
    }
  } catch (e) {
    for (const k of written.reverse())
      if (prev[k] === undefined) store.removeItem(k);
      else store.setItem(k, prev[k]);
    throw e;
  }
  return skipped;
}
