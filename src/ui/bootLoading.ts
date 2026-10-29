// 첫 실행 부팅 로딩 화면 (2026-10-24). index.html 의 #boot-loading 을 앱이 준비될 때까지 최우선으로 덮는다.
let hiding = false;
let markHidden: () => void = () => undefined;
const hidden = new Promise<void>((resolve) => {
  markHidden = resolve;
});

/** 부팅 로딩이 걷힐 때(hideBootLoading) 풀린다. 그 위에 확인창을 띄우면 가려진 채 Enter 로 눌릴 수 있어 기다린다 (2026-10-29) */
export function bootLoadingHidden(): Promise<void> {
  if (!root()) return Promise.resolve();
  return hidden;
}

function root(): HTMLElement | null {
  return document.getElementById('boot-loading');
}

export function setBootStatus(text: string, detail?: string): void {
  const el = root();
  if (!el) return;
  const status = el.querySelector<HTMLElement>('[data-boot-status]');
  if (status) status.textContent = text;
  if (detail !== undefined) {
    const sub = el.querySelector<HTMLElement>('[data-boot-detail]');
    if (sub) sub.textContent = detail;
  }
}

export function hideBootLoading(): void {
  if (hiding) return;
  hiding = true;
  markHidden();
  const el = root();
  if (!el) return;
  el.classList.add('is-ready');
  window.setTimeout(() => el.remove(), 520);
}

export function bootLoadingFailed(error: unknown): void {
  const el = root();
  if (!el) return;
  el.classList.add('is-error');
  setBootStatus('게임을 시작하지 못했습니다', String(error));
}