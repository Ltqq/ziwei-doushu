import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
const { generateChart } = createRequire(import.meta.url)('../../lib/ziwei/algorithm.ts');
for await (const line of createInterface({ input: process.stdin })) {
  const { k, refSolar, h, g } = JSON.parse(line);
  if (!refSolar) {
    console.log(JSON.stringify({ k, chart: null }));
    continue;
  }
  const [year, month, day] = refSolar.split('-').map(Number);
  console.log(JSON.stringify({ k, chart: generateChart({ year, month, day, hour: h, gender: g }) }));
}
