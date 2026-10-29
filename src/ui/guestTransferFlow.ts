// 구글 로그인에서 돌아온 뒤 게스트 세이브를 계정으로 옮기는 확인 흐름 (2026-10-29, src/app/guestTransfer.ts).
// 'account' = 계정 세이브로 들어간다 (옮겼거나 계정 세이브를 골랐다). 'cancel' = 아무것도 바꾸지 않고 게스트로 돌아간다.
// 계정 세이브가 있는지·무엇인지는 서버 세이브(revision 포함)를 기준으로 본다. 덮어쓰기는 사용자가 비교 창에서 본 그 revision 일 때만 하고,
// 그 세이브를 먼저 클라우드 백업 칸에 남긴다. 그 사이 다른 기기가 저장했으면 다시 비교 창을 띄운다.
import type { AuthProfile, CareerSaveV1 } from '../shared/types';
import {
  clearSaveReset,
  SaveConflictError,
  type RemoteCareerStore,
  type RemoteSave,
  type SyncedCareerStore,
} from '../app/cloudSave';
import { DEFAULT_SLOT, guestDbName, LocalCareerStore, touchCareer } from '../app/save';
import { newId } from '../app/career';
import {
  BACKUP_SLOT,
  clearGuestTransfer,
  describeCareer,
  isMovedGuest,
  markMoved,
  withoutMoved,
  type GuestTransferPending,
} from '../app/guestTransfer';
import { alertSky, confirmSky } from './skyDialog';

export type GuestTransferResult = 'account' | 'cancel';

/** 다른 기기가 계속 저장해 비교가 어긋날 때 다시 묻는 횟수 */
const MAX_ROUNDS = 3;

export async function runGuestTransfer(options: {
  pending: GuestTransferPending;
  profile: AuthProfile;
  synced: SyncedCareerStore;
  remote: RemoteCareerStore;
  parent?: HTMLElement;
}): Promise<GuestTransferResult> {
  const { pending, profile, synced, remote } = options;
  const parent = options.parent ?? document.body;
  // 다시 불러와도 같은 창이 되풀이되지 않게 먼저 지운다 (실패하면 설정에서 다시 누른다)
  clearGuestTransfer();
  const guestStore = new LocalCareerStore(guestDbName());
  const guest = await guestStore.load(DEFAULT_SLOT).catch(() => null);
  if (!guest || guest.saveId !== pending.saveId || isMovedGuest(guest)) {
    await alertSky('옮길 게스트 세이브를 찾지 못했어요.\n게스트 세이브는 바뀌지 않았어요.', parent);
    return 'cancel';
  }
  const account = profile.displayName || profile.email || '구글 계정';
  try {
    // 계정의 로컬 캐시·클라우드를 먼저 맞춘다 (다른 기기에서 초기화한 세이브 정리, 이 기기에만 있던 계정 세이브 올리기)
    await synced.sync();
    for (let round = 0; round < MAX_ROUNDS; round++) {
      // 서버에 있는 계정 세이브가 기준. 못 읽으면(오프라인) 예외 → 아무것도 바꾸지 않고 취소
      const seen = await remote.load(DEFAULT_SLOT);
      // 이 기기의 계정 캐시에 서버에 못 올린 진행이 있으면(동기화 실패) 그 진행이 백업 없이 사라질 수 있어 멈춘다
      const cached = await synced.load(DEFAULT_SLOT);
      if (cached && (cached.saveId !== seen?.career.saveId || cached.updatedAt !== seen.career.updatedAt)) {
        throw new Error('계정 세이브를 서버에 맞추지 못했습니다.');
      }
      if (!seen) {
        const ok = await confirmSky(
          `게스트 세이브를 ${account} 계정으로 옮길까요?\n\n${describeCareer(guest)}`,
          parent,
          { yes: '옮기기', no: '취소' },
        );
        if (!ok) return 'cancel';
        if (!(await upload(guest, null, synced, remote, parent))) continue;
        await finish(guest, guestStore, parent);
        return 'account';
      }
      const choice = await choose(seen.career, guest, account, parent);
      if (choice !== 'overwrite') return choice;
      // 덮어쓰기 전 지금 계정 세이브(사용자가 본 그 세이브)를 클라우드 백업 칸에 남긴다. 못 남기면 덮어쓰지 않는다.
      const backup = await remote.load(BACKUP_SLOT);
      await remote.save(seen.career, BACKUP_SLOT, backup?.revision ?? null);
      if (!(await upload(guest, seen, synced, remote, parent))) continue;
      await finish(guest, guestStore, parent);
      return 'account';
    }
    await alertSky('계정 세이브가 계속 바뀌고 있어요.\n다른 기기의 게임을 끄고 다시 시도해 주세요.\n게스트 세이브는 그대로예요.', parent);
    return 'cancel';
  } catch (error) {
    console.warn('게스트 세이브를 옮기지 못했습니다', error);
    await alertSky('세이브를 옮기지 못했어요 (서버 연결 문제).\n게스트 세이브는 그대로예요. 잠시 뒤 다시 시도해 주세요.', parent);
    return 'cancel';
  }
}

