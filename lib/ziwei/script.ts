import { Converter } from 'opencc-js/t2cn';
let convert: ReturnType<typeof Converter>;
export function simplified(text: string) {
  convert ??= Converter({ from: 'tw', to: 'cn' });
  return convert(text);
}
