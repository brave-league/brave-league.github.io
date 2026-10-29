// 커리어 세이브의 로컬 저장 계층 (IndexedDB).
// 계정이 없어도 게스트로 플레이할 수 있게 하고, JSON 내보내기/가져오기로 기기를 옮길 수 있게 한다.
// 계정 저장(서버)은 같은 CareerStore 인터페이스를 구현해 갈아 끼운다.

import type { CareerSaveV1, SaveFile, SaveSummary } from '../shared/types';
import { withDex } from './dex';

export const DEFAULT_SLOT = 0;
/** 세이브 하나의 JSON 상한. 서버 저장에서도 같은 값을 쓴다. */
export const MAX_SAVE_BYTES = 512 * 1024;

export interface CareerStore {
  list(): Promise<SaveSummary[]>;
  load(slot: number): Promise<CareerSaveV1 | null>;
  save(career: CareerSaveV1, slot?: number): Promise<void>;
  delete(slot: number): Promise<void>;
  export(slot: number): Promise<SaveFile>;
  import(file: SaveFile, slot?: number): Promise<CareerSaveV1>;
}

const DEFAULT_DB_NAME = 'pbl-career';
const DB_VERSION = 1;
const STORE = 'saves';

/** 게스트(로그인 없음) 세이브 DB 이름 */
export function guestDbName(): string {
  return DEFAULT_DB_NAME;
}

/** 계정별 로컬 캐시 DB 이름. 같은 브라우저에서 여러 Google 계정을 섞지 않는다. */
export function accountDbName(userId: string): string {
  return `${DEFAULT_DB_NAME}-user-${userId}`;
}

interface StoredSave {
  slot: number;
  career: CareerSaveV1;
}

const dbPromises = new Map<string, Promise<IDBDatabase>>();

function openDb(dbName: string): Promise<IDBDatabase> {
  const existing = dbPromises.get(dbName);
  if (existing) return existing;
  const promise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('이 브라우저에서는 IndexedDB를 쓸 수 없습니다.'));
      return;
    }
    const request = indexedDB.open(dbName, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'slot' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB를 열지 못했습니다.'));
    request.onblocked = () => reject(new Error('다른 탭이 저장 공간을 붙잡고 있습니다.'));
  });
  dbPromises.set(dbName, promise);
  return promise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('저장 공간 요청이 실패했습니다.'));
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 세이브 모양을 최소한으로 검사한다. 서버에서 온 값도 반드시 이 검사를 거친다. */
export function validateCareer(value: unknown): asserts value is CareerSaveV1 {
  if (!isRecord(value)) throw new SaveFormatError('세이브 데이터가 객체가 아닙니다.');
  if (value.version !== 1) {
    throw new SaveFormatError(
      typeof value.version === 'number' && value.version > 1
        ? '더 새로운 버전의 세이브입니다. 게임을 업데이트해 주세요.'
        : '알 수 없는 세이브 버전입니다.',
    );
  }
  if (typeof value.saveId !== 'string' || value.saveId.length === 0) {
    throw new SaveFormatError('세이브 ID가 없습니다.');
  }
  if (typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') {
    throw new SaveFormatError('세이브 시각이 없습니다.');
  }
  const player = value.player;
  if (!isRecord(player) || typeof player.name !== 'string') {
    throw new SaveFormatError('플레이어 정보가 없습니다.');
  }
  if (!Array.isArray(value.owned) || !Array.isArray(value.party) || !Array.isArray(value.boxes)) {
    throw new SaveFormatError('포켓몬 목록이 없습니다.');
  }
  if (!isRecord(value.league) || !Array.isArray(value.league.schedule)) {
    throw new SaveFormatError('리그 정보가 없습니다.');
  }
  if (!isRecord(value.flags)) throw new SaveFormatError('플래그 정보가 없습니다.');
  if (JSON.stringify(value).length > MAX_SAVE_BYTES) {
    throw new SaveFormatError('세이브가 너무 큽니다.');
  }
}

export class SaveFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveFormatError';
  }
}

/** 지금 시각을 ISO 문자열로 */
export function nowIso(): string {
  return new Date().toISOString();
}

/** 저장할 때마다 updatedAt을 새로 찍는다. */
export function touchCareer(career: CareerSaveV1): CareerSaveV1 {
  return { ...career, updatedAt: nowIso() };
}

