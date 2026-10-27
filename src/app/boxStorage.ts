// 박스·목장 보관 규칙 (박스 화면 src/ui/boxScreen.ts 와 사파리 포획 addCaught 가 쓴다).
// - 목장 = career.party (순서 있는 id 목록, 빈칸 없음). 수용량은 트레이너 등급별(RANCH_CAPACITY). 늘 한 마리 이상.
// - 박스 = career.boxes, 박스마다 30칸(6×5). 칸 자리가 의미 있으므로 빈칸은 '' 로 둔다(배열 길이 30).
//   옛 세이브의 짧은 배열(앞에서부터 채운 id 목록)은 normalizeBoxes 가 30칸으로 늘린다.
// - 박스는 '차면 늘어난다'(사용자 결정 2026-10-20): 마지막 박스까지 빈칸이 없으면 빈 박스를 하나 더 붙인다.
import type { CareerSaveV1 } from '../shared/types';
import { withUpdatedAt } from './career';
import { BOX_SIZE, ranchCapacity } from './safariCatch';
import { rosterBoxBlock } from './leagueEntry';

/** 포켓몬 한 자리: 목장 n번째 / 박스 b 의 n번째 칸 */
export type BoxSpot = { area: 'ranch'; index: number } | { area: 'box'; box: number; index: number };

/**
 * 박스를 30칸 배열로 맞춘다: 모자란 칸은 '', 세이브에 없는 id 는 지우고, 같은 id 가 두 번이면 뒤의 것을 지운다.
 * 박스가 없거나 모든 박스가 가득하면 빈 박스를 하나 붙인다.
 */
export function normalizeBoxes(career: CareerSaveV1): string[][] {
  const known = new Set(career.owned.map((mon) => mon.id));
  const party = new Set(career.party);
  const seen = new Set<string>();
  const boxes = career.boxes.map((box) => {
    const slots = Array.from({ length: BOX_SIZE }, (_, i) => {
      const id = box[i] ?? '';
      if (!id || !known.has(id) || party.has(id) || seen.has(id)) return '';
      seen.add(id);
      return id;
    });
    return slots;
  });
  if (boxes.length === 0 || boxes.every((box) => box.every((id) => id))) {
    boxes.push(Array.from({ length: BOX_SIZE }, () => ''));
  }
  return boxes;
}

/** 박스에 넣는다: 앞 박스부터 첫 빈칸에. 빈칸이 없으면 새 박스 (그 뒤 또 빈 박스가 붙는다). */
export function putInBox(boxes: string[][], id: string): string[][] {
  const next = boxes.map((box) => [...box]);
  for (const box of next) {
    const empty = box.indexOf('');
    if (empty >= 0) {
      box[empty] = id;
      return next;
    }
  }
  const box = Array.from({ length: BOX_SIZE }, () => '');
  box[0] = id;
  next.push(box);
  return next;
}

/** 그 자리에 있는 포켓몬 id ('' = 빈칸) */
export function idAt(career: CareerSaveV1, boxes: string[][], spot: BoxSpot): string {
  if (spot.area === 'ranch') return career.party[spot.index] ?? '';
  return boxes[spot.box]?.[spot.index] ?? '';
}

export interface MoveResult {
  career: CareerSaveV1;
  /** 옮기지 못한 까닭 (있으면 career 는 그대로) */
  error?: string;
}

/**
 * from 의 포켓몬을 to 로 옮긴다. to 에 포켓몬이 있으면 서로 바꾼다.
 * - 목장 빈칸으로 넣기: 목장 수가 수용량이면 안 된다 ('목장이 가득 찼습니다').
 * - 목장에서 박스 빈칸으로 빼기: 목장이 한 마리면 안 된다 ('목장에는 한 마리 이상 있어야 합니다').
 * - 목장 안에서는 순서를 바꾼다(빈칸으로 놓으면 맨 뒤로).
 */
export function moveMon(career: CareerSaveV1, from: BoxSpot, to: BoxSpot): MoveResult {
  const boxes = normalizeBoxes(career);
  const party = [...career.party];
  const moving = idAt(career, boxes, from);
  if (!moving) return { career };
  const target = idAt(career, boxes, to);
  const same =
    from.area === to.area &&
    from.index === to.index &&
    (from.area === 'ranch' || (to.area === 'box' && from.box === to.box));
  if (same) return { career };
  const capacity = ranchCapacity(career.player.rank);
  // 탐험중·입원중인 포켓몬은 박스에 넣을 수 없다 (목장 → 박스, 맞바꾸기 포함, 2026-10-26)
  const toBox = from.area === 'ranch' && to.area === 'box' ? moving : from.area === 'box' && to.area === 'ranch' ? target : '';
  const busy = toBox ? boxBlockReason(career, toBox) : null;
  if (busy) return { career, error: busy };

  if (from.area === 'ranch' && to.area === 'ranch') {
    if (target) {
      party[from.index] = target;
      party[to.index] = moving;
    } else {
      party.splice(from.index, 1);
      party.push(moving);
    }
  } else if (from.area === 'box' && to.area === 'box') {
    boxes[from.box][from.index] = target;
    boxes[to.box][to.index] = moving;
  } else if (from.area === 'box' && to.area === 'ranch') {
    if (target) {
      party[to.index] = moving;
      boxes[from.box][from.index] = target;
    } else {
      if (party.length >= capacity) return { career, error: `목장이 가득 찼습니다 (${capacity}마리)` };
      party.push(moving);
      boxes[from.box][from.index] = '';
    }
  } else if (from.area === 'ranch' && to.area === 'box') {
    if (target) {
      party[from.index] = target;
      boxes[to.box][to.index] = moving;
    } else {
      if (party.length <= 1) return { career, error: '목장에는 한 마리 이상 있어야 합니다' };
      party.splice(from.index, 1);
      boxes[to.box][to.index] = moving;
    }
  }
  const next = { ...career, party };
  return { career: withUpdatedAt({ ...next, boxes: normalizeBoxes({ ...next, boxes }) }) };
}

/** 박스에 넣을 수 없는 까닭 (탐험중·입원중·리그 로스터), 넣을 수 있으면 null */
export function boxBlockReason(career: CareerSaveV1, id: string): string | null {
  const mon = career.owned.find((entry) => entry.id === id);
  if (!mon) return null;
  if (mon.exploring || career.exploration?.monId === id || career.explorations?.some((state) => state.monId === id)) {
    return '탐험중인 포켓몬은 박스에 넣을 수 없습니다';
  }
  if ((mon.hospitalTurns ?? 0) > 0) return '입원중인 포켓몬은 박스에 넣을 수 없습니다';
  // 정규시즌 리그 로스터 9마리는 박스에 넣을 수 없다 (2026-10-27)
  return rosterBoxBlock(career, id);
}

/** 이 포켓몬이 어디 있는지 (없으면 null) */
export function findSpot(career: CareerSaveV1, boxes: string[][], id: string): BoxSpot | null {
  const r = career.party.indexOf(id);
  if (r >= 0) return { area: 'ranch', index: r };
  for (let b = 0; b < boxes.length; b++) {
    const i = boxes[b].indexOf(id);
    if (i >= 0) return { area: 'box', box: b, index: i };
  }
  return null;
}
