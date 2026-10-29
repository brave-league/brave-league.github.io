// 농장 생산품 사용 (2026-10-24).
// - 튼튼밀크: 피로도 -20
// - 푹신한털: 친밀도 +20
// - 기술머신: 그 종이 배울 수 있는 기술 1개 (이미 배운 기술 제외, 4개면 교체)
// - 경험사탕 XS/S/M: 경험치 100/800/3000 (탐험 확정 보상, 2026-10-26). 등급 성장 제한까지만 오른다.
// - 은색병뚜껑: 고른 능력치 하나의 개체값을 최대(V)로 · 금색병뚜껑: 모든 개체값을 최대로 (2026-10-28).
//   상점에서 팔지 않고 탐험에서만 나온다(kind 'consumable'). 이미 V 인 능력치·모두 V 인 포켓몬에는 못 쓴다.
// - 로토무 카탈로그 (2026-10-28 사용자, 폼 체인지): 로토무를 히트·워시·프로스트·스핀·커트·보통 로토무로 바꾼다. 써도 없어지지 않는다.
//   원작처럼 바뀐 가전의 전용기를 배우고 다른 가전의 전용기는 잊는다 (기술 칸이 차 있고 잊을 전용기가 없으면 잊을 기술을 고른다).
// - 폼 체인지 도구 (같은 날, 3단계): 그라시데아꽃(쉐이미) · 운석(테오키스) · 굴레의항아리(후파) · 비추는거울(랜드로스·러브로스) ·
//   꿀(춤추새 3스타일). 카탈로그처럼 목장에서 모습을 고르고 세이브에 남는다. 써도 없어지지 않는다 (FORM_TOOLS).
// - 합체 도구 (2026-10-29): 유대의고삐(버드렉스) · 유전자쐐기(큐레무). 규칙은 src/app/fusion.ts. 써도 없어지지 않는다.
import type { RosterEntry } from '../assets/roster';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { DATA } from '../game/data';
import { EXP_LEVEL_MAX, expForLevel } from '../game/exp';
import { normalizeOwned, withUpdatedAt } from './career';
import { grantExp } from './freeBattle';
import { levelCapOf, rankOf } from './ranks';
import { clampFriendship, FRIENDSHIP_ITEM } from './friendship';
import { inventoryOf, removeInventory } from './inventory';
import { IV_MAX, ivChoices, ivOf } from './lab';
import { STAT_KEYS, type StatKey } from '../game/build';
import { fuse, isFusionTool, unfuse, type FusionToolId } from './fusion';

export type ExpCandyId = 'expcandyxs' | 'expcandys' | 'expcandym';
export type BottleCapId = 'bottlecap' | 'goldbottlecap';
export type FormToolId = 'rotomcatalog' | 'gracidea' | 'meteorite' | 'prisonbottle' | 'revealglass' | 'oricorionectar';
export type ConsumableId = 'milk' | 'pluffyfur' | 'movemc' | ExpCandyId | BottleCapId | FormToolId | FusionToolId;

/** 바꿀 수 있는 모습 하나 (move = 그 모습의 전용기 — 지금은 로토무 가전만) */
export interface FormChoice {
  key: string;
  ko: string;
  move: string | null;
}

/** 로토무 모습 key → 이름 · 전용기 (보통 로토무는 전용기 없음). 폴더 0479/0001 히트 ~ 0005 커트 (사용자) */
export const ROTOM_FORMS: ReadonlyArray<FormChoice> = [
  { key: '0479', ko: '보통 로토무', move: null },
  { key: '0479-0001', ko: '히트로토무', move: 'overheat' },
  { key: '0479-0002', ko: '워시로토무', move: 'hydropump' },
  { key: '0479-0003', ko: '프로스트로토무', move: 'blizzard' },
  { key: '0479-0004', ko: '스핀로토무', move: 'airslash' },
  { key: '0479-0005', ko: '커트로토무', move: 'leafstorm' },
];
/**
 * 폼 체인지 도구 → 쓸 수 있는 종과 그 모습들 (목록의 key, 원래 모습이 맨 앞). 그림이 없는 모습(춤추새 하늘하늘)은 넣지 않았다.
 * fallback = 전용기를 잊어 기술이 하나도 남지 않을 때 배우는 기술 (원작: 보통 로토무는 전기쇼크)
 */
