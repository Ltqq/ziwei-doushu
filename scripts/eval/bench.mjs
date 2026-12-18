// Run against a local private instance launched specifically for the test.
import assert from 'node:assert/strict';
const url = 'http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/reading';
async function sample(i) {
  const start = performance.now();
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      birthInfo: { year: 1984, month: 2, day: (i % 20) + 2, hour: i % 12, gender: 'male' },
      selection: { year: 2026, topic: 'career', view: 'mingpan' },
    }),
  });
  const data = await r.json();
  assert.equal(r.status, 200);
  assert.ok(data.text.length > 150);
  return performance.now() - start;
}
await sample(0);
const start = performance.now();
let i = 0,
  results = [];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (i < 60) {
      const n = i++;
      results.push(await sample(n));
    }
  }),
);
results.sort((a, b) => a - b);
console.log({
  completed: results.length,
  p50: results[29],
  p95: results[56],
  max: results.at(-1),
  rps: 60000 / (performance.now() - start),
});
