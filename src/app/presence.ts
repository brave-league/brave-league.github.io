// 지금 접속자 수 (2026-10-28 사용자: 로그인 화면 [전체화면] 왼쪽 초록 원).
// Supabase Realtime Presence 로 센다 — DB 표 없이, 게임을 열어 둔 탭마다 채널 'pbl-online' 에 자기 표를 하나 올리고
// 모두의 표 수를 접속자 수로 본다. 로그인 화면에서 시작해 게임 안에 들어가도 탭을 닫을 때까지 계속 접속으로 센다.
// Supabase 설정이 없거나 연결이 안 되면 숫자를 모르는 것으로(null) 두고, 화면은 표시를 숨긴다.
import { supabase } from './supabase';

type Listener = (count: number | null) => void;

const listeners = new Set<Listener>();
let count: number | null = null;
let started = false;

function emit(next: number | null): void {
  count = next;
  for (const listener of listeners) listener(count);
}

/** 접속 채널에 들어간다 (한 번만). 표 이름은 탭마다 무작위라 같은 사람이 탭을 둘 열면 둘로 센다 */
export function startPresence(): void {
  if (started || !supabase) return;
  started = true;
  const key = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const channel = supabase.channel('pbl-online', { config: { presence: { key } } });
  channel
    .on('presence', { event: 'sync' }, () => {
      emit(Object.keys(channel.presenceState()).length);
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void channel.track({ at: new Date().toISOString() }).catch(() => undefined);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        // 다시 붙을 때까지는 숫자를 모른다 (supabase-js 가 알아서 다시 붙는다)
        emit(null);
      }
    });
}

/** 접속자 수가 바뀔 때마다 부른다 (지금 값을 바로 한 번). 돌려준 함수로 그만 듣는다 */
export function watchOnlineCount(listener: Listener): () => void {
  listeners.add(listener);
  listener(count);
  return () => listeners.delete(listener);
}
