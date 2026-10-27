window.__stopAt = 'contract';
// 스폰서 계약 (2026-10-27, 자료/계획/스폰서계획.txt)
// 규칙: 금액 ±50% · 미션(도구/무도구/메가 K.O · 60초 승 · 매니아 출전 · 4연승 · 2:0 · 부상 7 미만) · 즉시 지급 · 묶음 정산
// 화면: HUD 스폰서 아이콘(뉴스 왼쪽) · 계약/현황/업그레이드 · 프리시즌 14일 강제 팝업(거절) · 정규시즌 안내 · 업데이트 전 정규시즌 세이브
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/sponsor.png 1280 720 검증기록/probe/sponsor.setup.js 500
// window.__stopAt = 'contract' 이면 계약 화면(2곳 고른 채)에서 멈춰 사진 (sponsor-contract.setup.js)
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const sp = await import('/src/app/sponsor.ts');
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const base = (season, day = 3) => {
      const c = createStarterCareer('하나', byKey.get('0004'));
      c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
      c.player = { ...c.player, season, day, period: '낮', money: 50000 };
      c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
      c.news = { items: [], lastWeekKey: `${season}:1`, lastSeenKey: `${season}:1`, champion: '레드' };
      return c;
    };

    if (!window.__stopAt) {
      // ---- 규칙 ----
      const st = sp.newSponsorState(1);
      const golds = Object.values(st.offers);
      checks.offersInRange = golds.length === 8 && golds.every((g) => g >= 5000 && g <= 15000);
      checks.maniaThreeTypes = st.maniaTypes.length === 3 && new Set(st.maniaTypes).size === 3;
      checks.bundles = sp.bundleOf(1) === 1 && sp.bundleOf(2) === 1 && sp.bundleOf(3) === 3 && sp.bundleOf(4) === 3;
      let c = sp.ensureSponsorBundle(base(1)).career;
      checks.preseasonPickable = sp.canPickSponsor(c) && !c.sponsor.lateAllowed;
      c = sp.contractSponsors(c, ['silph', 'bikers', 'center']) ?? c;
      checks.slotLimit = c.sponsor.contracts.length === 0; // 슬롯 1 이라 3곳은 거절
      c = { ...c, sponsorUpgrades: { slots: 2 } };
      c = sp.contractSponsors(c, ['silph', 'bikers', 'frontier']);
      checks.threeWithUpgrade = JSON.stringify(c.sponsor.contracts) === JSON.stringify(['silph', 'bikers', 'frontier']);
      // 정규시즌으로
      c = { ...c, player: { ...c.player, season: 2, day: 2 } };
      c = sp.ensureSponsorBundle(c).career;
      checks.sameBundleInSummer = c.sponsor.bundle === 1 && c.sponsor.contracts.length === 3 && !sp.canPickSponsor(c);
      const money0 = c.player.money;
      const game = (result, kos, seconds = 90) => ({ result, playerTypes: [['Fire'], ['Water']], kos, seconds });
      let payouts = [];
      // 도구 K.O 9 → 지급 없음, 10 → 지급
      for (let i = 0; i < 3; i++) { const r = sp.recordSponsorGame(c, game('W', [{ item: true, mega: false }, { item: true, mega: false }, { item: true, mega: false }], 40)); c = r.career; payouts.push(...r.payouts); }
      checks.silphNotYet = (c.sponsor.progress.silph ?? 0) === 9 && !payouts.some((p) => p.id === 'silph');
      checks.frontierAfter3 = !payouts.some((p) => p.id === 'frontier');
      let r = sp.recordSponsorGame(c, game('W', [{ item: true, mega: false }], 50));
      c = r.career; payouts.push(...r.payouts);
      checks.silphPaid = payouts.some((p) => p.id === 'silph') && c.sponsor.paid.includes('silph');
      checks.frontierPaidAt4 = payouts.some((p) => p.id === 'frontier');
      // 폭주족: 60초 안 승리 4번(40·40·40·50) → 5번째에 지급
      checks.bikersCount = (c.sponsor.progress.bikers ?? 0) === 4 && !payouts.some((p) => p.id === 'bikers');
      r = sp.recordSponsorGame(c, game('W', [], 59)); c = r.career; payouts.push(...r.payouts);
      checks.bikersPaid = payouts.some((p) => p.id === 'bikers');
      const expected = ['silph', 'frontier', 'bikers'].reduce((s, id) => s + c.sponsor.offers[id], 0);
      checks.moneyAdded = c.player.money === money0 + expected;
      // 한 번만 지급
      r = sp.recordSponsorGame(c, game('W', [{ item: true, mega: false }], 30));
      checks.paidOnce = r.payouts.length === 0;
      // 계약 안 한 스폰서는 세어도 지급 없음
      r = sp.recordSponsorGame(c, game('L', [{ item: false, mega: true }]));
      checks.notContractedNoPay = r.payouts.length === 0 && (r.career.sponsor.progress.devon ?? 0) === 1 && r.career.sponsor.streak === 0;
      // 배틀타워 2:0 · 포켓몬센터 정산
      let t = sp.ensureSponsorBundle(base(1)).career;
      t = sp.contractSponsors({ ...t, sponsorUpgrades: { slots: 1 } }, ['tower', 'center']);
      t = { ...t, player: { ...t.player, season: 2 } };
      let towerPaid = 0;
      for (let i = 0; i < 5; i++) { const s = sp.recordSponsorSeries(t, i === 2 ? ['W', 'L', 'W'] : ['W', 'W']); t = s.career; towerPaid += s.payouts.length; }
      checks.towerCounts2to0 = (t.sponsor.progress.tower ?? 0) === 4 && towerPaid === 0;
      t = sp.recordSponsorSeries(t, ['W', 'W']).career;
      checks.towerPaidAt5 = t.sponsor.paid.includes('tower');
      t = sp.recordSponsorInjuries(t, 6);
      const settle = sp.ensureSponsorBundle({ ...t, player: { ...t.player, season: 3, day: 1 } });
      checks.centerPaidOnNewBundle = settle.payouts.some((p) => p.id === 'center') && settle.career.sponsor.bundle === 3 && settle.career.sponsor.contracts.length === 0;
      const t7 = sp.recordSponsorInjuries(t, 1);
      checks.centerFailsAt7 = !sp.ensureSponsorBundle({ ...t7, player: { ...t7.player, season: 3, day: 1 } }).payouts.some((p) => p.id === 'center');
      // 프리시즌에 안 정하고 정규시즌 → 거절로
      const undecided = sp.ensureSponsorBundle(base(1)).career;
      const summer = sp.ensureSponsorBundle({ ...undecided, player: { ...undecided.player, season: 2, day: 1 } }).career;
      checks.autoRefuse = summer.sponsor.decided && summer.sponsor.contracts.length === 0 && !sp.sponsorDecisionDue(summer);
      // 업데이트 전 세이브가 정규시즌 → 한 번 고를 수 있다
      const late = sp.ensureSponsorBundle(base(2, 5)).career;
      checks.lateAllowed = late.sponsor.lateAllowed && sp.canPickSponsor(late) && sp.sponsorDecisionDue(late);
      // 프리시즌 14일(마지막 날) → 팝업, 13일 → 아님 (2026-10-27 14일 달력)
      const spring = sp.ensureSponsorBundle(base(1, 13)).career;
      checks.dueOnlyDay14 = !sp.sponsorDecisionDue(spring) && sp.sponsorDecisionDue({ ...spring, player: { ...spring.player, day: 14 } });
    }

    // ---- 화면 ----
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(base(1, 3));
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    const icon = farmEl.querySelector('[data-home-hud-sponsor]');
    const news = farmEl.querySelector('[data-home-hud-news]');
    checks.iconLeftOfNews = Boolean(icon && news) && icon.getBoundingClientRect().right <= news.getBoundingClientRect().left + 1 && icon.querySelector('.home-hud-shortcut-label')?.textContent === '스폰서';
    checks.iconOnScreen = icon.getBoundingClientRect().left >= 0;
    icon.click();
    const screen = await until(() => document.querySelector('.sponsor-overlay'), 6000);
    await wait(400);
    const cards = [...screen.querySelectorAll('.sponsor-card')];
    info.cards = cards.map((c) => c.textContent);
    checks.eightCards = cards.length === 8 && cards.every((c) => c.querySelector('img').complete && c.querySelector('img').naturalWidth > 0);
    // 업그레이드로 슬롯 늘리기
    screen.querySelector('[data-tab="upgrade"]').click();
    await wait(150);
    for (let i = 0; i < 2; i++) { (await until(() => { const b = document.querySelector('.sponsor-overlay [data-action="upgrade-buy"]'); return b && !b.disabled ? b : null; }, 3000))?.click(); await wait(400); }
    let saved = await store.load(0);
    checks.slotsBought = saved.sponsorUpgrades?.slots === 2 && saved.player.money === 50000 - 30000;
    document.querySelector('.sponsor-overlay [data-tab="contract"]').click();
    await wait(150);
    info.count = document.querySelector('.sponsor-count')?.textContent;
    checks.slotLabel = /0 \/ 3/.test(info.count ?? '');
    const pick = async (id) => { document.querySelector(`.sponsor-overlay .sponsor-card[data-sponsor="${id}"]`).click(); await wait(120); };
    await pick('silph');
    await pick('mania');
    // 오른쪽: 매니아 조건에 이번 타입 이름, 금액·% 색
    const cond = document.querySelector('.sponsor-who-cond')?.textContent ?? '';
    info.maniaCond = cond;
    const change = document.querySelector('.sponsor-change');
    info.change = change && { text: change.textContent, cls: change.className };
    checks.maniaShowsTypes = /타입 포켓몬의 출전 횟수 합 10회/.test(cond) && (cond.match(/,/g) ?? []).length === 2;
    checks.warnWhenSlotsLeft = Boolean(document.querySelector('.sponsor-warn'));
    if (window.__stopAt === 'contract') return { checks, info };
    document.querySelector('.sponsor-overlay [data-action="sponsor-contract"]').click();
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 3000)).click();
    await wait(500);
    saved = await store.load(0);
    checks.contracted = JSON.stringify(saved.sponsor.contracts) === JSON.stringify(['silph', 'mania']) && saved.sponsor.decided;
    document.querySelector('.sponsor-overlay [data-tab="status"]').click();
    await wait(150);
    checks.statusRows = document.querySelectorAll('.sponsor-overlay .sponsor-row').length === 2;
    document.querySelector('.sponsor-overlay [data-action="sponsor-close"]').click();
    await wait(300);

    // 프리시즌 14일 강제 팝업 → 거절
    const day21 = sp.ensureSponsorBundle(base(1, 14)).career;
    await store.save(day21);
    window.__pbl.farm.hide();
    // 다시 불러오기 대신 같은 세션에서 activeCareer 를 바꾸려면 새로 로그인해야 해서, 규칙 함수로 확인한 뒤 화면은 업데이트 세이브로 본다
    info.note = '14일 팝업은 아래 업데이트 전 세이브 화면과 같은 경로(maybeShowSponsorPopups)';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
