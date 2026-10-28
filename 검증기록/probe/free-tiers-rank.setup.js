// 프리배틀 마스터·브레이브·챔피언 배틀 (2026-10-28 사용자): 마스터 40~55 3단계 · 브레이브 55~70 3단계 · 챔피언 70~100 6단계,
// 그 등급 트레이너가 되어야 열리고 승급 팝업에 '프리배틀에서 ○○배틀이 해금됐다!'.
// ① 등급별 해금(battleGroupUnlocked) · 승급 팝업 문구(freeBattleUnlockedBy) ② 새 12단계 야생 팀이 레벨 범위 안에서 만들어짐
// ③ 마스터 세이브로 로비: 마스터까지 열림, 브레이브·챔피언 잠김(여는 등급 표시) ④ 챔피언 세이브로 로비: 모두 열림 · 화면 안에 들어옴 (캡처)
// ⑤ 챔피언 승급 팝업에 챔피언 배틀 해금 줄
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/free-tiers-rank.png 1280 720 검증기록/probe/free-tiers-rank.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const roster = window.__pbl.roster;
    const fb = await import('/src/app/freeBattle.ts');
    const { battleGroupUnlocked } = await import('/src/app/battleUpgrades.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const byKey = new Map(roster.map((e) => [e.key, e]));
    const careerAt = (rank) => { const c = createStarterCareer('단계검증', byKey.get('0004')); return { ...c, player: { ...c.player, rank } }; };
    // 목장으로 바로 들어가는 세이브 (튜토리얼·스토리·뉴스 끝냄)
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    const farmSave = (rank) => {
      const c = careerAt(rank);
      c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
      c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
      c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '하나' };
      return c;
    };

    // ①
    const ranks = ['주니어', '슈퍼', '하이퍼', '마스터', '브레이브', '챔피언'];
    info.unlocked = Object.fromEntries(ranks.map((rank) => [rank, fb.FREE_BATTLE_GROUPS.filter((g) => battleGroupUnlocked(careerAt(rank), g.id)).map((g) => g.short).join(',')]));
    checks.unlockByRank = ranks.every((rank, i) => info.unlocked[rank].split(',').length === i + 1);
    info.popupGroup = Object.fromEntries(ranks.map((rank) => [rank, fb.freeBattleUnlockedBy(rank)]));
    checks.popupGroups = JSON.stringify(Object.values(info.popupGroup)) === JSON.stringify([null, '중급', '고급', '마스터', '브레이브', '챔피언']);

    // ②
    const want = { master: [[40, 45], [45, 50], [50, 55]], brave: [[55, 60], [60, 65], [65, 70]], champion: [[70, 75], [75, 80], [80, 85], [85, 90], [90, 95], [95, 100]] };
    info.newTiers = fb.FREE_BATTLE_TIERS.filter((t) => want[t.group]).map((t) => `${t.id} ${t.ko} ${t.desc}`);
    checks.tierRanges = Object.entries(want).every(([group, ranges]) => {
      const tiers = fb.FREE_BATTLE_TIERS.filter((t) => t.group === group);
      return tiers.length === ranges.length && tiers.every((t, i) => t.minLevel === ranges[i][0] && t.maxLevel === ranges[i][1] && t.desc === `LV.${ranges[i][0]}~${ranges[i][1]} 야생과 대결합니다.`);
    });
    const rolls = [];
    let rollOk = true;
    for (const tier of fb.FREE_BATTLE_TIERS.filter((t) => want[t.group])) {
      for (let k = 0; k < 15; k++) {
        try {
          const team = fb.rollWildTeam(roster, 3, tier);
          if (!team.every((w) => w.level >= tier.minLevel && w.level <= tier.maxLevel && w.owned.level === w.level)) rollOk = false;
          if (k === 0) rolls.push(`${tier.id}: ${team.map((w) => `${w.entry.ko} Lv${w.level}`).join(', ')}`);
        } catch (error) {
          rollOk = false;
          rolls.push(`${tier.id}: ${error}`);
        }
      }
    }
    info.rolls = rolls;
    checks.wildTeamsInRange = rollOk;

    // ③·④ 로비
    const store = new LocalCareerStore(guestDbName());
    const openLobby = async () => {
      const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
      info.farmShown = Boolean(farm);
      if (!farm) return null;
      await wait(1500);
      for (let i = 0; i < 4; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .news-popup [data-action="close"], [data-action="news-close"]')?.click(); await wait(200); }
      const menu = farm.querySelector('.home-menu');
      menu.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
      await wait(80);
      // 배틀 메뉴는 배틀 팝업(프리배틀·타이틀매치)을 연다
      (await until(() => document.querySelector('.battle-hub-overlay [data-action="free"]'), 5000))?.click();
      const got = await until(() => { const rows = [...document.querySelectorAll('.sky-choice[data-tier]')]; return rows.length === 21 ? rows : null; }, 8000);
      info.lobbyDebug = { tierRows: document.querySelectorAll('.sky-choice[data-tier]').length, battleMenu: Boolean(menu?.querySelector('.home-menu-item[data-menu="battle"]')), rows: [...(menu?.querySelectorAll('.home-menu-row') ?? [])].map((r) => r.dataset.item), overlays: [...document.querySelectorAll('body > div')].filter((d) => getComputedStyle(d).position === 'fixed' && d.offsetWidth > 0).map((d) => d.className).slice(0, 12) };
      return got;
    };
    await store.delete(0).catch(() => {});
    await store.save(farmSave('마스터'));
    document.querySelector('[data-action="guest"]').click();
    const masterRows = await openLobby();
    checks.lobby21 = Boolean(masterRows);
    if (masterRows) {
      info.masterTitles = [...document.querySelectorAll('.sky-tier-group-title')].map((n) => n.textContent);
      info.masterDisabled = masterRows.filter((b) => b.disabled).map((b) => b.dataset.tier);
      checks.masterLocks = JSON.stringify(info.masterDisabled) === JSON.stringify([...['brave-1', 'brave-2', 'brave-3'], ...[1, 2, 3, 4, 5, 6].map((n) => `champion-${n}`)]);
      checks.lockedTitlesNameRank = info.masterTitles[4] === '브레이브 배틀 · 잠김 (브레이브 트레이너부터)' && info.masterTitles[5] === '챔피언 배틀 · 잠김 (챔피언 트레이너부터)' && info.masterTitles[3] === '마스터 배틀';
    }
    // 챔피언: 로비 부품을 챔피언 세이브의 해금으로 바로 띄워 캡처
    document.querySelectorAll('.sky-scene-backdrop').forEach((n) => n.remove());
    const { BattleLobby } = await import('/src/ui/battleLobby.ts');
    const champ = careerAt('챔피언');
    const lobby = new BattleLobby({ party: [], byKey, unlockedGroups: fb.FREE_BATTLE_GROUPS.map((g) => g.id).filter((g) => battleGroupUnlocked(champ, g)), onChangeTactics: async () => undefined, onStart: () => undefined, onClose: () => undefined });
    lobby.show();
    await wait(500);
    const rows = [...document.querySelectorAll('.sky-choice[data-tier]')];
    checks.championAllOpen = rows.length === 21 && rows.every((b) => !b.disabled);
    const panel = document.querySelector('.sky-scene');
    const body = document.querySelector('.sky-scene-body');
    info.fit = { panelH: Math.round(panel?.getBoundingClientRect().height ?? 0), winH: innerHeight, bodyScroll: body?.scrollHeight, bodyClient: body?.clientHeight, bottom: Math.round(rows[rows.length - 1]?.getBoundingClientRect().bottom ?? 0) };
    // 묶음이 늘어난 만큼 몸통이 스크롤되고, 끝까지 내리면 챔피언 6단계가 보인다
    info.fit.overflowY = getComputedStyle(body).overflowY;
    body.scrollTop = body.scrollHeight;
    await wait(300);
    const last = rows[rows.length - 1].getBoundingClientRect();
    const bodyBox = body.getBoundingClientRect();
    info.fit.lastAfterScroll = { top: Math.round(last.top), bottom: Math.round(last.bottom), bodyBottom: Math.round(bodyBox.bottom) };
    const hit = document.elementFromPoint(last.left + last.width / 2, last.top + last.height / 2);
    info.fit.hitLast = hit?.closest('[data-tier]')?.dataset.tier ?? hit?.className;
    checks.scrollsToChampion6 = Boolean(panel) && panel.getBoundingClientRect().height <= innerHeight && info.fit.overflowY === 'auto' && body.scrollHeight > body.clientHeight && info.fit.hitLast === 'champion-6';
    // 캡처: 마스터 배틀부터 보이게
    body.scrollTop = 0;
    document.querySelectorAll('.sky-tier-group')[3]?.scrollIntoView({ block: 'start' });
    await wait(300);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
