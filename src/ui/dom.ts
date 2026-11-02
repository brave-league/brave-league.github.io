/** 클래스와 글자를 가진 요소를 만든다. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * 게임 화면(1280×720 body)이 창에서 확대·축소된 배율 (index.html 의 --app-scale).
 * getBoundingClientRect·clientX 같은 창 좌표를 style 의 px(화면 좌표)로 넣을 때 이 값으로 나눈다.
 */
export function appScale(): number {
  const body = document.body;
  return body.offsetWidth > 0 ? body.getBoundingClientRect().width / body.offsetWidth : 1;
}

/**
 * root 안을 통째로 다시 그려도 스크롤 위치가 맨 위로 튀지 않게 한다 (2026-11-02, 탐험·훈련 포켓몬 체크).
 * 스크롤된 요소를 클래스 이름과 같은 클래스 중 몇 번째인지로 기억해 두고, 다시 그린 뒤 같은 자리에 되돌린다.
 */
export function keepScroll(root: HTMLElement, render: () => void): void {
  const saved: Array<[string, number, number]> = [];
  const before = [root, ...root.querySelectorAll<HTMLElement>('*')];
  for (const node of before) {
    if (node.scrollTop > 0 && node.className) {
      const same = before.filter((n) => n.className === node.className);
      saved.push([node.className, same.indexOf(node), node.scrollTop]);
    }
  }
  render();
  if (saved.length === 0) return;
  const all = [root, ...root.querySelectorAll<HTMLElement>('*')];
  for (const [className, index, top] of saved) {
    const target = all.filter((n) => n.className === className)[index];
    if (target) target.scrollTop = top;
  }
}
