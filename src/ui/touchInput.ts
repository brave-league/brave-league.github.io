// 모바일(터치) 대응 공용 (2026-10-21).
// - installTouchSupport: 길게 누르면 뜨는 브라우저 메뉴(이미지 저장 등)를 막는다 (입력칸은 그대로). 앱 시작 때 한 번.
// - hoverPopup: 마우스는 올리면 열고 내리면 닫는 팝업을, 손가락은 탭하면 열고/닫고 다른 곳을 누르면 닫히게 한다.
//   (터치에서는 pointerenter·leave 가 누르고 떼는 순간 바로 이어서 와서, 마우스 방식만으로는 팝업이 깜빡하고 사라진다)

let installed = false;

export function installTouchSupport(): void {
  if (installed) return;
  installed = true;
  window.addEventListener('contextmenu', (event) => {
    const target = event.target as Element | null;
    if (target?.closest('input, textarea, [contenteditable="true"]')) return;
    event.preventDefault();
  });
}

/** wrap 에 is-open 클래스를 붙였다 뗐다 하는 팝업 (마우스: 올리기 / 터치: 탭) */
export function hoverPopup(wrap: HTMLElement): void {
  wrap.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') wrap.classList.add('is-open');
  });
  wrap.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch') wrap.classList.remove('is-open');
  });
  wrap.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'touch') return;
    const open = !wrap.classList.contains('is-open');
    wrap.classList.toggle('is-open', open);
    if (!open) return;
    // 다른 곳을 누르면 닫는다
    const close = (down: PointerEvent): void => {
      if (wrap.contains(down.target as Node)) return;
      wrap.classList.remove('is-open');
      window.removeEventListener('pointerdown', close, true);
    };
    window.setTimeout(() => window.addEventListener('pointerdown', close, true), 0);
  });
}
