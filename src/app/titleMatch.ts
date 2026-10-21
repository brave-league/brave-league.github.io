// 타이틀 매치 규칙 (2026-10-21, 사용자 결정). 데이터 모양은 src/app/titleMatchData.ts, 화면은 src/ui/titleMatchScreen.ts.
// - 홈 메뉴 배틀 > 타이틀 매치 → 지금 계절의 매치 목록(★1~5 탭) → 매치 상세·출전 선택 → 배틀 → 결과 → 목장 (승패와 상관없이 턴이 흐른다).
// - 보상은 첫 클리어(처음 이겼을 때)에만: 골드(★1 500 · ★2 1,000 · ★3 2,000 · ★4 3,000 · ★5 4,000) + 경험치(프리배틀과 같은 공식).
//   이미 클리어한 매치를 다시 이기면 연습 경기 — 골드·경험치 없음. 클리어 기록은 세이브 flags['titleClear:<id>'].
// - 규정은 강제: 맞지 않는 포켓몬은 고를 수 없고, 출전은 playerCount 마리 이하.
//   레벨 고정은 양쪽 모두, 그 밖에는 Lv.50 을 넘는 포켓몬을 경기에서 50 으로 맞춘다(양쪽). 도구 금지면 경기에서 도구를 뺀다.
import type { RosterEntry } from '../assets/roster';
import { DATA } from '../game/data';
import { expForLevel, expProfileOf } from '../game/exp';
import { isMegaStone } from '../game/items';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { createWildOwned, normalizeOwned, ownedStats, withUpdatedAt } from './career';
import type { WildOpponent } from './freeBattle';
import type { LeagueMember } from './league';
import type { TitleMatch, TitleRules } from './titleMatchData';

/** 첫 클리어 보상 (★ → 골드) */
export const TITLE_REWARD: Record<number, number> = { 1: 500, 2: 1000, 3: 2000, 4: 3000, 5: 4000 };
/** 레벨 고정이 없을 때 경기 레벨 상한 (양쪽) */
export const TITLE_LEVEL_CAP = 50;

const clearKey = (id: string): string => `titleClear:${id}`;

export function rewardOf(match: Pick<TitleMatch, 'stars'>): number {
  return TITLE_REWARD[match.stars] ?? 0;
}

export function isCleared(career: CareerSaveV1, id: string): boolean {
  return career.flags?.[clearKey(id)] === true;
}

export function markCleared(career: CareerSaveV1, id: string): CareerSaveV1 {
  return withUpdatedAt({ ...career, flags: { ...career.flags, [clearKey(id)]: true } });
}

/** 지금 계절·난이도의 매치 (계절 안 순서대로) */
export function matchesFor(matches: TitleMatch[], season: string, stars: number): TitleMatch[] {
  return matches.filter((match) => match.season === season && match.stars === stars).sort((a, b) => a.order - b.order);
}

/** 경기에서 쓰는 레벨: 레벨 고정이면 그 값, 아니면 Lv.50 을 넘지 않게 */
export function battleLevel(level: number, rules: TitleRules): number {
  return rules.fixedLevel ?? Math.min(level, TITLE_LEVEL_CAP);
}

const typeKo = (type: string): string => DATA.types[type]?.ko ?? type;

/** '3:3 정규전' */
export function kindText(match: TitleMatch): string {
  return `${match.playerCount}:${match.enemyCount} ${match.kind}`;
}

/** 규정을 짧은 글 조각으로. 없으면 [] (화면에서 '제한 없음') */
export function ruleTexts(rules: TitleRules): string[] {
  const out: string[] = [];
  if (rules.allowTypes?.length) out.push(`${rules.allowTypes.map(typeKo).join('·')} 타입만`);
  if (rules.banTypes?.length) out.push(`${rules.banTypes.map(typeKo).join('·')} 타입 금지`);
  if (rules.maxLevel !== undefined) out.push(`Lv.${rules.maxLevel} 이하`);
  if (rules.fixedLevel !== undefined) out.push(`양측 Lv.${rules.fixedLevel} 고정`);
  if (rules.noMega) out.push('메가진화 금지');
  if (rules.noItems) out.push('도구 금지');
  if (rules.noLegend) out.push('전설·환상 금지');
  return out;
}

