// 마우스를 올렸을 때 뜨는 브라우저 기본 말풍선(title 속성)을 게임 어디에서도 띄우지 않는다.
// 여러 화면이 설명 글을 `el.title = ...` 로 달아 두었는데, 하나하나 지우는 대신 여기서 한 번에 막는다.
// title 이 붙는 순간 aria-description 으로 옮긴다 — 화면 낭독기는 설명을 그대로 읽고, 말풍선은 생기지 않는다.
// (MutationObserver 는 말풍선이 뜨는 지연(약 0.5초)보다 훨씬 먼저 돈다.)

function moveTitle(el: Element): void {
  const text = el.getAttribute('title');
  if (text === null) return;
  el.removeAttribute('title');
  if (text) el.setAttribute('aria-description', text);
  else el.removeAttribute('aria-description');
}

/** 지금 붙어 있는 title 을 모두 옮기고, 앞으로 붙는 title 도 계속 옮긴다. 앱 시작 때 한 번 부른다. */
export function disableTooltips(root: Element = document.body): void {
  root.querySelectorAll('[title]').forEach(moveTitle);
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'attributes') {
        moveTitle(record.target as Element);
        continue;
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        moveTitle(node);
        node.querySelectorAll('[title]').forEach(moveTitle);
      }
    }
  }).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['title'] });
}
