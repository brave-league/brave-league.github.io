// 카지노 규칙 (2026-10-21, 사용자 결정). 화면은 src/ui/casinoLobby.ts · src/ui/arenaScreen.ts.
// - 하루 1회: 날짜(계절·날)가 바뀌면 다시 할 수 있다. 횟수는 [예측 시작]을 누를 때 쓴다. 턴은 흐르지 않는다.
// - 지하 투기장: Lv.50 무작위 포켓몬 둘(레드·블루, 다른 종)을 AI 끼리 싸우게 하고 이길 쪽을 맞힌다.
//   종은 Lv.50 야생 후보(전설·환상·울트라비스트·패러독스 제외, src/game/exp.ts wildEligible)의 기본 모습 중
//   최종진화형만(더 진화하지 않는 종, 진화 없는 종 포함 — 승률 차를 줄이려고, 사용자 지시 2026-10-21).
//   개체값·성격·특성·기술은 createWildOwned(기술이 전부 변화기가 되지 않음), 노력치는 510 을 무작위로 나눈다.
//   지닌 도구 하나를 무작위로 준다(변수, arenaItem). 카드에 보이지만 예상 승률에는 넣지 않는다(사용자 지시 2026-10-21).
// - 예상 승률: 능력치·상성 공식 (arenaOdds). 배당 = 0.9 ÷ 승률, 1.1~5배.
// - 판돈: 최소 500, 500 단위, 최대 = min(등급 한도(주니어 1,000 … 브레이브 5,000 · 챔피언 10,000), 가진 돈). 적중이면 판돈 × 배당(원금 포함), 무승부는 판돈을 돌려준다.
import type { RosterEntry } from '../assets/roster';
import { STAT_KEYS, type StatKey } from '../game/build';
import { baseDamage } from '../game/build';
import { DATA, typeMultiplier } from '../game/data';
import { expProfileOf, wildEligible } from '../game/exp';
import { ITEMS, TYPE_BOOST_ITEMS } from '../game/items';
import type { CareerPlayer, CareerSaveV1, OwnedPokemon, StatSpread } from '../shared/types';
import { createWildOwned, ownedStats, withUpdatedAt } from './career';
import { rankColumn, RANKS } from './ranks';

export const ARENA_LEVEL = 50;
export const BET_STEP = 500;
export const BET_MIN = 500;
/** 트레이너 등급별 판돈 한도 (주니어 1,000 … 브레이브 5,000 · 챔피언 10,000, 표는 src/app/ranks.ts) */
export const BET_LIMITS: Record<string, number> = rankColumn('betLimit');
export const BET_RANKS = RANKS;
/** 승률 자르기 */
const WIN_MIN = 0.1;
const WIN_MAX = 0.9;
/** 배당 = HOUSE ÷ 승률 */
const HOUSE = 0.9;
const ODDS_MIN = 1.1;
const ODDS_MAX = 5;
/** 스피드가 빠른 쪽에 곱하는 강도 */
const SPEED_EDGE = 1.1;

export interface ArenaMon {
  entry: RosterEntry;
  owned: OwnedPokemon;
}

// ---- 하루 1회 ----

/** 오늘 표시 ("계절-날") */
export function todayKey(player: CareerPlayer): string {
  return `${player.season}-${player.day}`;
}

export function canPlayToday(player: CareerPlayer): boolean {
  return player.casinoDay !== todayKey(player);
}

// ---- 판돈 ----

export function betLimit(rank: string | undefined): number {
  return BET_LIMITS[rank ?? '주니어'] ?? BET_LIMITS.주니어;
}

/** 이 사람이 걸 수 있는 최대 판돈 (500 단위, 걸 수 없으면 0) */
export function maxBet(player: CareerPlayer): number {
  const cap = Math.min(betLimit(player.rank), Math.floor(Math.max(0, player.money) / BET_STEP) * BET_STEP);
  return cap >= BET_MIN ? cap : 0;
}

