// 프리배틀 전용 맵 목록 (2026-10-24, 개발자 모드 '프리배틀' 탭).
// - 0개: 선택 화면에서 고른 맵 그대로.
// - 1개: 항상 그 맵.
// - 2개 이상: 프리배틀을 시작할 때마다 무작위로 하나.
import { mapList, type MapDef } from './maps';

const STORAGE_KEY = 'pbl.free-battle-maps';
const DATA_URL = 'assets/data/free_battle_maps.json';
const SAVE_URL = '/__dev/free-battle-maps';

let cached: string[] | null = null;

export async function loadFreeBattleMaps(): Promise<string[]> {
  if (cached) return [...cached];
  try {
    const response = await fetch(new URL(DATA_URL, document.baseURI), { cache: 'no-store' });
    if (response.ok) {
      const body = (await response.json()) as { maps?: unknown } | unknown[];
      const rows = Array.isArray(body) ? body : body?.maps;
      if (Array.isArray(rows)) {
        const fileKeys = rows.filter((key): key is string => typeof key === 'string');
        if (fileKeys.length > 0) {
          cached = fileKeys;
          return [...cached];
        }
      }
    }
  } catch {
    // 파일이 없으면 아래 localStorage 로 간다.
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const rows = raw ? (JSON.parse(raw) as unknown) : [];
    cached = Array.isArray(rows) ? rows.filter((key): key is string => typeof key === 'string') : [];
  } catch {
    cached = [];
  }
  return [...cached];
}

export async function saveFreeBattleMaps(keys: readonly string[]): Promise<void> {
  const unique = [...new Set(keys)];
  cached = unique;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
  } catch {
    // 저장 공간을 못 쓰면 이번 세션에서만 적용된다.
  }
  try {
    await fetch(SAVE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maps: unique }),
    });
  } catch {
    // 개발 서버가 아니면 파일 저장은 건너뛴다.
  }
}

/** 프리배틀에서 쓸 맵. 설정이 없으면 null (현재 맵 유지). */
export async function pickFreeBattleMap(): Promise<MapDef | null> {
  const keys = await loadFreeBattleMaps();
  if (keys.length === 0) return null;
  const allowed = new Set(keys);
  const maps = mapList().filter((map) => allowed.has(map.key));
  if (maps.length === 0) return null;
  return maps[Math.min(maps.length - 1, Math.floor(Math.random() * maps.length))];
}