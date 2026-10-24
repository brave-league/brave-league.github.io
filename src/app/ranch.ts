// 목장 동물 (2026-10-24, 자료/계획/친밀도, 농장 시스템.txt).
// - 기본 밀탱크 1마리. 종별 최대 3마리.
// - 홀수 날(1·3·5…)에 한 번씩 생산하고, 받기 전에는 다음 생산을 하지 않는다.
// - 동물은 포켓몬 개체가 아니다. 위치는 개발자 모드의 목장 배치 좌표를 쓴다.
import type {
  CareerSaveV1,
  RanchAnimal,
  RanchAnimalKind,
  RanchState,
} from '../shared/types';
import { addInventory } from './inventory';
import { withUpdatedAt } from './career';

export interface RanchKindDef {
  kind: RanchAnimalKind;
  ko: string;
  no: string;
  price: number;
  productId: string;
  productKo: string;
}

export const RANCH_KINDS: RanchKindDef[] = [
  { kind: 'miltank', ko: '밀탱크', no: '0241', price: 5000, productId: 'milk', productKo: '튼튼밀크' },
  { kind: 'mareep', ko: '메리프', no: '0179', price: 5000, productId: 'pluffyfur', productKo: '푹신한털' },
  { kind: 'porygon', ko: '폴리곤', no: '0137', price: 5000, productId: 'movemc', productKo: '기술머신' },
];

export const RANCH_MAX_PER_KIND = 3;
export const RANCH_PRICE_STEP = 5000;

export function ranchKindOf(kind: RanchAnimalKind): RanchKindDef {
  return RANCH_KINDS.find((entry) => entry.kind === kind) ?? RANCH_KINDS[0];
}

export function ranchOf(career: CareerSaveV1): RanchState {
  return { animals: [...(career.ranch?.animals ?? [])] };
}

export function ranchKindCount(career: CareerSaveV1, kind: RanchAnimalKind): number {
  return ranchOf(career).animals.filter((animal) => animal.kind === kind).length;
}

/** 옛 세이브에 목장이 없으면 기본 밀탱크 1마리를 넣는다 (한 번만 저장된다). */
export function ensureRanchDefaults(career: CareerSaveV1): CareerSaveV1 {
  if (career.ranch) return career;
  return withUpdatedAt({
    ...career,
    ranch: {
      animals: [{ id: 'ranch-miltank-1', kind: 'miltank', slot: 0, ready: false }],
    },
  });
}

/** 같은 종을 살 때마다 5,000 → 10,000 → 15,000G (기본 밀탱크 1마리는 이미 산 것으로 친다). */
export function ranchNextPrice(career: CareerSaveV1, kind: RanchAnimalKind): number {
  return RANCH_PRICE_STEP * (ranchKindCount(career, kind) + 1);
}

export function buyRanchAnimal(career: CareerSaveV1, kind: RanchAnimalKind): CareerSaveV1 | null {
  const state = ranchOf(career);
  if (state.animals.filter((animal) => animal.kind === kind).length >= RANCH_MAX_PER_KIND) return null;
  const price = ranchNextPrice(career, kind);
  if (career.player.money < price) return null;
  const used = new Set(state.animals.filter((animal) => animal.kind === kind).map((animal) => animal.slot));
  const slot = [0, 1, 2].find((index) => !used.has(index));
  if (slot === undefined) return null;
  const animal: RanchAnimal = {
    id: `ranch-${kind}-${Date.now().toString(36)}-${slot}`,
    kind,
    slot,
    ready: false,
  };
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - price },
    ranch: { animals: [...state.animals, animal] },
  });
}

/** 날짜가 바뀐 뒤 호출. 홀수 날에만, 아직 받지 않은 동물은 그대로 둔다. */
export function tickRanchProducts(career: CareerSaveV1): CareerSaveV1 {
  if (career.player.day <= 0 || career.player.day % 2 !== 1) return career;
  const state = ranchOf(career);
  if (state.animals.length === 0) return career;
  let changed = false;
  const animals = state.animals.map((animal) => {
    if (animal.ready) return animal;
    changed = true;
    return { ...animal, ready: true };
  });
  return changed ? withUpdatedAt({ ...career, ranch: { animals } }) : career;
}

export interface RanchProduct {
  productId: string;
  productKo: string;
  count: number;
}

export function readyRanchProducts(career: CareerSaveV1): RanchProduct[] {
  const counts = new Map<string, RanchProduct>();
  for (const animal of ranchOf(career).animals) {
    if (!animal.ready) continue;
    const def = ranchKindOf(animal.kind);
    const row = counts.get(def.productId) ?? {
      productId: def.productId,
      productKo: def.productKo,
      count: 0,
    };
    row.count += 1;
    counts.set(def.productId, row);
  }
  return [...counts.values()];
}

/** 오른쪽 아이콘을 눌렀을 때 그 생산품을 전부 받는다. */
export function collectRanchProducts(career: CareerSaveV1, productId: string): CareerSaveV1 | null {
  const def = RANCH_KINDS.find((entry) => entry.productId === productId);
  if (!def) return null;
  const state = ranchOf(career);
  const ready = state.animals.filter(
    (animal) => animal.ready && ranchKindOf(animal.kind).productId === productId,
  );
  if (ready.length === 0) return null;
  let next = withUpdatedAt({
    ...career,
    ranch: {
      animals: state.animals.map((animal) =>
        ready.some((row) => row.id === animal.id) ? { ...animal, ready: false } : animal,
      ),
    },
  });
  for (let i = 0; i < ready.length; i++) next = addInventory(next, def.productId);
  return next;
}
