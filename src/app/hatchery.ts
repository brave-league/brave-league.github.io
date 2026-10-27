// 알 부화장 (2026-10-24, 자료/계획/알 시스템.txt).
// - 부화 일수는 날짜가 바뀔 때만 줄어든다. 종·개체값·이로치는 알을 넣을 때가 아니라 부화할 때 뽑는다.
// - 알은 가방의 '알' 분류에 쌓이고, 둥지에 넣으면 하나를 소모한다.
import type { RosterEntry } from '../assets/roster';
import { createWildOwned, normalizeOwned, ownedStats, withUpdatedAt } from './career';
import { DAYS_PER_SEASON } from './gameTime';
import { expProfileOf } from '../game/exp';
import { STAT_KEYS, toStatBlock, type StatKey } from '../game/build';
import { addCaught } from './safariCatch';
import { inventoryOf, removeInventory } from './inventory';
import type {
  CareerSaveV1,
  HatcheryEgg,
  HatcheryState,
  HatcheryUpgrades,
  OwnedPokemon,
} from '../shared/types';

export type HatcheryUpgradeId = 'temperature' | 'nest' | 'environment';

export interface HatcheryUpgradeLevel {
  level: number;
  effect: string;
  price: number;
}

export interface HatcheryUpgradeCategory {
  id: HatcheryUpgradeId;
  ko: string;
  desc: string;
  levels: HatcheryUpgradeLevel[];
}

export const HATCHERY_UPGRADE_CATEGORIES: HatcheryUpgradeCategory[] = [
  {
    id: 'temperature',
    ko: '온도 조절',
    desc: '포켓몬 알이 부화할 시간을 줄입니다.',
    levels: [
      { level: 0, effect: '기본 3일', price: 0 },
      { level: 1, effect: '부화 일수 -1 (2일)', price: 10000 },
      { level: 2, effect: '부화 일수 -2 (1일)', price: 20000 },
    ],
  },
  {
    id: 'nest',
    ko: '둥지 추가',
    desc: '포켓몬 알 둥지의 개수를 늘립니다.',
    levels: [
      { level: 0, effect: '기본 1칸', price: 0 },
      { level: 1, effect: '둥지 +1 (2칸)', price: 10000 },
      { level: 2, effect: '둥지 +2 (3칸)', price: 20000 },
    ],
  },
  {
    id: 'environment',
    ko: '부화환경 조성',
    desc: '포켓몬 알에서 고품질 개체가 나올 확률을 올립니다.',
    levels: [
      { level: 0, effect: '3V 70 · 4V 15 · 5V 10 · 6V 5', price: 0 },
      { level: 1, effect: '고품질 +5% (65/18/12/5)', price: 5000 },
      { level: 2, effect: '고품질 +10% (60/20/13/7)', price: 10000 },
      { level: 3, effect: '고품질 +15% (55/23/15/7)', price: 15000 },
    ],
  },
];

/** 이로치 확률: 사파리 1/512의 2배 (사용자 지시) */
export const EGG_SHINY_RATE = 1 / 256;
/** 부화 최소 일수 */
export const HATCHERY_BASE_DAYS = 3;
export const HATCHERY_SLOTS_BASE = 1;

export function hatcheryUpgradesOf(career: CareerSaveV1): HatcheryUpgrades {
  return career.hatcheryUpgrades ?? { temperature: 0, nest: 0, environment: 0 };
}

export function hatcheryLevel(career: CareerSaveV1, id: HatcheryUpgradeId): number {
  const max = id === 'environment' ? 3 : 2;
  return Math.max(0, Math.min(max, hatcheryUpgradesOf(career)[id] ?? 0));
}

export function hatcheryNextLevel(
  career: CareerSaveV1,
  id: HatcheryUpgradeId,
): HatcheryUpgradeLevel | null {
  const category = HATCHERY_UPGRADE_CATEGORIES.find((item) => item.id === id)!;
  return category.levels[hatcheryLevel(career, id) + 1] ?? null;
}

export function buyHatcheryUpgrade(career: CareerSaveV1, id: HatcheryUpgradeId): CareerSaveV1 | null {
  const next = hatcheryNextLevel(career, id);
  if (!next || career.player.money < next.price) return null;
  const hatcheryUpgrades: HatcheryUpgrades = {
    ...hatcheryUpgradesOf(career),
    [id]: next.level,
  };
  // 온도 조절은 이미 올린 알에도 바로 적용한다 (남은 날짜가 1일 줄어든다).
  let hatchery = career.hatchery;
  if (id === 'temperature' && hatchery) {
    const today = hatcheryDayNumber(career.player);
    const eggs = hatchery.eggs.map((egg) => {
      const hatchAt = Math.max(today + 1, (Math.max(1, egg.hatchSeason) - 1) * DAYS_PER_SEASON + egg.hatchDay - 1);
      return {
        ...egg,
        hatchSeason: Math.floor((hatchAt - 1) / DAYS_PER_SEASON) + 1,
        hatchDay: ((hatchAt - 1) % DAYS_PER_SEASON) + 1,
      };
    });
    hatchery = { eggs };
  }
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - next.price },
    hatcheryUpgrades,
    ...(hatchery ? { hatchery } : {}),
  });
}

export function hatcherySlotCount(career: CareerSaveV1): number {
  return HATCHERY_SLOTS_BASE + hatcheryLevel(career, 'nest');
}

export function hatcheryDays(career: CareerSaveV1): number {
  return Math.max(1, HATCHERY_BASE_DAYS - hatcheryLevel(career, 'temperature'));
}

