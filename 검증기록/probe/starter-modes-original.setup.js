window.__stopAt = 'original';
// 스타팅 고르기 개편 (2026-10-26): 세로 카드 3장(브레이브 / 오리지널 / 운명) → 목록 → 받기 → 튜토리얼
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/starter-modes.png 1280 720 검증기록/probe/starter-modes.setup.js 600
// window.__stopAt = 'modes' | 'brave' | 'original' 이면 그 화면에서 멈춰 사진을 찍는다 (starter-modes-*.setup.js).
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 25000) => { for (let i = 0; i < ms / 50; i++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    await until(() => window.__pbl);
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    document.querySelector('[data-action="guest"]')?.click();
    await until(() => document.querySelector('.character-select'));
    document.querySelector('.character-choice.is-male')?.click();
    await wait(150);
    document.querySelector('.character-answer.is-yes')?.click();
    const input = await until(() => document.querySelector('.character-name-input'));
    input.value = '테스터';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.character-name-next')?.click();
    await wait(150);
    document.querySelector('.character-answer.is-yes')?.click();
    const screen = await until(() => document.querySelector('.starter-screen'));
    await wait(300);

    // 1단계: 카드 3장, 이름은 그림 밑
    const cards = [...screen.querySelectorAll('[data-start-mode]')];
    info.cards = cards.map((c) => [c.dataset.startMode, c.querySelector('.starter-mode-name')?.textContent]);
    checks.threeCards = JSON.stringify(info.cards) === JSON.stringify([['brave', '브레이브 스타팅'], ['original', '오리지널 스타팅'], ['mystery', '운명의 스타팅']]);
    checks.labelBelowImage = cards.every((c) => c.querySelector('.starter-mode-name').getBoundingClientRect().top >= c.querySelector('.starter-mode-art').getBoundingClientRect().bottom);
    checks.imagesLoaded = cards.every((c) => { const img = c.querySelector('img'); return img.complete && img.naturalWidth > 0; });
    checks.noListYet = screen.querySelector('.starter-pick:not(.starter-modes)').hidden;
    if (window.__stopAt === 'modes') return { checks, info };

    const click = (sel) => screen.querySelector(sel).click();
    // 브레이브: 가라르 파오리 · 티고라스 · 멍파치
    click('[data-start-mode="brave"]');
    await wait(150);
    info.brave = [...screen.querySelectorAll('.starter-grid .starter-card')].map((c) => [c.dataset.key, c.querySelector('.starter-name').textContent]);
    checks.braveThree = JSON.stringify(info.brave.map((b) => b[0])) === JSON.stringify(['0083-0001', '0696', '0835']);
    checks.bravePortraits = [...screen.querySelectorAll('.starter-grid img.starter-portrait')].every((img) => img.complete && img.naturalWidth > 0);
    if (window.__stopAt === 'brave') return { checks, info };
    click('[data-action="starter-back"]');
    await wait(100);
    checks.backToModes = !screen.querySelector('.starter-modes').hidden;

    // 오리지널: 27 + 피카츄
    click('[data-start-mode="original"]');
    await wait(150);
    const keys = [...screen.querySelectorAll('.starter-grid .starter-card')].map((c) => c.dataset.key);
    info.originalCount = keys.length;
    checks.original28 = keys.length === 28 && keys[27] === '0025' && keys.includes('0001') && keys.includes('0912');
    checks.noMysteryInOriginal = !screen.querySelector('[data-mystery]');
    if (window.__stopAt === 'original') return { checks, info };
    // Esc 로도 돌아간다
    screen.querySelector('[data-action="starter-back"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(100);
    checks.escBack = !screen.querySelector('.starter-modes').hidden;

    // 운명: 원래 경고창 → 아니오면 카드 화면 그대로
    click('[data-start-mode="mystery"]');
    const msg = await until(() => document.querySelector('.sky-dialog-message'), 4000);
    info.mysteryMessage = msg?.textContent;
    checks.mysteryDialog = /전설\/환상\/울트라비스트를 제외한/.test(info.mysteryMessage ?? '');
    document.querySelector('.sky-dialog [data-answer="no"]').click();
    await wait(200);
    checks.mysteryCancelStays = !screen.querySelector('.starter-modes').hidden && screen.querySelector('.starter-reveal').hidden;

    // 브레이브 멍파치로 확정 → 받기 → 다음으로 → 튜토리얼
    click('[data-start-mode="brave"]');
    await wait(100);
    click('.starter-card[data-key="0835"]');
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 4000)).click();
    const go = await until(() => document.querySelector('.starter-go'), 8000);
    info.reveal = screen.querySelector('.starter-reveal-message')?.textContent;
    checks.revealed = Boolean(go) && screen.querySelector('.starter-reveal').dataset.key === '0835';
    go.click();
    const tutorial = await until(() => document.querySelector('.tutorial-dialog, .story-dialog, [class*="tutorial"]') && !document.querySelector('.starter-screen'), 30000);
    checks.tutorialStarted = Boolean(tutorial);
    const saved = await store.load(0);
    info.saved = { party: saved?.party, species: saved?.owned?.map((m) => m.speciesKey), name: saved?.player?.name, started: saved?.flags?.tutorialStarted };
    checks.savedStarter = saved?.owned?.[0]?.speciesKey === '0835' && saved.flags.tutorialStarted === true;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
