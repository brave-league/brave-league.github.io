// 같은 세이브를 두 곳(같은 브라우저의 다른 탭 · 같은 계정의 다른 기기)에서 동시에 하지 않게 (2026-10-29).
//
// - 들어갈 때 claimPlay: 이미 실행 중인 곳이 있으면 물어보고([끊고 접속]/[취소]), 들어가면 그쪽에 '끊어라' 신호를 보낸다.
//   · 같은 브라우저: BroadcastChannel 로 '실행 중인 탭 있나?' 묻고(살아 있는 탭만 답한다), localStorage 에 주인(이 페이지 id)을 적는다.
//   · 같은 계정의 다른 기기: Supabase Realtime 채널(계정마다 하나)의 presence 로 보고, broadcast 로 '끊어라'를 보낸다.
// - 실행 중인 쪽은 신호를 받거나, 저장하려는데 주인이 바뀌어 있으면(신호를 놓친 잠든 탭) 저장을 멈추고 onKicked 를 부른다.
//   다른 기기에서 잠들어 신호를 놓친 경우는 cloudSave 의 저장 번호 확인이 다음 저장 때 막는다.
// - 확인이 안 되면(서버 연결 실패 등) 묻지 않고 들어간다. 어떤 경우에도 세이브를 지우지 않는다 — 밀린 쪽은 저장을 멈출 뿐이다.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

const OWNER_KEY_PREFIX = 'pbl.play-owner.';
const TAB_ID_KEY = 'pbl.tab-id';
/** 같은 브라우저의 다른 탭이 답하기를 기다리는 시간 */
const TAB_REPLY_MS = 350;
/** 계정 채널 접속·접속자 목록을 기다리는 시간. 넘으면 '모름' → 묻지 않고 들어간다 */
const DEVICE_WAIT_MS = 2500;

function randomId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 이 페이지(불러올 때마다 새로) */
const PAGE_ID = randomId();
/** 이 탭(새로고침해도 같다). 방금 새로고침한 내 옛 페이지가 계정 접속 목록에 잠깐 남아도 나로 본다 */
const TAB_ID = (() => {
  try {
    const saved = sessionStorage.getItem(TAB_ID_KEY);
    if (saved) return saved;
    const id = randomId();
    sessionStorage.setItem(TAB_ID_KEY, id);
    return id;
  } catch {
    return PAGE_ID;
  }
})();

let savingStopped = false;
let playingKey: string | null = null;
let kicked = false;
let onKicked: (() => void) | null = null;

/** 저장을 멈춘다 (끊긴 쪽). 멈춘 뒤 저장은 각 저장소가 백업 칸에만 쓴다 */
export function stopSaving(): void {
  savingStopped = true;
}

export function isSavingStopped(): boolean {
  return savingStopped;
}

/** 검증용(개발 서버만): 끊김 상태를 풀어 같은 페이지에서 다음 검사를 돌린다 */
export function resetPlaySessionForTests(): void {
  if (!import.meta.env.DEV) return;
  savingStopped = false;
  kicked = false;
  playingKey = null;
}

/** 끊겼을 때 부를 함수 (main.ts 가 끊김 화면을 띄운다) */
export function setKickedHandler(handler: () => void): void {
  onKicked = handler;
}

function kick(): void {
  stopSaving();
  if (kicked) return;
  kicked = true;
  onKicked?.();
}

function ownerKey(key: string): string {
  return `${OWNER_KEY_PREFIX}${key}`;
}

/**
 * 저장해도 되는가. 들어간 뒤 같은 브라우저의 다른 탭이 이 세이브로 들어왔으면(주인이 바뀜) 끊고 false.
 * 들어가기 전(claimPlay 전)이나 확인할 수 없으면 true.
 */
export function stillOwner(): boolean {
  if (savingStopped) return false;
  if (!playingKey) return true;
  try {
    const owner = localStorage.getItem(ownerKey(playingKey));
    if (owner && owner !== PAGE_ID) {
      kick();
      return false;
    }
  } catch {
    // 저장소를 못 읽으면 확인을 건너뛴다
  }
  return true;
}

// ── 같은 브라우저 (탭) ────────────────────────────────────────────

interface TabMessage {
  type: 'who' | 'here' | 'takeover';
  key: string;
  from: string;
  to?: string;
}

const tabChannel: BroadcastChannel | null = (() => {
  try {
    return typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('pbl-play') : null;
  } catch {
    return null;
  }
})();