export const FORM_TOOLS: Record<FormToolId, ReadonlyArray<{ no: string; forms: ReadonlyArray<FormChoice>; fallback?: string }>> = {
  rotomcatalog: [{ no: '0479', forms: ROTOM_FORMS, fallback: 'thundershock' }],
  gracidea: [{ no: '0492', forms: [{ key: '0492', ko: '랜드폼', move: null }, { key: '0492-0001', ko: '스카이폼', move: null }] }],
  meteorite: [
    {
      no: '0386',
      forms: [
        { key: '0386', ko: '노말폼', move: null },
        { key: '0386-0001', ko: '어택폼', move: null },
        { key: '0386-0002', ko: '디펜스폼', move: null },
        { key: '0386-0003', ko: '스피드폼', move: null },
      ],
    },
  ],
  prisonbottle: [{ no: '0720', forms: [{ key: '0720', ko: '굴레에 빠진 후파', move: null }, { key: '0720-0001', ko: '굴레를 벗어난 후파', move: null }] }],
  revealglass: [
    { no: '0645', forms: [{ key: '0645', ko: '화신폼', move: null }, { key: '0645-0001', ko: '영물폼', move: null }] },
    { no: '0905', forms: [{ key: '0905', ko: '화신폼', move: null }, { key: '0905-0001', ko: '영물폼', move: null }] },
  ],
  oricorionectar: [
    {
      no: '0741',
      forms: [
        { key: '0741', ko: '이글이글스타일', move: null },
        { key: '0741-0001', ko: '파칙파칙스타일', move: null },
        { key: '0741-0002', ko: '훌라훌라스타일', move: null },
      ],
    },
  ],
};

/** 합체 도구를 쓸 때 moveId 자리에 넣는 '분리' 표시 */
export const FUSION_SPLIT = '__split__';

export function isFormTool(id: string): id is FormToolId {
  return id in FORM_TOOLS;
}

/** 이 포켓몬에게 이 도구를 쓸 때 고를 수 있는 모습들 (쓸 수 없는 포켓몬이면 null) */
export function formToolGroup(itemId: FormToolId, mon: OwnedPokemon): { no: string; forms: ReadonlyArray<FormChoice>; fallback?: string } | null {
  return FORM_TOOLS[itemId].find((group) => group.forms.some((form) => form.key === mon.speciesKey)) ?? null;
}

export function isRotom(mon: OwnedPokemon): boolean {
  return formToolGroup('rotomcatalog', mon) !== null;
}

/** 로토무 카탈로그의 기술 계산 (formMovesFor 와 같다) */
export function rotomMovesFor(
  mon: OwnedPokemon,
  targetKey: string,
  replaceIndex: number | null = null,
): { moves: string[]; pp: number[]; needsReplace: boolean } | null {
  return formMovesFor('rotomcatalog', mon, targetKey, replaceIndex);
}

/**
 * 폼 체인지 도구로 targetKey 모습이 될 때의 기술 (moves·pp) 과, 잊을 기술을 골라야 하는지.
 * 다른 모습의 전용기는 지우고, 새 전용기는 지운 자리(없으면 빈 칸)에 넣는다. 둘 다 없고 4칸이 차 있으면 replaceIndex 가 필요하다.
 * 전용기가 없는 도구(쉐이미·테오키스 등)는 기술을 그대로 둔다.
 */