/** 3V/4V/5V/6V 확률 (부화환경 조성). 사용자 선택: 고품질 비율 유지. */
const IV_TABLES: Record<number, readonly [number, number, number, number]> = {
  0: [0.7, 0.15, 0.1, 0.05],
  1: [0.65, 0.18, 0.12, 0.05],
  2: [0.6, 0.2, 0.13, 0.07],
  3: [0.55, 0.23, 0.15, 0.07],
};

export function eggIvRates(career: CareerSaveV1): readonly [number, number, number, number] {
  return IV_TABLES[hatcheryLevel(career, 'environment')] ?? IV_TABLES[0];
}

/** 절대 날짜: 계절이 바뀌어도 부화일을 셀 수 있게 한다. */
export function hatcheryDayNumber(player: { season: number; day: number }): number {
  return (Math.max(1, player.season) - 1) * DAYS_PER_SEASON + player.day;
}

export function hatcheryEggs(career: CareerSaveV1): HatcheryState {
  return { eggs: [...(career.hatchery?.eggs ?? [])] };
}

export function hatcheryRemainingDays(career: CareerSaveV1, egg: HatcheryEgg): number {
  const hatchAt = (Math.max(1, egg.hatchSeason) - 1) * DAYS_PER_SEASON + egg.hatchDay;
  return Math.max(0, hatchAt - hatcheryDayNumber(career.player));
}

export function hatcherySetEgg(career: CareerSaveV1, slot: number): CareerSaveV1 | null {
  if (!Number.isInteger(slot) || slot < 0 || slot >= hatcherySlotCount(career)) return null;
  if ((inventoryOf(career).egg ?? 0) <= 0) return null;
  const eggs = hatcheryEggs(career).eggs;
  if (eggs.some((egg) => egg.slot === slot)) return null;
  const next = removeInventory(career, 'egg');
  const start = { season: next.player.season, day: next.player.day };
  const hatchNumber = hatcheryDayNumber(start) + hatcheryDays(next);
  const hatchSeason = Math.floor((hatchNumber - 1) / DAYS_PER_SEASON) + 1;
  const hatchDay = ((hatchNumber - 1) % DAYS_PER_SEASON) + 1;
  const egg: HatcheryEgg = {
    id: newId(),
    slot,
    startSeason: start.season,
    startDay: start.day,
    hatchSeason,
    hatchDay,
  };
  return withUpdatedAt({
    ...next,
    hatchery: { eggs: [...eggs, egg] },
  });
}

export interface HatchedEgg {
  monId: string;
  name: string;
  entry: RosterEntry;
  ivCount: number;
  shiny: boolean;
}

export interface HatchResult {
  career: CareerSaveV1;
  hatched: HatchedEgg[];
}

/** 날짜가 바뀐 뒤 호출. 부화일이 된 알을 모두 부화시킨다. */
export function hatchDueEggs(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
  rng: () => number = Math.random,
  now: Date = new Date(),
): HatchResult {
  const eggs = hatcheryEggs(career).eggs;
  if (eggs.length === 0) return { career, hatched: [] };
  const pool = eggPool(byKey);
  if (pool.length === 0) return { career, hatched: [] };
  const today = hatcheryDayNumber(career.player);
  const due = eggs.filter(
    (egg) => (Math.max(1, egg.hatchSeason) - 1) * DAYS_PER_SEASON + egg.hatchDay <= today,
  );
  if (due.length === 0) return { career, hatched: [] };
  let next = career;
  const hatched: HatchedEgg[] = [];
  const dueIds = new Set(due.map((egg) => egg.id));
  next = { ...next, hatchery: { eggs: eggs.filter((egg) => !dueIds.has(egg.id)) } };
  for (let i = 0; i < due.length; i++) {
    const entry = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
    const mon = createHatchedOwned(next, entry, rng, now);
    const caught = addCaught(next, mon, entry, now);
    next = caught.career;
    const ivCount = STAT_KEYS.filter((key) => mon.ivs?.[key] === 31).length;
    hatched.push({
      monId: caught.mon.id,
      name: caught.mon.nickname || entry.ko,
      entry,
      ivCount,
      shiny: caught.mon.shiny,
    });
  }
  return { career: withUpdatedAt(next), hatched };
}

/** 알에서 나올 수 있는 종: 미진화체(진화 전이 없는 종) 중 전설·환상·울트라비스트 제외. */
export function eggPool(byKey: Map<string, RosterEntry>): RosterEntry[] {
  return [...byKey.values()]
    .filter((entry) => {
      if (!entry.available) return false;
      const profile = expProfileOf(entry);
      return profile.wild !== false && !profile.prevo;
    })
    .sort((a, b) => a.no.localeCompare(b.no));
}

function createHatchedOwned(
  career: CareerSaveV1,
  entry: RosterEntry,
  rng: () => number,
  now: Date,
): OwnedPokemon {
  const mon = createWildOwned(entry, 1, now);
  const table = eggIvRates(career);
  const roll = rng();
  let acc = 0;
  let ivCount = 3;
  for (let i = 0; i < table.length; i++) {
    acc += table[i];
    if (roll < acc) {
      ivCount = i + 3;
      break;
    }
  }
  const keys = [...STAT_KEYS] as StatKey[];
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  const perfect = new Set(keys.slice(0, ivCount));
  mon.ivs = toStatBlock(STAT_KEYS.map((key) => (perfect.has(key) ? 31 : Math.floor(rng() * 31))));
  mon.shiny = rng() < EGG_SHINY_RATE;
  mon.friendship = 0;
  mon.hp = ownedStats(entry, normalizeOwned(mon, entry)).hp;
  return mon;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `egg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