tabChannel?.addEventListener('message', (event: MessageEvent<TabMessage>) => {
  const message = event.data;
  if (!message || !playingKey || message.key !== playingKey || message.from === PAGE_ID) return;
  if (message.type === 'who') {
    tabChannel?.postMessage({ type: 'here', key: playingKey, from: PAGE_ID, to: message.from } satisfies TabMessage);
  } else if (message.type === 'takeover') {
    kick();
  }
});

// BroadcastChannel 이 없는 브라우저: 주인 표시가 바뀌면(다른 탭이 들어옴) 끊는다
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!playingKey || event.key !== ownerKey(playingKey)) return;
    if (event.newValue && event.newValue !== PAGE_ID) kick();
  });
}

function otherTabPlaying(key: string): Promise<boolean> {
  const channel = tabChannel;
  if (!channel) return Promise.resolve(false);
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent<TabMessage>): void => {
      const message = event.data;
      if (message?.type === 'here' && message.key === key && message.to === PAGE_ID) finish(true);
    };
    const finish = (answer: boolean): void => {
      channel.removeEventListener('message', onMessage);
      window.clearTimeout(timer);
      resolve(answer);
    };
    const timer = window.setTimeout(() => finish(false), TAB_REPLY_MS);
    channel.addEventListener('message', onMessage);
    channel.postMessage({ type: 'who', key, from: PAGE_ID } satisfies TabMessage);
  });
}

// ── 같은 계정의 다른 기기 (Supabase Realtime) ───────────────────────

let accountChannel: RealtimeChannel | null = null;
let accountUser: string | null = null;
let accountReady: Promise<boolean> | null = null;

/** 계정 채널에 붙는다 (한 번). 접속자 목록을 한 번 받으면 true, 못 붙으면 false */
function joinAccount(userId: string): Promise<boolean> {
  if (!supabase) return Promise.resolve(false);
  if (accountChannel && accountUser === userId && accountReady) return accountReady;
  const channel = supabase.channel(`pbl-play-${userId}`, { config: { presence: { key: PAGE_ID } } });
  accountChannel = channel;
  accountUser = userId;
  accountReady = new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (ok: boolean): void => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), DEVICE_WAIT_MS);
    channel
      .on('presence', { event: 'sync' }, () => finish(true))
      .on('broadcast', { event: 'takeover' }, ({ payload }) => {
        const from = (payload as { from?: unknown } | undefined)?.from;
        if (playingKey === `acct:${userId}` && from !== PAGE_ID) kick();
      })
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') finish(false);
      });
  });
  return accountReady;
}

async function otherDevicePlaying(userId: string): Promise<boolean> {
  const ok = await joinAccount(userId).catch(() => false);
  if (!ok || !accountChannel) return false;
  const state = accountChannel.presenceState<{ tab?: string }>();
  return Object.entries(state).some(
    ([key, metas]) => key !== PAGE_ID && !metas.every((meta) => meta.tab === TAB_ID),
  );
}

// ── 들어가기 ──────────────────────────────────────────────────────

/**
 * 이 세이브로 들어간다. key: 'guest' 또는 'acct:<userId>'.
 * 다른 탭·기기에서 실행 중이면 ask() 로 묻고, false 면 들어가지 않는다(false 반환).
 * 들어가면 그쪽에 '끊어라'를 보내고 이 페이지를 주인으로 적는다. 다른 곳이 있었으면 그쪽이 멈출 틈을 잠깐 준다.
 */
export async function claimPlay(key: string, userId: string | null, ask: () => Promise<boolean>): Promise<boolean> {
  const [tab, device] = await Promise.all([
    otherTabPlaying(key),
    userId ? otherDevicePlaying(userId).catch(() => false) : Promise.resolve(false),
  ]);
  if ((tab || device) && !(await ask())) return false;
  playingKey = key;
  try {
    localStorage.setItem(ownerKey(key), PAGE_ID);
  } catch {
    // 저장소를 못 쓰면 주인 확인만 빠진다 (탭 신호·계정 신호는 그대로)
  }
  tabChannel?.postMessage({ type: 'takeover', key, from: PAGE_ID } satisfies TabMessage);
  if (userId && accountChannel && accountUser === userId) {
    void accountChannel.track({ tab: TAB_ID, at: new Date().toISOString() }).catch(() => undefined);
    void accountChannel.send({ type: 'broadcast', event: 'takeover', payload: { from: PAGE_ID } }).catch(() => undefined);
  }
  // 끊긴 쪽이 저장하던 중이었으면 그 저장이 끝나고 멈출 틈 (그 뒤에 세이브를 읽는다)
  if (tab || device) await new Promise((resolve) => window.setTimeout(resolve, 800));
  return true;
}
