// 개발 모드 선택 화면: 포켓몬 카드 오른쪽 끝 [작전] 버튼과 작전 유지 (2026-10-25).
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/select-tactics-button.png 1280 760 검증기록/probe/select-tactics-button.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 20; t++) {
      const value = await fn();
      if (value) return value;
      await wait(20);
    }
    return null;
  };
  await until(() => window.__pbl);
  const card = await until(() => document.querySelector('.pick-card'));
  const button = card?.querySelector('.pick-tactics-button');
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const cardBox = card ? rect(card) : null;
  const buttonBox = button ? rect(button) : null;

  const checks = {
    buttonExists: Boolean(button),
    buttonLabel: button?.textContent?.trim() === '작전',
    buttonInCard: Boolean(button?.closest('.pick-card')),
    buttonAtRight:
      Boolean(buttonBox && cardBox) &&
      buttonBox.right <= cardBox.right &&
      cardBox.right - buttonBox.right < 40 &&
      buttonBox.left > cardBox.left + cardBox.width / 2,
    buttonInsideVertically:
      Boolean(buttonBox && cardBox) && buttonBox.top >= cardBox.top && buttonBox.bottom <= cardBox.bottom,
  };

  button?.click();
  const tacticsTab = await until(() => {
    const tab = [...document.querySelectorAll('.tabs .tab')].find((node) => node.textContent?.trim() === '작전');
    return tab?.getAttribute('aria-selected') === 'true' ? tab : null;
  });
  checks.opensTacticsTab = Boolean(tacticsTab);
  const body = document.querySelector('.tab-body.tactics');
  checks.tacticsBodyVisible = Boolean(body && !body.hidden);

  const far = [...body.querySelectorAll('.tactic-option')].find((node) => node.textContent?.trim() === '거리를 벌려');
  far?.click();
  await wait(40);
  checks.farSelected = far?.getAttribute('aria-pressed') === 'true';
  checks.cardSummary = document.querySelector('.pick-tactics')?.textContent?.includes('벌려서') ?? false;

  // 다른 탭에 다녀와도 유지
  [...document.querySelectorAll('.tabs .tab')].find((node) => node.textContent?.trim() === '능력치')?.click();
  await wait(30);
  [...document.querySelectorAll('.tabs .tab')].find((node) => node.textContent?.trim() === '포켓몬')?.click();
  await wait(30);
  checks.persistsTabSwitch = document.querySelector('.pick-tactics')?.textContent?.includes('벌려서') ?? false;

  // 팀에 한 마리 추가했다가 첫 번째로 돌아와도 그 팀원의 작전이 유지되는지
  document.querySelector('.team-add')?.click();
  await wait(60);
  document.querySelectorAll('.team-slot-pick')[0]?.click();
  await wait(60);
  checks.persistsMemberSwitch = document.querySelector('.pick-tactics')?.textContent?.includes('벌려서') ?? false;

  // 돌아온 카드에서 [작전]을 다시 눌러 탭을 연 상태로 캡처
  document.querySelector('.pick-tactics-button')?.click();
  await wait(60);
  checks.reopenTacticsTab = [...document.querySelectorAll('.tabs .tab')].find((node) => node.textContent?.trim() === '작전')?.getAttribute('aria-selected') === 'true';
  checks.stillSelected = [...document.querySelectorAll('.tab-body.tactics .tactic-option')].find(
    (node) => node.textContent?.trim() === '거리를 벌려',
  )?.getAttribute('aria-pressed') === 'true';

  return {
    checks,
    failed: Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([name]) => name),
    boxes: { card: cardBox, button: buttonBox },
  };
})();