/** 전설·환상(울트라비스트 포함) — 야생에 나오지 않는 종 (src/game/exp.ts wild) */
export function isLegendLike(entry: RosterEntry): boolean {
  return expProfileOf(entry).wild === false;
}

/**
 * 이 포켓몬이 규정상 나갈 수 없으면 그 이유, 나갈 수 있으면 null.
 * (도구 금지는 막지 않는다: 경기에서 도구만 뺀다)
 */
export function ineligibleReason(entry: RosterEntry, mon: OwnedPokemon, rules: TitleRules): string | null {
  if (rules.allowTypes?.length && !entry.types.some((type) => rules.allowTypes!.includes(type))) {
    return `${rules.allowTypes.map(typeKo).join('·')} 타입만`;
  }
  const banned = rules.banTypes?.find((type) => entry.types.includes(type));
  if (banned) return `${typeKo(banned)} 타입 금지`;
  if (rules.maxLevel !== undefined && mon.level > rules.maxLevel) return `Lv.${rules.maxLevel} 이하`;
  if (rules.noMega && mon.item && isMegaStone(mon.item)) return '메가스톤 금지';
  if (rules.noLegend && isLegendLike(entry)) return '전설·환상 금지';
  return null;
}

/**
 * 내 포켓몬을 경기용으로: 레벨 보정·도구 금지·메가 금지 (세이브는 그대로, 경기에만 쓰는 사본).
 * 레벨은 경험치에서 다시 계산되므로(normalizeOwned) 경험치도 그 레벨 시작값으로 맞춘다.
 */
export function playerBattleOwned(mon: OwnedPokemon, entry: RosterEntry, rules: TitleRules): OwnedPokemon {
  const level = battleLevel(mon.level, rules);
  let item = mon.item;
  if (rules.noItems) item = null;
  if (rules.noMega && item && isMegaStone(item)) item = null;
  if (level === mon.level) return { ...mon, item };
  return { ...mon, level, exp: expForLevel(entry.no, level), item };
}

/** 상대 팀원 하나를 경기용 개체로 (레벨 고정·Lv.50 보정, HP 가득) */
export function enemyOwned(member: LeagueMember, entry: RosterEntry, rules: TitleRules): OwnedPokemon {
  const level = battleLevel(member.level, rules);
  const base = createWildOwned(entry, level);
  const mon: OwnedPokemon = {
    ...base,
    nature: member.nature || base.nature,
    ability: member.ability || base.ability,
    moves: member.moves.length > 0 ? [...member.moves] : base.moves,
    pp: [],
    item: member.item,
    ivs: member.ivs ?? { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    evs: member.evs ?? { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    shiny: member.shiny,
    gender: member.gender === 'male' || member.gender === 'female' ? member.gender : base.gender,
    friendship: 255,
  };
  const normalized = normalizeOwned(mon, entry);
  normalized.hp = ownedStats(entry, normalized).hp;
  return normalized;
}

/** 상대 팀 전체 (경험치 계산에도 쓰는 WildOpponent 모양). 게임에 없는 종은 건너뛴다 */
export function enemyTeam(match: TitleMatch, byKey: Map<string, RosterEntry>): WildOpponent[] {
  const out: WildOpponent[] = [];
  for (const member of match.team) {
    const entry = byKey.get(member.species);
    if (!entry) continue;
    const owned = enemyOwned(member, entry, match.rules);
    out.push({ entry, owned, level: owned.level });
  }
  return out;
}

/** 경기 결과가 무엇을 주는지: 첫 클리어 승리만 골드·경험치 */
export interface TitleOutcome {
  won: boolean;
  /** 이미 클리어한 매치를 다시 이김 (보상 없음) */
  practice: boolean;
  gold: number;
}

export function titleOutcome(career: CareerSaveV1, match: TitleMatch, won: boolean): TitleOutcome {
  const practice = won && isCleared(career, match.id);
  return { won, practice, gold: won && !practice ? rewardOf(match) : 0 };
}
