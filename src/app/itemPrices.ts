import { ASSET_BASE } from '../assets/roster';
import { FENCE_PRICES } from './facilityItems';

export type ItemPrices = Record<string, number>;

/** 상점·아이템 설정에서 빼는 몬스터볼류 (일반 도구 분류에 들어 있지만 상점 판매 대상이 아니다). */
export const MONSTER_BALL_IDS = new Set([
  'beastball', 'diveball', 'dreamball', 'duskball', 'fastball', 'friendball', 'greatball',
  'healball', 'heavyball', 'levelball', 'loveball', 'lureball', 'luxuryball', 'masterball',
  'moonball', 'nestball', 'netball', 'pokeball', 'premierball', 'quickball', 'repeatball',
  'safariball', 'sportball', 'timerball', 'ultraball',
]);

export function isMonsterBallItem(id: string): boolean {
  return MONSTER_BALL_IDS.has(id);
}

/** 특정 포켓몬을 진화시키는 도구 (상점 '진화' 탭). */
export const EVOLUTION_ITEM_IDS = new Set([
  'auspiciousarmor', 'chippedpot', 'crackedpot', 'dawnstone', 'duskstone', 'firestone',
  'icestone', 'leafstone', 'maliciousarmor', 'masterpieceteacup', 'metalalloy', 'moonstone',
  'ovalstone', 'prismscale', 'shinystone', 'sunstone', 'sweetapple', 'syrupyapple', 'tartapple',
  'thunderstone', 'unremarkableteacup', 'waterstone', 'linkingcord',
  // 통신교환 진화 도구 — 이 게임에서는 지니면 진화 (2026-10-26). 배틀 효과도 있는 왕의징표석·금속코트·예리한손톱·예리한이빨은 '배틀' 탭에 둔다
  'dragonscale', 'upgrade', 'dubiousdisc', 'protector', 'electirizer', 'magmarizer', 'reapercloth',
  'galaricacuff', 'galaricawreath',
  // 치고마 → 우라오스 족자 (2026-10-28)
  'scrollofdarkness', 'scrollofwaters',
  // 통신교환 진화 도구 (2026-10-29): 진주몽 · 슈쁘 · 나룸퍼프
  'deepseatooth', 'deepseascale', 'sachet', 'whippeddream',
  // 지역의 돌 · 피트블록 (2026-10-29)
  'alolastone', 'galarstone', 'hisuistone', 'peatblock', 'leaderscrest',
]);

export function isEvolutionItem(id: string): boolean {
  return EVOLUTION_ITEM_IDS.has(id);
}

/** 타입별 위력을 1.2배로 올리는 실크스카프류. */
export const TYPE_BOOST_ITEM_IDS = new Set([
  'silkscarf', 'charcoal', 'mysticwater', 'magnet', 'miracleseed', 'nevermeltice',
  'blackbelt', 'poisonbarb', 'softsand', 'sharpbeak', 'twistedspoon', 'silverpowder',
  'hardstone', 'spelltag', 'dragonfang', 'blackglasses', 'metalcoat', 'fairyfeather',
]);
export type ItemGrade = 'normal' | 'rare' | 'unique';
export type ItemGrades = Record<string, ItemGrade>;

export const ITEM_GRADES: { id: ItemGrade; ko: string }[] = [
  { id: 'normal', ko: '일반' },
  { id: 'rare', ko: '레어' },
  { id: 'unique', ko: '유니크' },
];

/** 메가스톤은 기본 유니크, 나머지는 일반. */
export function defaultItemGrade(
  kind: 'held' | 'berry' | 'megaStone' | 'egg' | 'consumable' | 'tm' | 'facility',
): ItemGrade {
  return kind === 'megaStone' ? 'unique' : 'normal';
}

export async function loadItemGrades(): Promise<ItemGrades> {
  try {
    const response = await fetch(`${ASSET_BASE}data/item_grades.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return {};
    const parsed = (await response.json()) as Partial<ItemGrades>;
    const grades: ItemGrades = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (value === 'normal' || value === 'rare' || value === 'unique') grades[id] = value;
    }
    return grades;
  } catch {
    return {};
  }
}

/** 상점 판매가 (0 = 판매 안 함). 개발자 모드 '아이템' 탭에서 저장한다. */
export async function loadItemPrices(): Promise<ItemPrices> {
  try {
    const response = await fetch(`${ASSET_BASE}data/item_prices.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return { ...FENCE_PRICES };
    const parsed = (await response.json()) as Partial<ItemPrices>;
    // 목장 시설(울타리) 기본 가격 — 파일에 따로 적어 두면 그 값이 먼저다 (2026-10-26)
    const prices: ItemPrices = { ...FENCE_PRICES };
    for (const [id, value] of Object.entries(parsed)) {
      const price = Number(value);
      if (Number.isFinite(price) && price >= 0 && price <= 10_000_000) prices[id] = Math.round(price);
    }
    return prices;
  } catch {
    return { ...FENCE_PRICES };
  }
}

/** 가격 표시 (0/없음 = 판매 안 함) */
export function itemPriceLabel(price: number | undefined): string {
  return price && price > 0 ? `${price.toLocaleString('ko-KR')}G` : '판매 안 함';
}