/** 계정에 세이브가 있을 때: 나란히 보여 주고 고르게 한다 */
async function choose(
  current: CareerSaveV1,
  guest: CareerSaveV1,
  account: string,
  parent: HTMLElement,
): Promise<'overwrite' | GuestTransferResult> {
  const overwrite = await confirmSky(
    `${account} 계정에 이미 세이브가 있어요. 어느 세이브로 할까요?\n\n[계정] ${describeCareer(current)}\n\n[게스트] ${describeCareer(guest)}`,
    parent,
    { yes: '게스트 세이브로 덮어쓰기', no: '계정 세이브 유지' },
  );
  if (overwrite) {
    const sure = await confirmSky(
      `계정 세이브(${current.player.name})는 게스트 세이브로 바뀌어요.\n바뀌기 전 세이브는 서버에 백업해 두지만, 게임 안에서는 되돌릴 수 없어요. 정말 덮어쓸까요?`,
      parent,
      { yes: '덮어쓰기', no: '취소' },
    );
    return sure ? 'overwrite' : 'cancel';
  }
  const keep = await confirmSky(
    '계정 세이브로 플레이할까요?\n게스트 세이브는 이 브라우저에 그대로 남아요.',
    parent,
    { yes: '계정으로 플레이', no: '게스트로 돌아가기' },
  );
  return keep ? 'account' : 'cancel';
}

/**
 * 게스트 세이브를 계정에 올린다. seen = 덮어쓸 서버 세이브(빈 계정이면 null).
 * 그 사이 서버 세이브가 바뀌었으면 false (다시 비교한다). 그 밖의 실패는 예외.
 */
async function upload(
  guest: CareerSaveV1,
  seen: RemoteSave | null,
  synced: SyncedCareerStore,
  remote: RemoteCareerStore,
  parent: HTMLElement,
): Promise<boolean> {
  let career = withoutMoved(guest);
  // 못 읽으면 예외 — 초기화한 세이브와 id 가 겹친 채 올리면 다음 동기화가 지워 버리므로 확인 없이 올리지 않는다
  const resetIds = (await remote.resetSaveIds?.()) ?? [];
  // 이 계정에서 초기화한 세이브이거나, 덮어쓸 계정 세이브와 같은 세이브(그 세이브를 내보내 게스트로 불러온 경우)면 새 id 를 준다.
  // 덮어쓴 계정 세이브의 id 는 아래에서 '초기화한 세이브'로 적으므로, 같은 id 로 올리면 함께 지워진다.
  if (resetIds.includes(career.saveId) || career.saveId === seen?.career.saveId) career = { ...career, saveId: newId() };
  try {
    await synced.promote(touchCareer(career), DEFAULT_SLOT, seen !== null, seen?.revision ?? null);
  } catch (error) {
    if (!(error instanceof SaveConflictError)) throw error;
    await alertSky('그 사이 다른 기기에서 계정 세이브가 바뀌었어요.\n바뀐 세이브로 다시 비교할게요.', parent);
    return false;
  }
  clearSaveReset();
  // 덮어쓴 계정 세이브는 '초기화한 세이브'로 적는다 — 옛 캐시가 남은 다른 기기가 다음 동기화에서 되살리지 못하게.
  // 못 적어도 동기화(서로 다른 세이브면 서버 쪽을 따름)와 올리기(다른 세이브면 덮어쓰지 않음)가 막는다.
  if (seen && remote.addResetSaveIds) {
    await remote.addResetSaveIds([seen.career.saveId]).catch((error) => console.warn('덮어쓴 계정 세이브를 기록하지 못했습니다', error));
  }
  return true;
}

/** 옮긴 게스트 세이브는 지우지 않고 '옮겨짐'만 적는다 */
async function finish(guest: CareerSaveV1, guestStore: LocalCareerStore, parent: HTMLElement): Promise<void> {
  await guestStore.save(markMoved(guest)).catch((error) => console.warn('게스트 세이브에 이전 표시를 남기지 못했습니다', error));
  await alertSky('세이브를 구글 계정으로 옮겼어요!\n이제 구글 로그인으로 어느 기기에서든 이어 할 수 있어요.', parent);
}