/** 판돈을 500 단위·최소/최대 안으로 */
export function clampBet(bet: number, player: CareerPlayer): number {
  const max = maxBet(player);
  if (max === 0) return 0;
  const stepped = Math.round(bet / BET_STEP) * BET_STEP;
  return Math.max(BET_MIN, Math.min(max, stepped));
}

// ---- 무작위 포켓몬 ----

/** 510 을 여섯 칸에 무작위로 나눈다 (칸마다 252 이하) */
export function randomEvs(rng: () => number = Math.random): StatSpread {
  const evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } as StatSpread;
  let left = 510;
  let guard = 0;
  while (left > 0 && guard++ < 5000) {
    const open = STAT_KEYS.filter((key) => evs[key] < 252);
    if (open.length === 0) break;
    const key = open[Math.floor(rng() * open.length)] as StatKey;
    const add = Math.min(left, 252 - evs[key], 4 + Math.floor(rng() * 60));
    evs[key] += add;
    left -= add;
  }
  return evs;
}

function isAttack(id: string): boolean {
  const move = DATA.moves[id];
  return Boolean(move?.usable) && move.category !== 'Status';
}

/**
 * 지하 투기장에서 지닐 수 있는 도구 (사용자 지시 2026-10-21).
 * 뺀다: 메가스톤(ITEMS 에 없음)·특정 종 전용(only)·나무열매 전부·날씨·필드·구속·소리·부스트에너지·교체·통굽부츠.
 * 타입 강화 도구(플레이트·주얼 포함)는 그 포켓몬의 타입과 같은 것만, 나머지는 모두 같은 확률.
 */
const ARENA_ITEM_EXCLUDED = new Set([
  // 날씨
  'heatrock', 'damprock', 'smoothrock', 'icyrock', 'utilityumbrella', 'safetygoggles',
  // 필드
  'terrainextender', 'electricseed', 'grassyseed', 'mistyseed', 'psychicseed',
  // 구속
  'gripclaw', 'bindingband',
  // 소리
  'throatspray',
  // 교체
  'ejectbutton', 'ejectpack', 'redcard', 'shedshell',
  'boosterenergy', 'heavydutyboots',
]);

export function arenaItemPool(types: readonly string[]): string[] {
  return Object.keys(ITEMS).filter((id) => {
    const def = ITEMS[id];
    if (ARENA_ITEM_EXCLUDED.has(id) || def.only || def.berry || id.endsWith('berry')) return false;
    if (DATA.items[id] === undefined) return false;
    const boost = TYPE_BOOST_ITEMS[id];
    return boost === undefined || types.includes(boost);
  });
}

/** 무작위 지닌 도구 하나 */
export function arenaItem(entry: RosterEntry, rng: () => number = Math.random): string | null {
  const pool = arenaItemPool(entry.types);
  return pool.length > 0 ? pool[Math.floor(rng() * pool.length)] : null;
}

/** 레드·블루 두 마리 (다른 종) */
export function rollArenaPair(roster: RosterEntry[], rng: () => number = Math.random): [ArenaMon, ArenaMon] {
  const pool = roster.filter(
    (entry) => entry.available && entry.key === entry.no && wildEligible(entry, ARENA_LEVEL) && expProfileOf(entry).final !== false,
  );
  if (pool.length < 2) throw new Error('투기장에 나올 포켓몬을 찾지 못했습니다.');
  const pickOne = (exclude?: string): ArenaMon => {
    for (let tries = 0; tries < 50; tries++) {
      const entry = pool[Math.floor(rng() * pool.length)];
      if (entry.no === exclude) continue;
      const owned = createWildOwned(entry, ARENA_LEVEL);
      if (!owned.moves.some(isAttack)) continue;
      owned.evs = randomEvs(rng);
      owned.item = arenaItem(entry, rng);
      // 지하 투기장은 친밀도 100 고정 (정보창에는 표시하지 않는다, 2026-10-24).
      owned.friendship = 100;
      owned.hp = ownedStats(entry, owned).hp;
      return { entry, owned };
    }
    throw new Error('투기장 포켓몬을 만들지 못했습니다.');
  };
  const red = pickOne();
  const blue = pickOne(red.entry.no);
  return [red, blue];
}

