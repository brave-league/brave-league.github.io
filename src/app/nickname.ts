// 포켓몬 별명 (2026-10-29 사용자): 정보창 이름 옆 ✏ 로 언제든 무료로 짓고 바꾼다 (탐험·입원 중에도 — 이름만 바뀐다).
// - 최대 8글자 (배틀 HP 바·박스 칸·목장 말풍선에서 잘리지 않게). 앞뒤 공백·제어 문자는 지우고 가운데 공백은 하나로.
// - 비우거나 종 이름과 같게 지으면 별명이 없어진다 → 종 이름으로 보이고, 진화하면 새 종 이름이 나온다.
// - 개체 id 에 붙으므로 진화·폼 체인지·합체해도 그대로다 (합체 상대의 별명도 fusedWith 안에 그대로 남는다).
import type { RosterEntry } from '../assets/roster';
import type { CareerSaveV1 } from '../shared/types';
import { withUpdatedAt } from './career';

export const NICKNAME_MAX = 8;

/** 입력을 별명으로 다듬는다. 빈 값이면 null (= 별명 없음) */
export function cleanNickname(raw: string | null | undefined): string | null {
  const text = [...String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()];
  const cut = text.slice(0, NICKNAME_MAX).join('').trim();
  return cut ? cut : null;
}

/** 별명을 짓는다 (null·빈 값·종 이름과 같으면 별명을 지운다) */
export function setNickname(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
  monId: string,
  raw: string | null,
): CareerSaveV1 | null {
  const mon = career.owned.find((row) => row.id === monId);
  if (!mon) return null;
  const cleaned = cleanNickname(raw);
  const species = byKey.get(mon.speciesKey)?.ko;
  const nickname = cleaned && cleaned !== species ? cleaned : null;
  if ((mon.nickname ?? null) === nickname) return career;
  return withUpdatedAt({
    ...career,
    owned: career.owned.map((row) => {
      if (row.id !== monId) return row;
      const { nickname: _, ...rest } = row;
      return nickname ? { ...rest, nickname } : rest;
    }),
  });
}
