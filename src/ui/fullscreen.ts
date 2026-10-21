// 모바일 브라우저 전체화면 (2026-10-21, 사용자 요청: 주소창 자동 숨기기).
// - 브라우저는 사용자가 누르기 전에는 전체화면을 허락하지 않으므로, 손가락으로 처음 화면을 누르는 순간(pointerup) 전체화면으로 바꾸고
//   가로로 고정한다 (안드로이드 크롬. 아이폰은 전체화면 API 가 없어 홈 화면에 추가(PWA)로만 숨겨진다 — public/manifest.webmanifest).
// - 전체화면이 풀리면(뒤로가기 제스처 등) 왼쪽 위에 [전체화면] 버튼이 떠서 다시 켤 수 있다.
// - 터치 기기가 아니거나(PC·일렉트론), 이미 홈 화면 앱으로 열렸으면 아무것도 하지 않는다.

const isTouchDevice = (): boolean => window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

/** 홈 화면에 추가한 앱(전체화면·독립 창)으로 열렸는지 */
export const isStandalone = (): boolean =>
  window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const canFullscreen = (): boolean =>
  Boolean(document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function');

/** 전체화면 + 가로 고정 (실패해도 조용히 넘어간다: 사용자가 거절했거나 지원하지 않는 브라우저) */
export async function enterFullscreen(): Promise<boolean> {
  if (!canFullscreen()) return false;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await orientation.lock?.('landscape').catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

/** 전체화면이면 원래대로, 아니면 전체화면 (로그인 화면 오른쪽 위 [전체화면] 버튼, PC 웹·모바일 공통) */
export async function toggleFullscreen(): Promise<void> {
  if (document.fullscreenElement) {
    await document.exitFullscreen().catch(() => undefined);
    return;
  }
  await enterFullscreen();
}

let installed = false;

export function installMobileFullscreen(): void {
  if (installed) return;
  installed = true;
  if (!isTouchDevice() || isStandalone() || !canFullscreen()) return;

  // 처음 손가락을 뗄 때 한 번 (pointerup 은 사용자 동작으로 인정된다)
  const first = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') return;
    // [전체화면] 버튼을 누른 것이면 그 버튼이 맡는다 (여기서 켜면 버튼의 click 이 바로 다시 끈다)
    if ((event.target as Element | null)?.closest('.login-fullscreen, .fullscreen-button')) return;
    window.removeEventListener('pointerup', first, true);
    void enterFullscreen();
  };
  window.addEventListener('pointerup', first, true);

  // 전체화면이 풀렸을 때 다시 켜는 버튼 (1280×720 한 장의 왼쪽 위)
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'fullscreen-button';
  button.textContent = '전체화면';
  button.hidden = true;
  button.setAttribute('aria-label', '전체화면으로 보기');
  button.addEventListener('pointerdown', (event) => event.stopPropagation());
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    void enterFullscreen();
  });
  document.body.append(button);
  let entered = false;
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) entered = true;
    // 한 번이라도 전체화면이었다가 풀렸을 때만 보인다 (처음엔 첫 터치가 알아서 켠다)
    button.hidden = Boolean(document.fullscreenElement) || !entered;
  });
}
