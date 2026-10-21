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
