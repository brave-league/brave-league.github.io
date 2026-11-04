// 지금 접속자 수 (2026-10-28 사용자: 로그인 화면 [전체화면] 왼쪽 초록 원).
// 2026-11-05 Supabase egress 초과로 바꿈 (사용자 결정 B): 예전에는 Realtime Presence 채널 하나에 모든 탭이 들어가
// 누가 드나들 때마다 명단이 접속자 전원에게 갔다 (하루 Realtime egress 0.86GB, 동시 연결 한도 200 도달).
// 이제 탭마다 PING_MS 에 한 번 rpc pbl_online_ping(supabase/migrations/0005_online_count.sql)을 불러 자기 표를 찍고,
// 최근 3분 안에 찍힌 표 수를 받는다. 숫자는 1~2분 늦게 바뀐다.
// 게임을 열어 둔 탭은 로그인 화면이든 게임 안이든 닫을 때까지 접속으로 센다. 같은 사람이 탭을 둘 열면 둘로 센다.
// Supabase 설정이 없거나 함수가 없거나 연결이 안 되면 숫자를 모르는 것으로(null) 두고, 화면은 표시를 숨긴다.
import { supabase } from './supabase';

type Listener = (count: number | null) => void;

/** 표를 다시 찍는 간격. 서버는 3분 안에 찍힌 표를 센다 (백그라운드 탭은 브라우저가 타이머를 늦춰도 1분 안팎) */
export const PING_MS = 90_000;

const listeners = new Set<Listener>();
let count: number | null = null;
let started = false;

function emit(next: number | null): void {
  count = next;
  for (const listener of listeners) listener(count);
}

/** 접속 표를 찍기 시작한다 (한 번만). 표 이름은 탭마다 무작위 */
export function startPresence(): void {
  if (started || !supabase) return;
  started = true;
  const client = supabase;
  const key = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const ping = async (): Promise<void> => {
    try {
      const { data, error } = await client.rpc('pbl_online_ping', { p_key: key });
      emit(!error && typeof data === 'number' ? data : null);
    } catch {
      emit(null);
    }
  };
  void ping();
  window.setInterval(() => void ping(), PING_MS);
}

/** 접속자 수가 바뀔 때마다 부른다 (지금 값을 바로 한 번). 돌려준 함수로 그만 듣는다 */
export function watchOnlineCount(listener: Listener): () => void {
  listeners.add(listener);
  listener(count);
  return () => listeners.delete(listener);
}
