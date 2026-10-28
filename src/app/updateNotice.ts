// 새 버전 알림 (2026-10-29, 사용자 지시).
// 게임을 켠 채 새 배포가 나가면 옛 빌드의 지연 로딩 파일(assets/*-<해시>.js)이 서버에서 사라져(404)
// 그 뒤 여는 화면(VS·배틀·결과 등)이 멈출 수 있다. 새 배포를 알아채면 2초 동안 안내를 띄우고 사라진다.
// 새로고침은 하지 않는다 — 플레이어가 배틀·메뉴를 끝내고 안전한 곳에서 직접 새로고침한다.
// 알아채는 법: 서버의 index.html 이 부르는 메인 스크립트(assets/index-<해시>.js)가 지금 켜진 것과 다르면 새 배포.
// (3분마다 · 탭으로 돌아올 때 · 지연 로딩 파일을 못 받았을 때(vite:preloadError))
import './updateNotice.css';

const MESSAGE = '새 버전이 업데이트되었습니다. 배틀 중이거나 메뉴창이 열려있다면 끝내고 안전한 곳에서 새로고침 해주세요.';
const SHOW_MS = 2000;
const POLL_MS = 3 * 60 * 1000;
const MAIN_SCRIPT = /assets\/index-[A-Za-z0-9_-]+\.js/;

/** 지금 켜진 빌드의 메인 스크립트 (개발 서버엔 없다 → 알림 끔) */
function currentMain(): string | null {
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="assets/index-"]');
  return script?.src.match(MAIN_SCRIPT)?.[0] ?? null;
}

/** 서버에 올라와 있는 빌드의 메인 스크립트 (못 받으면 null — 오프라인 등은 조용히 넘긴다) */
async function serverMain(): Promise<string | null> {
  try {
    const response = await fetch(`./index.html?v=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return null;
    return (await response.text()).match(MAIN_SCRIPT)?.[0] ?? null;
  } catch {
    return null;
  }
}

let shownFor = '';

/** 2초 동안 화면 위쪽 가운데에 안내를 띄운다 (클릭은 통과 — 아래 화면을 막지 않는다) */
export function showUpdateNotice(): void {
  document.querySelector('.update-notice')?.remove();
  const notice = document.createElement('div');
  notice.className = 'update-notice';
  notice.setAttribute('role', 'status');
  notice.textContent = MESSAGE;
  document.body.append(notice);
  requestAnimationFrame(() => notice.classList.add('is-on'));
  window.setTimeout(() => {
    notice.classList.remove('is-on');
    window.setTimeout(() => notice.remove(), 400);
  }, SHOW_MS);
}

/** 배포본에서만: 새 배포를 지켜본다. 같은 새 버전에는 한 번만 띄운다 (파일을 못 받으면 다시 띄운다) */
export function watchForUpdates(): void {
  const mine = currentMain();
  if (!import.meta.env.PROD || !mine) return;
  const check = async (force = false): Promise<void> => {
    const latest = await serverMain();
    if (!latest || latest === mine) return;
    if (!force && shownFor === latest) return;
    shownFor = latest;
    showUpdateNotice();
  };
  window.setInterval(() => void check(), POLL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check();
  });
  // 지연 로딩 파일을 못 받았다 = 대개 새 배포로 옛 파일이 사라짐 → 새 버전이 맞으면 다시 알린다
  window.addEventListener('vite:preloadError', () => void check(true));
}