export function summaryOf(slot: number, career: CareerSaveV1): SaveSummary {
  return {
    slot,
    saveId: career.saveId,
    playerName: career.player.name,
    createdAt: career.createdAt,
    updatedAt: career.updatedAt,
  };
}

/** 이 기기(브라우저)에만 저장하는 게스트/계정 캐시 저장소 */
export class LocalCareerStore implements CareerStore {
  constructor(private readonly dbName: string = DEFAULT_DB_NAME) {}

  async list(): Promise<SaveSummary[]> {
    const db = await openDb(this.dbName);
    const tx = db.transaction(STORE, 'readonly');
    const rows = await requestToPromise(tx.objectStore(STORE).getAll() as IDBRequest<StoredSave[]>);
    return rows
      .map((row) => summaryOf(row.slot, row.career))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async load(slot: number): Promise<CareerSaveV1 | null> {
    const db = await openDb(this.dbName);
    const tx = db.transaction(STORE, 'readonly');
    const row = await requestToPromise(
      tx.objectStore(STORE).get(slot) as IDBRequest<StoredSave | undefined>,
    );
    if (!row) return null;
    validateCareer(row.career);
    return row.career;
  }

  async save(input: CareerSaveV1, slot = DEFAULT_SLOT): Promise<void> {
    // 도감 기록: 저장할 때마다 지금 가진 포켓몬을 더한다 (2026-10-29)
    const career = withDex(input);
    validateCareer(career);
    const db = await openDb(this.dbName);
    const tx = db.transaction(STORE, 'readwrite');
    const value: StoredSave = { slot, career };
    // 트랜잭션 완료 핸들러는 요청을 넣기 전에 붙여야 한다. 요청 성공 뒤에 붙이면
    // 이미 complete가 지나가서 영원히 기다릴 수 있다.
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('세이브를 쓰지 못했습니다.'));
      tx.onabort = () => reject(tx.error ?? new Error('세이브 쓰기가 취소되었습니다.'));
    });
    await requestToPromise(tx.objectStore(STORE).put(value));
    await done;
  }

  async delete(slot: number): Promise<void> {
    const db = await openDb(this.dbName);
    const tx = db.transaction(STORE, 'readwrite');
    await requestToPromise(tx.objectStore(STORE).delete(slot));
  }

  async export(slot: number): Promise<SaveFile> {
    const career = await this.load(slot);
    if (!career) throw new SaveFormatError('내보낼 세이브가 없습니다.');
    return { kind: 'pbl-save', formatVersion: 1, exportedAt: nowIso(), career };
  }

  async import(file: SaveFile, slot = DEFAULT_SLOT): Promise<CareerSaveV1> {
    if (!isRecord(file) || file.kind !== 'pbl-save' || file.formatVersion !== 1) {
      throw new SaveFormatError('세이브 파일 형식이 아닙니다.');
    }
    validateCareer(file.career);
    const career = touchCareer(file.career);
    const db = await openDb(this.dbName);
    const tx = db.transaction(STORE, 'readwrite');
    // 쓰기가 실제로 끝난 뒤 돌려준다 (불러오자마자 [게스트로 플레이]를 눌러도 새 세이브를 읽게, 2026-10-28)
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('세이브를 쓰지 못했습니다.'));
      tx.onabort = () => reject(tx.error ?? new Error('세이브 쓰기가 취소되었습니다.'));
    });
    await requestToPromise(tx.objectStore(STORE).put({ slot, career } satisfies StoredSave));
    await done;
    return career;
  }
}

/** 내보낸 세이브를 파일로 내려받는다. */
export function downloadSaveFile(file: SaveFile, fileName?: string): void {
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName ?? `pbl-save-${file.exportedAt.slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** 사용자가 고른 JSON 파일을 읽어 SaveFile로 만든다. */
export async function readSaveFile(file: File): Promise<SaveFile> {
  if (file.size > MAX_SAVE_BYTES * 2) throw new SaveFormatError('세이브 파일이 너무 큽니다.');
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SaveFormatError('JSON을 읽지 못했습니다.');
  }
  if (!isRecord(parsed) || parsed.kind !== 'pbl-save' || parsed.formatVersion !== 1) {
    throw new SaveFormatError('POKEMON BRAVE LEAGUE 세이브 파일이 아닙니다.');
  }
  validateCareer(parsed.career);
  return parsed as unknown as SaveFile;
}
