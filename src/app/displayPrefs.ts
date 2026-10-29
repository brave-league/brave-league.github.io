// 화면 표시 설정 (2026-10-29): 기기(브라우저)마다 localStorage 에 둔다 — 로그인 화면은 세이브를 읽기 전이라 세이브에 둘 수 없다.
// - 접속자 수 표시: 끄면 그 사용자의 로그인 화면에서 'N명 접속 중'을 숨긴다 (접속 채널에는 그대로 들어가 남의 숫자에는 센다).
const SHOW_ONLINE_KEY = 'pbl.show-online';
export const SHOW_ONLINE_EVENT = 'pbl-show-online-change';

export function showOnlineCount(): boolean {
  try {
    return localStorage.getItem(SHOW_ONLINE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setShowOnlineCount(show: boolean): void {
  try {
    localStorage.setItem(SHOW_ONLINE_KEY, show ? '1' : '0');
  } catch {
    // 저장소를 못 쓰면 이번 화면에만 적용된다
  }
  window.dispatchEvent(new CustomEvent(SHOW_ONLINE_EVENT, { detail: show }));
}
