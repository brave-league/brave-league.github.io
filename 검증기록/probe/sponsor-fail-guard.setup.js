// 스폰서 창 빈 화면 방어 (2026-10-29): ① 보통 세이브는 그대로(카드 8장) ② 내용을 그리다 오류가 나면(망가진 스폰서 상태)
// 빈 판 대신 '스폰서 목록을 불러오지 못했습니다' + [다시 시도] 와 콘솔 기록. 캡처는 ②.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/sponsor-fail-guard.png 1280 720 검증기록/probe/sponsor-fail-guard.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const checks = {};
  const info = { errors: [] };
  const origErr = console.error;
  console.error = (...a) => { info.errors.push(a.map((x) => (x instanceof Error ? x.message : typeof x === 'string' ? x : '')).join(' ').slice(0, 200)); origErr(...a); };
  try {
    for (let t = 0; t < 400 && !window.__pbl?.roster; t++) await wait(50);
    const { SponsorScreen } = await import('/src/ui/sponsorScreen.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const base = createStarterCareer('하나', byKey.get('0001'));
    base.player = { ...base.player, season: 1, day: 3 };
    const noop = async () => base;
    const open = (career) => {
      const screen = new SponsorScreen({ career, onContract: noop, onRefuse: noop, onBuySlot: noop, onClose: () => {} });
      screen.show();
      return screen;
    };
    // ① 보통
    let screen = open({ ...base, sponsor: newSponsorState(bundleOf(1)) });
    await wait(300);
    checks.normalCards = document.querySelectorAll('.sponsor-card').length === 8;
    checks.normalNoFail = !document.querySelector('.sponsor-fail');
    screen.close();
    // ② 망가진 상태 (지원금 표가 없음 → 그리다 오류)
    screen = open({ ...base, sponsor: { ...newSponsorState(bundleOf(1)), offers: undefined } });
    await wait(300);
    info.failText = document.querySelector('.sponsor-fail-text')?.textContent ?? null;
    checks.failShown = Boolean(document.querySelector('.sponsor-fail')) && /불러오지 못했습니다/.test(info.failText ?? '');
    checks.retryButton = Boolean(document.querySelector('.sponsor-retry'));
    checks.headAndClose = Boolean(document.querySelector('.sponsor-title')) && Boolean(document.querySelector('[data-action="sponsor-close"]'));
    checks.logged = info.errors.some((e) => e.includes('스폰서 창 내용을 그리지 못했습니다'));
    document.querySelector('.sponsor-retry')?.click();
    await wait(200);
    checks.retryStillSafe = Boolean(document.querySelector('.sponsor-fail'));
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
