// Independent arithmetic check on a normalized lunar slot. No solar conversion or iztro.
export const houses = '命宫 兄弟 夫妻 子女 财帛 疾厄 迁移 仆役 官禄 田宅 福德 父母'.split(' ');
export const majors = '紫微 天机 太阳 武曲 天同 廉贞 天府 太阴 贪狼 巨门 天相 天梁 七杀 破军'.split(' ');
const mod = (x: number) => ((x % 12) + 12) % 12;
export function lunarCore(stem: number, month: number, day: number, hour: number) {
  const ming = mod(month + 1 - hour),
    shen = mod(month + 1 + hour);
  const palaceStem = ((stem % 5) * 2 + 2 + mod(ming - 2)) % 10;
  const element = (Math.floor(palaceStem / 2) + Math.floor((ming % 6) / 2) + 1) % 5;
  const size = [3, 4, 2, 6, 5][element];
  const wxj = ['木三局', '金四局', '水二局', '火六局', '土五局'][element];
  const steps = Math.ceil(day / size),
    pad = steps * size - day;
  const zi = mod(1 + steps + (pad % 2 ? -pad : pad));
  const signature = Array<number>(12).fill(0);
  const positions = [0, -1, -3, -4, -5, -8]
    .map((n) => zi + n)
    .concat([0, 1, 2, 3, 4, 5, 6, 10].map((n) => 4 - zi + n));
  positions.forEach((branch, i) => (signature[mod(ming - branch)] |= 1 << i));
  return { ming, shen, wxj, signature };
}