// ---- 예상 승률·배당 ----

/** 공격하는 쪽이 상대에게 줄 수 있는 가장 큰 한 방 (자속·상성 포함, 난수·급소 없음) */
export function bestHit(attacker: ArenaMon, defender: ArenaMon): number {
  const a = ownedStats(attacker.entry, attacker.owned);
  const d = ownedStats(defender.entry, defender.owned);
  let best = 0;
  for (const id of attacker.owned.moves) {
    const move = DATA.moves[id];
    if (!move || move.category === 'Status' || !(move.power > 0)) continue;
    const physical = move.category === 'Physical';
    const stab = attacker.entry.types.includes(move.type) ? 1.5 : 1;
    const eff = typeMultiplier(move.type, defender.entry.types);
    const dmg = baseDamage(ARENA_LEVEL, move.power, physical ? a.atk : a.spa, physical ? d.def : d.spd, stab * eff);
    best = Math.max(best, dmg);
  }
  return best;
}

export interface ArenaOdds {
  redWin: number;
  blueWin: number;
  redOdds: number;
  blueOdds: number;
}

export function oddsFor(win: number): number {
  return Math.round(Math.max(ODDS_MIN, Math.min(ODDS_MAX, HOUSE / win)) * 100) / 100;
}

/**
 * 예상 승률: 서로 쓰러뜨리는 데 드는 타수(상대 HP ÷ 가장 큰 한 방)의 비 s = 블루 타수 / 레드 타수,
 * 스피드가 빠른 쪽 ×1.1, 레드 승률 = s² / (1 + s²) 을 10~90% 로 자른다.
 */
export function arenaOdds(red: ArenaMon, blue: ArenaMon): ArenaOdds {
  const redStats = ownedStats(red.entry, red.owned);
  const blueStats = ownedStats(blue.entry, blue.owned);
  const redHit = bestHit(red, blue);
  const blueHit = bestHit(blue, red);
  // 공격기가 통하지 않으면(상성 0) 아주 많은 타수로 본다
  const redNeeds = redHit > 0 ? blueStats.hp / redHit : 999;
  const blueNeeds = blueHit > 0 ? redStats.hp / blueHit : 999;
  let s = blueNeeds / redNeeds;
  if (redStats.spe > blueStats.spe) s *= SPEED_EDGE;
  else if (blueStats.spe > redStats.spe) s /= SPEED_EDGE;
  const raw = (s * s) / (1 + s * s);
  const redWin = Math.round(Math.max(WIN_MIN, Math.min(WIN_MAX, raw)) * 100) / 100;
  const blueWin = Math.round((1 - redWin) * 100) / 100;
  return { redWin, blueWin, redOdds: oddsFor(redWin), blueOdds: oddsFor(blueWin) };
}

// ---- 정산 ----

export type ArenaTeam = 'red' | 'blue';

/** [예측 시작]: 판돈을 빼고 오늘 횟수를 쓴다 (턴은 그대로) */
export function startBet(career: CareerSaveV1, bet: number): CareerSaveV1 {
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - bet, casinoDay: todayKey(career.player) },
  });
}

/** 받을 돈: 적중 = 판돈 × 배당(원금 포함), 무승부 = 판돈, 빗나감 = 0 */
export function payout(pick: ArenaTeam, winner: ArenaTeam | null, bet: number, odds: ArenaOdds): number {
  if (winner === null) return bet;
  if (pick !== winner) return 0;
  return Math.floor(bet * (pick === 'red' ? odds.redOdds : odds.blueOdds));
}

export function settleBet(career: CareerSaveV1, amount: number): CareerSaveV1 {
  return withUpdatedAt({ ...career, player: { ...career.player, money: career.player.money + amount } });
}