export function formMovesFor(
  itemId: FormToolId,
  mon: OwnedPokemon,
  targetKey: string,
  replaceIndex: number | null = null,
): { moves: string[]; pp: number[]; needsReplace: boolean } | null {
  const group = formToolGroup(itemId, mon);
  const target = group?.forms.find((form) => form.key === targetKey);
  if (!group || !target) return null;
  const signatureMoves = new Set(group.forms.flatMap((form) => (form.move ? [form.move] : [])));
  const fallbackMove = group.fallback ?? null;
  const pp = [...(mon.pp ?? [])];
  let moves = [...mon.moves];
  let ppList = moves.map((_, index) => pp[index] ?? DATA.moves[moves[index]]?.pp ?? 0);
  const oldIndex = moves.findIndex((id) => signatureMoves.has(id) && id !== target.move);
  if (target.move && moves.includes(target.move)) {
    // 이미 그 전용기가 있으면 다른 전용기만 지운다
  } else if (target.move && oldIndex >= 0) {
    moves[oldIndex] = target.move;
    ppList[oldIndex] = DATA.moves[target.move]?.pp ?? 0;
  } else if (target.move && moves.length < 4) {
    moves.push(target.move);
    ppList.push(DATA.moves[target.move]?.pp ?? 0);
  } else if (target.move) {
    if (replaceIndex === null) return { moves, pp: ppList, needsReplace: true };
    if (replaceIndex < 0 || replaceIndex >= moves.length) return null;
    moves[replaceIndex] = target.move;
    ppList[replaceIndex] = DATA.moves[target.move]?.pp ?? 0;
  }
  // 남은 다른 모습의 전용기는 잊는다
  const keep = moves.map((id) => !(signatureMoves.has(id) && id !== target.move));
  ppList = ppList.filter((_, index) => keep[index]);
  moves = moves.filter((_, index) => keep[index]);
  if (moves.length === 0 && fallbackMove) {
    moves = [fallbackMove];
    ppList = [DATA.moves[fallbackMove]?.pp ?? 30];
  }
  return { moves, pp: ppList, needsReplace: false };
}

export function isBottleCap(id: string): id is BottleCapId {
  return id === 'bottlecap' || id === 'goldbottlecap';
}

/** 경험사탕 하나가 주는 경험치 */
export const EXP_CANDY: Record<ExpCandyId, number> = { expcandyxs: 100, expcandys: 800, expcandym: 3000 };

export function isExpCandy(id: string): id is ExpCandyId {
  return id in EXP_CANDY;
}

export function isConsumable(id: string): id is ConsumableId {
  return id === 'milk' || id === 'pluffyfur' || id === 'movemc' || isExpCandy(id) || isBottleCap(id) || isFormTool(id) || isFusionTool(id);
}

/** 등급 성장 제한에 닿아 경험치를 더 받을 수 없는지 */
export function atExpCap(career: CareerSaveV1, entry: RosterEntry, mon: OwnedPokemon): boolean {
  const cap = Math.min(levelCapOf(rankOf(career.player.rank)), EXP_LEVEL_MAX);
  return normalizeOwned(mon, entry).exp >= expForLevel(entry.no, cap);
}

export function isTm(id: string): boolean {
  return id === 'movemc';
}

/** 기술머신으로 가르칠 수 있는 기술: 종의 learnset 중 usable, 아직 안 배운 것. */
export function tmMovesFor(entry: RosterEntry, mon: OwnedPokemon): string[] {
  const learnset = entry.dataId ? DATA.learnsets[entry.dataId] : undefined;
  if (!learnset) return [];
  const known = new Set(mon.moves);
  return [...new Set(learnset)]
    .filter((id) => !known.has(id) && DATA.moves[id]?.usable)
    .sort((a, b) => (DATA.moves[a]?.ko ?? a).localeCompare(DATA.moves[b]?.ko ?? b, 'ko'));
}

/**
 * moveId: 기술머신이면 가르칠 기술 id, 은색병뚜껑이면 올릴 능력치 키(hp·atk…), 로토무 카탈로그면 바꿀 모습 key,
 * 합체 도구면 합체할 상대 포켓몬 id (분리는 FUSION_SPLIT). 합체·분리가 막히면 까닭을 담은 Error 를 던진다.
 */
