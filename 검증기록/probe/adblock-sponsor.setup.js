// 광고 차단기(EasyList)가 스폰서 창을 가리던 문제 (2026-10-29 사용자 계정: 계약 탭 몸통이 통째로 빔).
// 원인: EasyList 의 일반 숨김 규칙 `##.sponsor-left` · `##.sponsor-right` · `##.sponsor-box` 가 우리 클래스 이름과 같았다.
// 확인: EasyList 의 일반 숨김 선택자(##…)를 모두 display:none 으로 넣은 채 ① 스폰서 계약 ② 현황 ③ 업그레이드 탭과
// 목장 HUD 의 스폰서 버튼이 보이는지. 앞에 `window.__adblockSelectors = [...]` 를 붙여 실행한다 (EasyList 에서 뽑은 목록).
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/adblock-sponsor.png 1280 720 <앞을 붙인 setup.js> 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const checks = {};
  const info = {};
  try {
    for (let t = 0; t < 400 && !window.__pbl?.roster; t++) await wait(50);
    // 광고 차단기처럼: 브라우저가 이해하는 선택자만 숨김 규칙으로 넣는다
    const selectors = (window.__adblockSelectors ?? []).filter((s) => { try { document.querySelector(s); return true; } catch { return false; } });
    info.rules = selectors.length;
    const style = document.createElement('style');
    for (let i = 0; i < selectors.length; i += 500) style.append(`${selectors.slice(i, i + 500).join(',\n')} { display: none !important; }\n`);
    document.head.append(style);
    const { SponsorScreen } = await import('/src/ui/sponsorScreen.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const base = createStarterCareer('하나', byKey.get('0001'));
    base.player = { ...base.player, season: 1, day: 3 };
    const noop = async () => base;
    const screen = new SponsorScreen({ career: { ...base, sponsor: { ...newSponsorState(bundleOf(1)), contracts: ['silph'], decided: true } }, onContract: noop, onRefuse: noop, onBuySlot: noop, onClose: () => {} });
    screen.show();
    await wait(400);
    // 패널 안에서 숨겨진(display:none) 요소 = 광고 차단 규칙에 걸린 것
    const hiddenIn = (root) => [...root.querySelectorAll('*')].filter((n) => getComputedStyle(n).display === 'none').map((n) => n.className || n.tagName);
    const shown = (sel) => { const n = document.querySelector(sel); return Boolean(n) && n.getBoundingClientRect().width > 0 && n.getBoundingClientRect().height > 0; };
    info.contractHidden = hiddenIn(screen.root);
    checks.contractLeft = shown('.spn-left');
    checks.contractRight = shown('.spn-right');
    checks.contractCards = [...document.querySelectorAll('.spn-card')].filter((n) => n.getBoundingClientRect().width > 0).length === 8;
    checks.contractNothingHidden = info.contractHidden.length === 0;
    for (const tab of ['status', 'upgrade']) {
      screen.root.querySelector(`[data-tab="${tab}"]`)?.click();
      await wait(250);
      info[`${tab}Hidden`] = hiddenIn(screen.root);
      checks[`${tab}NothingHidden`] = info[`${tab}Hidden`].length === 0;
      checks[`${tab}BodyShown`] = shown('.spn-body') && document.querySelector('.spn-body').childElementCount > 0;
    }
    screen.root.querySelector('[data-tab="contract"]')?.click();
    await wait(250);
    // 옛 이름(sponsor-left 등)이었다면 숨겨졌는지 — 원인 재확인
    const probe = document.createElement('div');
    probe.innerHTML = '<div class="sponsor-left">x</div><div class="sponsor-right">x</div><section class="sponsor-box">x</section>';
    document.body.append(probe);
    info.oldNamesHidden = [...probe.children].map((n) => `${n.className}:${getComputedStyle(n).display}`);
    checks.oldNamesWereHidden = [...probe.children].every((n) => getComputedStyle(n).display === 'none');
    probe.remove();
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
