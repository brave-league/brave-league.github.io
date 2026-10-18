// 커리어 세이브를 새로 만드는 곳. 지금은 빈 파티로 시작하고, 스타터 지급은 다음 단계에서 붙인다.

import type { CareerSaveV1 } from '../shared/types';
import { nowIso } from './save';

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // 아주 오래된 환경을 위한 대체 ID. 저장 안에서만 유일하면 된다.
  return `save-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface CreateCareerOptions {
  playerName: string;
  now?: Date;
}

/** 새 게임 세이브. 플레이어 이름은 화면에서 이미 검증해 넘긴다. */
export function createCareer(options: CreateCareerOptions): CareerSaveV1 {
  const name = options.playerName.trim();
  if (name.length === 0) throw new Error('플레이어 이름을 입력해 주세요.');
  const at = (options.now ?? new Date()).toISOString();
  return {
    version: 1,
    saveId: newId(),
    createdAt: at,
    updatedAt: at,
    player: {
      name,
      money: 0,
      day: 1,
      season: 1,
      reputation: 0,
    },
    owned: [],
    party: [],
    boxes: [],
    league: {
      season: 1,
      week: 1,
      schedule: [],
      standings: {},
    },
    flags: {},
  };
}

/** 저장 직전에 항상 updatedAt을 새로 찍는다. */
export function withUpdatedAt(career: CareerSaveV1): CareerSaveV1 {
  return { ...career, updatedAt: nowIso() };
}