export function useConsumable(
  career: CareerSaveV1,
  itemId: ConsumableId,
  byKey: Map<string, RosterEntry>,
  monId: string,
  moveId: string | null = null,
  replaceIndex: number | null = null,
): CareerSaveV1 | null {
  if ((inventoryOf(career)[itemId] ?? 0) <= 0) return null;
  const mon = career.owned.find((entry) => entry.id === monId);
  if (!mon) return null;
  const entry = byKey.get(mon.speciesKey);
  if (!entry) return null;
  if (isFusionTool(itemId)) {
    const result = moveId === FUSION_SPLIT ? unfuse(career, itemId, byKey, monId) : moveId ? fuse(career, itemId, byKey, monId, moveId, replaceIndex) : null;
    if (!result) return null;
    if ('error' in result) throw new Error(result.error);
    if ('needsReplace' in result) throw new Error('전용기를 배울 칸이 없습니다. 잊을 기술을 고르세요.');
    return result.career;
  }
  if (isFormTool(itemId)) {
    // 폼 체인지 도구 (로토무 카탈로그 등): 모습을 바꾸고 기술을 맞춘다. 도구는 그대로 남는다
    const group = formToolGroup(itemId, mon);
    const target = moveId ? byKey.get(moveId) : undefined;
    if (!group || !target || !group.forms.some((form) => form.key === target.key) || moveId === mon.speciesKey) return null;
    const plan = formMovesFor(itemId, mon, moveId!, replaceIndex);
    if (!plan || plan.needsReplace) return null;
    // 특성: 같은 칸(기본·두 번째·숨겨진)의 특성으로. 그 모습에 그 칸이 없으면 첫 특성 (랜드로스 영물폼 → 위협 등)
    const slot = entry.abilities.find((row) => row.id === mon.ability)?.slot;
    const ability = target.abilities.find((row) => row.slot === slot)?.id ?? target.abilities[0]?.id ?? mon.ability;
    return withUpdatedAt({
      ...career,
      owned: career.owned.map((row) =>
        row.id === monId ? normalizeOwned({ ...row, speciesKey: target.key, ability, moves: plan.moves, pp: plan.pp }, target) : row,
      ),
    });
  }
  if (itemId === 'milk') {
    const fatigue = Math.max(0, Math.floor(mon.fatigue) || 0);
    if (fatigue <= 0) return null;
    const next = removeInventory(career, itemId);
    return withUpdatedAt({
      ...next,
      owned: next.owned.map((row) =>
        row.id === monId ? { ...row, fatigue: Math.max(0, fatigue - 20) } : row,
      ),
    });
  }
  if (isBottleCap(itemId)) {
    if (ivChoices(mon).length === 0) return null;
    const ivs = Object.fromEntries(STAT_KEYS.map((key) => [key, ivOf(mon, key)])) as Record<StatKey, number>;
    if (itemId === 'bottlecap') {
      const stat = moveId as StatKey | null;
      if (!stat || !STAT_KEYS.includes(stat) || ivs[stat] >= IV_MAX) return null;
      ivs[stat] = IV_MAX;
    } else {
      for (const key of STAT_KEYS) ivs[key] = IV_MAX;
    }
    const next = removeInventory(career, itemId);
    return withUpdatedAt({
      ...next,
      owned: next.owned.map((row) => (row.id === monId ? { ...row, ivs } : row)),
    });
  }
  if (isExpCandy(itemId)) {
    // 제한에 닿아 하나도 못 받으면 쓰지 않는다 (사탕을 버리지 않게)
    const granted = grantExp(career, byKey, monId, EXP_CANDY[itemId]);
    if (!granted || granted.row.gain <= 0) return null;
    return withUpdatedAt(removeInventory(granted.career, itemId));
  }
  if (itemId === 'pluffyfur') {
    const before = clampFriendship(mon.friendship ?? 0);
    if (before >= 255) return null;
    const next = removeInventory(career, itemId);
    return withUpdatedAt({
      ...next,
      owned: next.owned.map((row) =>
        row.id === monId ? { ...row, friendship: clampFriendship(before + FRIENDSHIP_ITEM) } : row,
      ),
    });
  }
  if (!moveId) return null;
  const learnable = tmMovesFor(entry, mon);
  if (!learnable.includes(moveId)) return null;
  const move = DATA.moves[moveId];
  if (!move) return null;
  let moves: string[];
  let pp: number[];
  if (mon.moves.length >= 4) {
    if (replaceIndex === null || replaceIndex < 0 || replaceIndex >= mon.moves.length) return null;
    moves = [...mon.moves];
    moves[replaceIndex] = moveId;
    pp = [...(mon.pp ?? [])];
    pp[replaceIndex] = move.pp;
  } else {
    moves = [...mon.moves, moveId];
    pp = [...(mon.pp ?? []), move.pp];
  }
  const next = removeInventory(career, itemId);
  return withUpdatedAt({
    ...next,
    owned: next.owned.map((row) =>
      row.id === monId ? normalizeOwned({ ...row, moves, pp }, entry) : row,
    ),
  });
}
