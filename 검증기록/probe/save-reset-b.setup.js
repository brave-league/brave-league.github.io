// 세이브 초기화 2단계 (save-reset-a 다음에 같은 일렉트론 저장소로): 초기화 뒤 남은 것이 없는지,
// 게스트로 들어가면 처음(캐릭터 선택)부터인지, 새로 만든 세이브가 막 만든 새 세이브와 같은 값인지 비교한다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/save-reset-b.png 1280 720 검증기록/probe/save-reset-b.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const info = {};
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const store = new LocalCareerStore(guestDbName());
    info.saveGone = (await store.load(0)) === null;
    info.localStorageKeys = Object.keys(localStorage).sort();
    document.querySelector('[data-action="guest"]').click();
    // 캐릭터 선택 → 이름 → 스타팅 → 파트너
    const pick = await until(() => document.querySelector('.character-select-card, [data-character]'), 20000);
    info.characterSelect = Boolean(pick);
    const clickText = async (re, ms = 8000) => {
      const btn = await until(() => [...document.querySelectorAll('button')].find((b) => b.offsetParent && re.test(b.textContent.trim())), ms);
      btn?.click();
      return Boolean(btn);
    };
    pick?.click();
    (await until(() => document.querySelector('.character-answer.is-yes'), 8000))?.click();
    const name = await until(() => document.querySelector('.character-name-input'), 8000);
    if (name) { name.value = '새사람'; name.dispatchEvent(new Event('input', { bubbles: true })); }
    await wait(200);
    document.querySelector('.character-name-next')?.click();
    (await until(() => document.querySelector('.character-answer.is-yes'), 8000))?.click();
    const card = await until(() => document.querySelector('[data-start-mode="original"]') ?? document.querySelectorAll('[data-start-mode]')[1], 20000);
    info.modes = [...document.querySelectorAll('[data-start-mode]')].map((n) => n.dataset.startMode);
    card?.click();
    const mon = await until(() => document.querySelector('.starter-card[data-key="0001"]'), 8000);
    mon?.click();
    await wait(400);
    await clickText(/^YES$/);
    await wait(1500);
    await clickText(/다음으로/, 10000);
    await wait(3000);
    const saved = await store.load(0);
    info.newSave = Boolean(saved);
    if (saved) {
      const { createStarterCareer } = await import('/src/app/career.ts');
      const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
      const fresh = createStarterCareer('새사람', byKey.get('0001'), new Date(), saved.player.character ?? 'male');
      const keysOf = (o) => Object.keys(o).sort();
      info.topKeys = { saved: keysOf(saved), fresh: keysOf(fresh) };
      const pickVals = (x) => ({
        name: x.player.name, rank: x.player.rank, season: x.player.season, day: x.player.day, period: x.player.period, money: x.player.money,
        owned: x.owned.length, party: x.party.length, inventory: x.inventory ?? {}, story: x.story ?? null, sponsor: x.sponsor ?? null,
        decor: x.decor ?? null, news: x.news ?? null, league: x.league ? { final: x.league.final ?? null, keys: Object.keys(x.league) } : null,
        flags: x.flags, ranch: x.ranch ?? null,
      });
      info.saved = pickVals(saved);
      info.fresh = pickVals(fresh);
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return info;
})();
