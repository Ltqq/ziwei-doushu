import {
  SCHOOL_SIHUA_GENG_VARIANTS,
  SCHOOL_STAR_ID_TO_NAME,
  type BrightnessSchool,
} from './school-data';
import type { BirthInfo } from './types';
export const brightnessTables: BrightnessSchool[] = ['QS', 'XD1', 'XD2', 'ZZ'];
export type Geng = keyof typeof SCHOOL_SIHUA_GENG_VARIANTS;
export type Profile = { brightnessSchool?: BrightnessSchool; geng?: Geng };
export function gengStars(key: Geng) {
  return SCHOOL_SIHUA_GENG_VARIANTS[key].slice(1).map((id) => SCHOOL_STAR_ID_TO_NAME[id]);
}
export function profileLabel(b: Profile) {
  return (
    '亮度 ' + (b.brightnessSchool ?? 'QS') + ' · 庚干禄权科忌 ' + gengStars(b.geng ?? 'GYWYT').join('、')
  );
}
export function corpusCompatible(b: BirthInfo) {
  return (
    (b.leapMonthPolicy ?? 'split') === 'split' &&
    (b.geng ?? 'GYWYT') === 'GYWYT' &&
    (b.brightnessSchool ?? 'QS') === 'QS'
  );
}
