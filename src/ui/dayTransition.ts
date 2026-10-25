// 날짜 전환 연출 (2026-10-22 사용자 지시).
// 하루가 바뀔 때 검은 화면으로 페이드 → 가운데 큰 흰 글씨 두 줄("봄" / "5일") →
// 그동안 CPU 리그 시뮬레이션 work() → 페이드아웃 → 홈 UI.
import './dayTransition.css';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const reducedMotion = (): boolean => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export async function runDayTransition(
  season: string,
  /** 날 (숫자면 'n일', 글자면 그대로 — 스토리 '튜토리얼' 등) */
  day: number | string,
  work: () => Promise<void> | void,
): Promise<void> {
  const calm = reducedMotion();
  const overlay = document.createElement('div');
  overlay.className = 'day-transition';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  for (const type of ['pointerdown', 'click', 'wheel']) overlay.addEventListener(type, (event) => event.stopPropagation());
  // 전환 중 Esc·단축키가 뒤 화면으로 새지 않게 한다.
  const blockKeys = (event: KeyboardEvent): void => event.stopPropagation();
  window.addEventListener('keydown', blockKeys, true);
  const text = document.createElement('div');
  text.className = 'day-transition-text';
  const seasonLine = document.createElement('span');
  seasonLine.className = 'day-transition-season';
  seasonLine.textContent = season;
  const dayLine = document.createElement('span');
  dayLine.className = 'day-transition-day';
  dayLine.textContent = typeof day === 'number' ? `${day}일` : day;
  text.append(seasonLine, dayLine);
  overlay.append(text);
  document.body.append(overlay);
  // 첫 프레임을 그린 뒤 work(시뮬)를 돌린다
  void overlay.offsetWidth;
  overlay.classList.add('is-shown');
  await wait(calm ? 0 : 560);
  try {
    await work();
  } finally {
    overlay.classList.remove('is-shown');
    overlay.classList.add('is-leaving');
    await wait(calm ? 0 : 720);
    overlay.remove();
    window.removeEventListener('keydown', blockKeys, true);
  }
}
