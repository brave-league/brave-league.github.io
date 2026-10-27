// 스폰서 계약 (2026-10-27, 자료/계획/스폰서계획.txt).
// - 프리시즌(봄·가을)에 스폰서와 계약하고, 그다음 정규시즌(여름·겨울)의 리그 공식전(정규 7경기 + 결승의 판들)에서 미션을 채운다.
// - 계약 수는 1 + 슬롯 확장 레벨 (최대 3). 프리시즌 동안은 바꿀 수 있고, 정규시즌이 되면 확정된다.
// - 지원 금액은 묶음(프리시즌+정규시즌)마다 스폰서별로 새로 정한다: 10,000G 에서 -50% ~ +50%.
// - 횟수형 미션은 채우는 순간 지급, '부상 7회 미만'은 정규시즌이 끝나면(다음 묶음이 시작될 때) 판정해 지급한다.
// - 프리시즌 마지막 날(14일)까지 정하지 않았으면 팝업을 띄운다 ([계약 거절] 가능). 정규시즌에는 새로 계약할 수 없다
//   (기능 업데이트 전부터 정규시즌을 하던 세이브는 한 번 고를 수 있다 — lateAllowed).
import type { CareerSaveV1, SponsorState } from '../shared/types';
import { withUpdatedAt } from './career';
import { DAYS_PER_SEASON, seasonNameOf } from './gameTime';

export type SponsorId = 'silph' | 'tower' | 'frontier' | 'center' | 'mania' | 'bikers' | 'fighters' | 'devon';

export interface SponsorDef {
  id: SponsorId;
  ko: string;
  /** 로고 그림 (public/assets/ui/sponsor/) */
  logo: string;
  /** 목표 횟수 (center 는 '이 횟수 미만') */
  target: number;
}

export const SPONSORS: SponsorDef[] = [
  { id: 'silph', ko: '실프주식회사', logo: '01.webp', target: 10 },
  { id: 'tower', ko: '배틀타워', logo: '02.webp', target: 5 },
  { id: 'frontier', ko: '배틀프론티어', logo: '03.webp', target: 1 },
  { id: 'center', ko: '포켓몬센터 연합', logo: '04.webp', target: 7 },
  { id: 'mania', ko: '포켓몬매니아', logo: '05.webp', target: 10 },
  { id: 'bikers', ko: '폭주족 협회', logo: '06.webp', target: 5 },
  { id: 'fighters', ko: '무투가 협회', logo: '07.webp', target: 10 },
  { id: 'devon', ko: '데봉 코퍼레이션', logo: '08.webp', target: 10 },
];

export const SPONSOR_BASE_GOLD = 10000;
/** 슬롯 확장 단계별 값 (레벨 1·2) */
export const SPONSOR_SLOT_PRICES = [10000, 20000];
/** 폭주족 협회: 이 시간(초) 안에 이긴 판 */
export const QUICK_WIN_SECONDS = 60;

