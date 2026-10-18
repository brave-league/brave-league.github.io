// 개체의 성별. 원작과 같이 종별 성비로 뽑고, 성별에 따라 그림이 다른 포켓몬은 그 그림을 그린다.
// 성비 자료는 scripts/fetch-gender.mjs (npm run fetch-gender) 가 PokeAPI 에서 받아 채운 것을
// copy-assets.mjs 가 roster.json 의 genderRate 에 적어 둔다.
import type { RosterEntry } from '../assets/roster';

/** 수컷 / 암컷 / 무성. 무성은 성별이 없는 종이다 (뮤츠·메타몽처럼) */
export type Gender = 'male' | 'female' | 'none';

/** 성별을 화면에 적을 때 쓰는 기호 (무성은 아무것도 적지 않는다) */
export const GENDER_SYMBOLS: Record<Gender, string> = { male: '♂', female: '♀', none: '' };

/** 성별 이름 */
export const GENDER_LABELS: Record<Gender, string> = { male: '수컷', female: '암컷', none: '무성' };

/**
 * 종별 성비로 성별을 뽑는다.
 * @param rate 알에서 암컷이 나올 확률 (8분의 몇). -1 = 무성, 0 = 수컷만, 8 = 암컷만.
 *   자료가 없으면(null) 무성으로 본다 (뮤츠·메타몽처럼 성별이 없는 종과 같이 다룬다).
 */
export function rollGender(rate: number | null): Gender {
  if (rate === null || rate < 0) return 'none';
  if (rate === 0) return 'male';
  if (rate >= 8) return 'female';
  return Math.random() < rate / 8 ? 'female' : 'male';
}

/** 이 종이 가질 수 있는 성별 (무성인 종은 무성뿐, 수컷만·암컷만인 종은 그것 하나뿐이다) */
export function possibleGenders(rate: number | null): Gender[] {
  if (rate === null || rate < 0) return ['none'];
  const genders: Gender[] = [];
  if (rate < 8) genders.push('male');
  if (rate > 0) genders.push('female');
  return genders;
}

/** 성별을 골라 바꿀 수 있는지 (수컷·암컷 둘 다 될 수 있는 종) */
export function canSwitchGender(rate: number | null): boolean {
  return possibleGenders(rate).length > 1;
}

/** 성별을 바꿀 때 다음 성별 (수컷 ↔ 암컷). 바꿀 수 없는 종은 그대로 돌려준다. */
export function nextGender(rate: number | null, gender: Gender): Gender {
  const genders = possibleGenders(rate);
  if (genders.length <= 1) return genders[0];
  return genders[(genders.indexOf(gender) + 1) % genders.length];
}

/** 성비 설명 (예: '수컷 50% · 암컷 50%'). 화면에 마우스를 올렸을 때 보여 준다. */
export function genderRateText(rate: number | null): string {
  if (rate === null) return '성비 자료 없음';
  if (rate < 0) return '무성 (성별이 없는 종)';
  if (rate === 0) return '수컷만';
  if (rate >= 8) return '암컷만';
  const trim = (value: number) => (Number.isInteger(value) ? `${value}` : value.toFixed(1));
  return `수컷 ${trim(100 - (rate / 8) * 100)}% · 암컷 ${trim((rate / 8) * 100)}%`;
}

/** 이 성별에 맞는 그림(스프라이트·초상화)이 따로 있는지 — 게임이 그 그림을 골라 그린다 */
export function hasOwnArt(entry: RosterEntry, gender: Gender): boolean {
  return gender === 'female' && (entry.female !== null || entry.femaleShiny !== null);
}
