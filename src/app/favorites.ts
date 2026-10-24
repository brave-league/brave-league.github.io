import type { CareerSaveV1, OwnedPokemon } from '../shared/types';

/** 즐겨찾기한 포켓몬을 앞으로, 나머지는 원래 순서 그대로. */
export function favoritesFirst(mons: OwnedPokemon[]): OwnedPokemon[] {
  return [...mons].sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)));
}

export function toggleFavorite(career: CareerSaveV1, monId: string): CareerSaveV1 {
  const owned = career.owned.map((mon) => (mon.id === monId ? { ...mon, favorite: !mon.favorite } : mon));
  return { ...career, updatedAt: new Date().toISOString(), owned };
}
