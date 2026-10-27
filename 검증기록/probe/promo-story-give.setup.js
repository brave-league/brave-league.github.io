// 승급 팝업 '사파리존에 Lv.N까지의 포켓몬이 등장한다!' · 스토리 보상 시설(울타리)·가구·바닥 타일 (2026-10-27)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/promo-story-give.png 1280 720 검증기록/probe/promo-story-give.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { PromotionPopup } = await import('/src/ui/promotionPopup.ts');
    const lines = (rank, champion = false) => {
      const popup = new PromotionPopup({ previousRank: '주니어', rank, capacity: 9, levelCap: 30, unlockedGroup: null, portrait: null, champion }, () => undefined);
      return [...popup.root.querySelectorAll('.promotion-popup-line')].map((n) => n.textContent);
    };
    info.super = lines('슈퍼');
    checks.superSafari = info.super.includes('• 사파리존에 Lv.20까지의 포켓몬이 등장한다!');
    checks.braveSafari = lines('브레이브').includes('• 사파리존에 Lv.50까지의 포켓몬이 등장한다!');
    checks.championSafari = lines('챔피언', true).includes('• 사파리존에 Lv.65까지의 포켓몬이 등장한다!');
    // 화면 확인용: 브레이브 팝업을 띄워 둔다
    const shown = new PromotionPopup({ previousRank: '마스터', rank: '브레이브', capacity: 18, levelCap: 65, unlockedGroup: null, portrait: null, champion: false }, () => undefined);
    shown.show();

    // 스토리 보상: 시설·가구·바닥 타일
    const { StoryRunner } = await import('/src/ui/story/storyRunner.ts');
    info.runner = typeof StoryRunner;
    const decor = await import('/src/app/decor.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    const a = decor.addDecorOwned(c, 'f106', 2);
    const b = decor.addDecorOwned(a, 'floor:fire', 5);
    checks.addDecorOwned = b.decor.owned.f106 === 2 && b.decor.owned['floor:fire'] === 5;
    // 폼: 보상 종류에 시설·가구가 있다
    const forms = await import('/src/ui/story/storyForms.ts');
    const step = { id: 's1', kind: 'give', reward: { kind: 'furniture', item: 'f106', amount: 1 }, popup: true };
    const ctx = { onChange: () => undefined, rerender: () => undefined, stories: () => [], characters: () => [], byKey, roster: window.__pbl.roster };
    let formEl = null;
    try {
      formEl = forms.stepForm ? forms.stepForm(step, ctx) : null;
    } catch (error) {
      info.formError = String(error);
    }
    const options = formEl ? [...formEl.querySelectorAll('option')].map((o) => o.textContent) : [];
    info.formOptions = options.filter((t) => /시설|가구/.test(t)).slice(0, 4);
    checks.formKinds = options.includes('시설 (울타리)') && options.includes('가구·바닥 타일');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