const TYPES = ['Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

export function sponsorDef(id: string): SponsorDef | undefined {
  return SPONSORS.find((def) => def.id === id);
}

export function isPreseason(season: number): boolean {
  const name = seasonNameOf(season);
  return name === '봄' || name === '가을';
}

/** 지금 계절이 속한 묶음 번호 (그 묶음 프리시즌의 계절 번호) */
export function bundleOf(season: number): number {
  return isPreseason(season) ? season : season - 1;
}

export function sponsorSlots(career: CareerSaveV1): number {
  return 1 + Math.max(0, Math.min(SPONSOR_SLOT_PRICES.length, Math.floor(career.sponsorUpgrades?.slots ?? 0)));
}

/** 미션 문구 (포켓몬매니아는 이번 타입 이름을 넣는다) */
export function sponsorCondition(id: string, maniaTypes: readonly string[], typeKo: (type: string) => string = (t) => t): string {
  switch (id) {
    case 'silph':
      return '정규 시즌 동안 도구를 장착한 포켓몬으로 K.O 횟수 10회 달성';
    case 'tower':
      return '정규 리그전 2:0 완승 5회 이상 달성';
    case 'frontier':
      return '시즌 중 4연승 이상 1회 달성';
    case 'center':
      return '정규 시즌 기간 동안 부상 7회 미만 달성';
    case 'mania':
      return `${maniaTypes.map(typeKo).join(', ')} 타입 포켓몬의 출전 횟수 합 10회 이상 달성`;
    case 'bikers':
      return `정규 시즌 중 경기 소모 시간 ${QUICK_WIN_SECONDS}초 이내 승리 5회 이상 달성`;
    case 'fighters':
      return '정규 시즌 동안 도구 없는 포켓몬으로 K.O 횟수 10회 달성';
    case 'devon':
      return '정규 시즌 동안 메가진화 포켓몬으로 K.O 횟수 10회 달성';
    default:
      return '';
  }
}

/** 지원 금액이 기본(10,000G)보다 몇 % 오르내렸나 */
export function offerChange(gold: number): number {
  return Math.round((gold / SPONSOR_BASE_GOLD - 1) * 100);
}

/** 새 묶음: 지원 금액과 매니아 타입을 새로 정한다 */
export function newSponsorState(bundle: number, rng: () => number = Math.random, lateAllowed = false): SponsorState {
  const offers: Record<string, number> = {};
  for (const def of SPONSORS) {
    const scale = 0.5 + rng(); // 0.5 ~ 1.5
    offers[def.id] = Math.max(100, Math.round((SPONSOR_BASE_GOLD * scale) / 100) * 100);
  }
  const pool = [...TYPES];
  const maniaTypes: string[] = [];
  while (maniaTypes.length < 3 && pool.length > 0) maniaTypes.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return { bundle, offers, maniaTypes, contracts: [], decided: false, lateAllowed, progress: {}, streak: 0, injuries: 0, paid: [] };
}

export interface SponsorPayout {
  id: string;
  ko: string;
  gold: number;
}

function pay(career: CareerSaveV1, state: SponsorState, id: string): { career: CareerSaveV1; state: SponsorState; payout: SponsorPayout | null } {
  if (state.paid.includes(id) || !state.contracts.includes(id)) return { career, state, payout: null };
  const gold = state.offers[id] ?? SPONSOR_BASE_GOLD;
  return {
    career: { ...career, player: { ...career.player, money: career.player.money + gold } },
    state: { ...state, paid: [...state.paid, id] },
    payout: { id, ko: sponsorDef(id)?.ko ?? id, gold },
  };
}

/**
 * 지금 계절의 묶음에 맞춘다. 묶음이 바뀌었으면 지난 묶음의 '부상 7회 미만'을 판정해 지급하고, 새 묶음을 연다.
 * 기능 업데이트 전 세이브(스폰서 기록 없음)가 정규시즌이면 이번 한 번은 정규시즌에도 고를 수 있게 한다.
 */
export function ensureSponsorBundle(
  career: CareerSaveV1,
  rng: () => number = Math.random,
): { career: CareerSaveV1; payouts: SponsorPayout[] } {
  const bundle = bundleOf(career.player.season);
  const state = career.sponsor;
  if (state && state.bundle === bundle) {
    // 프리시즌에 정하지 않고 정규시즌이 됐다 → 이번 묶음은 거절로 본다 (업데이트 전 세이브의 한 번은 빼고)
    if (!state.decided && !state.lateAllowed && !isPreseason(career.player.season)) {
      return { career: withUpdatedAt({ ...career, sponsor: { ...state, decided: true, contracts: [] } }), payouts: [] };
    }
    return { career, payouts: [] };
  }
  let next = career;
  const payouts: SponsorPayout[] = [];
  if (state && state.contracts.includes('center') && state.injuries < (sponsorDef('center')?.target ?? 7)) {
    const paid = pay(next, state, 'center');
    next = paid.career;
    if (paid.payout) payouts.push(paid.payout);
  }
  const late = !state && !isPreseason(career.player.season);
  return { career: withUpdatedAt({ ...next, sponsor: newSponsorState(bundle, rng, late) }), payouts };
}

/** 지금 계약을 고를 수 있나 (프리시즌, 또는 업데이트 전 세이브의 정규시즌 한 번) */
export function canPickSponsor(career: CareerSaveV1): boolean {
  const state = career.sponsor;
  if (!state || state.bundle !== bundleOf(career.player.season)) return false;
  if (isPreseason(career.player.season)) return true;
  return Boolean(state.lateAllowed) && !state.decided;
}

/** 계약 (프리시즌이면 바꾸기도 된다). 고를 수 없으면 null */
export function contractSponsors(career: CareerSaveV1, ids: string[]): CareerSaveV1 | null {
  const state = career.sponsor;
  if (!state || !canPickSponsor(career)) return null;
  const unique = [...new Set(ids)].filter((id) => sponsorDef(id));
  if (unique.length === 0 || unique.length > sponsorSlots(career)) return null;
  // 정규시즌에 늦게 계약하면(업데이트 전 세이브) 그때부터 센다
  const fresh = isPreseason(career.player.season) ? {} : { progress: {}, streak: 0, injuries: 0, paid: [] };
  return withUpdatedAt({ ...career, sponsor: { ...state, ...fresh, contracts: unique, decided: true, lateAllowed: false } });
}

/** 계약 거절: 이번 묶음은 스폰서 없이 */
export function refuseSponsors(career: CareerSaveV1): CareerSaveV1 {
  const state = career.sponsor;
  if (!state) return career;
  return withUpdatedAt({ ...career, sponsor: { ...state, contracts: [], decided: true, lateAllowed: false } });
}

/** 프리시즌 마지막 날(14일)인데 아직 정하지 않았다 → 팝업을 띄운다 */
export function sponsorDecisionDue(career: CareerSaveV1): boolean {
  const state = career.sponsor;
  if (!state || state.decided || state.bundle !== bundleOf(career.player.season)) return false;
  if (state.lateAllowed && !isPreseason(career.player.season)) return true;
  return isPreseason(career.player.season) && career.player.day >= DAYS_PER_SEASON;
}

/** 리그 공식전 한 판의 기록 (main.ts 가 배틀이 끝날 때 만든다) */
export interface SponsorGameRecord {
  result: 'W' | 'L' | 'D';
  /** 그 판에 내가 낸 포켓몬의 타입들 (마리마다) */
  playerTypes: string[][];
  /** 내 포켓몬이 쓰러뜨린 상대: 도구를 지녔는지 · 메가진화했는지 */
  kos: Array<{ item: boolean; mega: boolean }>;
  /** 판에 걸린 시간(초) */
  seconds: number;
}

const COUNTERS: Record<string, (game: SponsorGameRecord) => number> = {
  silph: (g) => g.kos.filter((ko) => ko.item).length,
  fighters: (g) => g.kos.filter((ko) => !ko.item).length,
  devon: (g) => g.kos.filter((ko) => ko.mega).length,
  bikers: (g) => (g.result === 'W' && g.seconds <= QUICK_WIN_SECONDS ? 1 : 0),
};

function addProgress(career: CareerSaveV1, state: SponsorState, id: string, amount: number, payouts: SponsorPayout[]): { career: CareerSaveV1; state: SponsorState } {
  if (amount <= 0) return { career, state };
  const value = (state.progress[id] ?? 0) + amount;
  let nextState: SponsorState = { ...state, progress: { ...state.progress, [id]: value } };
  let next = career;
  const def = sponsorDef(id);
  if (def && id !== 'center' && value >= def.target) {
    const paid = pay(next, nextState, id);
    next = paid.career;
    nextState = paid.state;
    if (paid.payout) payouts.push(paid.payout);
  }
  return { career: next, state: nextState };
}

/** 정규시즌 리그 공식전 한 판을 기록한다. 계약한 스폰서만 진행되고, 채우면 바로 지급 */
export function recordSponsorGame(career: CareerSaveV1, game: SponsorGameRecord): { career: CareerSaveV1; payouts: SponsorPayout[] } {
  let state = career.sponsor;
  if (!state || isPreseason(career.player.season) || state.bundle !== bundleOf(career.player.season)) return { career, payouts: [] };
  const payouts: SponsorPayout[] = [];
  let next = career;
  // 진행은 계약 여부와 상관없이 세어 두고(현황에서 보인다), 지급은 계약한 스폰서만
  for (const [id, count] of Object.entries(COUNTERS)) {
    ({ career: next, state } = addProgress(next, state, id, count(game), payouts));
  }
  const maniaCount = game.playerTypes.filter((types) => types.some((type) => state!.maniaTypes.includes(type))).length;
  ({ career: next, state } = addProgress(next, state, 'mania', maniaCount, payouts));
  const streak = game.result === 'W' ? state.streak + 1 : 0;
  state = { ...state, streak };
  if (streak >= 4 && (state.progress.frontier ?? 0) < 1) ({ career: next, state } = addProgress(next, state, 'frontier', 1, payouts));
  return { career: withUpdatedAt({ ...next, sponsor: state }), payouts };
}

/** 정규 리그전 시리즈가 끝났을 때 (2:0 완승이면 배틀타워 +1) */
export function recordSponsorSeries(career: CareerSaveV1, results: readonly string[]): { career: CareerSaveV1; payouts: SponsorPayout[] } {
  const state = career.sponsor;
  if (!state || isPreseason(career.player.season) || state.bundle !== bundleOf(career.player.season)) return { career, payouts: [] };
  if (!(results.length === 2 && results[0] === 'W' && results[1] === 'W')) return { career, payouts: [] };
  const payouts: SponsorPayout[] = [];
  const done = addProgress(career, state, 'tower', 1, payouts);
  return { career: withUpdatedAt({ ...done.career, sponsor: done.state }), payouts };
}

/** 정규시즌에 부상이 생겼을 때 (포켓몬센터 연합) */
export function recordSponsorInjuries(career: CareerSaveV1, count: number): CareerSaveV1 {
  const state = career.sponsor;
  if (count <= 0 || !state || isPreseason(career.player.season) || state.bundle !== bundleOf(career.player.season)) return career;
  return { ...career, sponsor: { ...state, injuries: state.injuries + count, progress: { ...state.progress, center: state.injuries + count } } };
}

/** 슬롯 확장 구매 */
export function buySponsorSlot(career: CareerSaveV1): CareerSaveV1 | null {
  const level = Math.max(0, Math.floor(career.sponsorUpgrades?.slots ?? 0));
  const price = SPONSOR_SLOT_PRICES[level];
  if (price === undefined || career.player.money < price) return null;
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - price },
    sponsorUpgrades: { slots: level + 1 },
  });
}
