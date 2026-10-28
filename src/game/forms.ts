// 폼 체인지 (2026-10-28 사용자: 1단계 특성으로 배틀 중에 · 2단계 지닌 도구로 배틀 내내).
// 모습 자료는 scripts/copy-assets.mjs 가 만드는 data/forms.json ({ 원래 모습 key: [{ id, items, form }] }).
// - 지닌 도구로 정해지는 모습(자시안 녹슨검·기라티나 백금옥·아르세우스 플레이트·실버디 플레이트·게노세크트 카세트·오거폰 가면 등)은
//   팀을 만들 때(main.ts loadTeam) 그 모습으로 바꿔서 내보낸다 — 배틀 중에 바뀌지 않는다.
// - 특성이 바꾸는 모습(킬가르도·불비달마·약어리·메테노·지가르데·돌핀맨·메로엣타·따라큐·빙큐보·캐스퐁·체리꼬)은
//   그림을 미리 불러 두고(Pokemon.forms) 특성이 Pokemon.setForm 으로 갈아 끼운다 (src/game/abilities.ts).
// 그림이 없어 뺀 것(사용자 결정): 지우개굴닌자·가라르 불비달마 달마모드·모르페코 배고픈 모양(공격 모션 없음)·테라파고스(테라스탈 없음).
import type { RosterEntry } from '../assets/roster';
import type { Build } from './build';
import { PLATE_TYPES } from './items';
import type { MoveDef } from './moveParser';

export interface FormDef {
  /** 폼 id (데이터 id, 메테노 코어는 'miniorred' 꼴) */
  id: string;
  /** 이 도구를 지니면 배틀 내내 이 모습. null 이면 특성이 배틀 중에 바꾸는 모습 */
  items: string[] | null;
  form: RosterEntry;
}

/** 원래 모습 key → 폼 체인지 모습들 (data/forms.json) */
export const FORMS: Record<string, FormDef[]> = {};

export function setFormData(data: Record<string, FormDef[]>): void {
  for (const key of Object.keys(FORMS)) delete FORMS[key];
  Object.assign(FORMS, data);
}

/** 지닌 도구로 처음부터 바뀌는 모습 (없으면 null) */
export function heldItemForm(baseKey: string, item: string | null): FormDef | null {
  if (!item) return null;
  return FORMS[baseKey]?.find((def) => def.items?.includes(item)) ?? null;
}

/**
 * 특성이 배틀 중에 바꿀 수 있는 모습들 (배틀 전에 그림을 불러 둘 것).
 * 메테노 코어는 일곱 색 중 개체마다 정해진 한 색만 (원작처럼 개체마다 다르다 — 개체값·성격으로 정해 늘 같은 색).
 */
export function abilityForms(baseKey: string, build: Build): FormDef[] {
  const list = (FORMS[baseKey] ?? []).filter((def) => def.items === null);
  if (!list.some((def) => def.id.startsWith('minior'))) return list;
  const seed = `${build.nature}|${Object.values(build.iv ?? {}).join(',')}`;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return [list[hash % list.length]];
}

/** 교체해 나가도 원래 모습으로 돌아가지 않는 모습 (마이티폼·퍼펙트폼·들킨 모습·나이스페이스) */
export const STICKY_FORMS: ReadonlySet<string> = new Set(['palafinhero', 'zygardecomplete', 'mimikyubusted', 'eiscuenoice']);

/** 게노세크트 카세트 → 테크노버스터 타입 */
export const DRIVE_TYPES: Record<string, string> = {
  dousedrive: 'Water',
  shockdrive: 'Electric',
  burndrive: 'Fire',
  chilldrive: 'Ice',
};

/** 오거폰 가면 → 덩굴방망이 타입 */
const MASK_TYPES: Record<string, string> = {
  wellspringmask: 'Water',
  hearthflamemask: 'Fire',
  cornerstonemask: 'Rock',
};

/**
 * 지닌 도구로 타입이 바뀌는 기술 (원작): 심판의뭉치(플레이트) · 멀티어택(실버디 — 이 게임은 메모리 대신 플레이트, 사용자 결정)
 * · 테크노버스터(카세트) · 덩굴방망이(오거폰 가면). 해당 없으면 null.
 */
export function itemMoveType(item: string | null, move: MoveDef): string | null {
  if (!item) return null;
  if (move.id === 'judgment' || move.id === 'multiattack') return PLATE_TYPES[item] ?? null;
  if (move.id === 'technoblast') return DRIVE_TYPES[item] ?? null;
  if (move.id === 'ivycudgel') return MASK_TYPES[item] ?? null;
  return null;
}
