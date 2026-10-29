// 사파리존 '챔피언의 들판' (2026-10-29). PBL_SHOW_LOGIN=1.
// ① 규칙: 목록 맨 끝 · 브레이브면 잠김(돈으로 못 엶) · 챔피언이면 열림 · 그림은 야생의 들판 · 모든 타입·종족값 제한 없음 · 전설류 5%
//    (rollSafariMons 를 많이 돌려 전설류 비율이 5% 근처, 야생의 들판은 3% 근처 · 들판에서는 종족값 350 넘는 일반 포켓몬도 나옴)
// ② 화면: 브레이브 세이브로 로비 → 마지막 칸 '챔피언 트레이너부터' · 목록이 스크롤되는지 → (window.__safariStop='locked' 면 여기서 찍음)
//    챔피언으로 바꿔 다시 열면 [입장] → 들어가서 야생이 나오고 배경 그림이 야생의 들판 것
// ③ 챔피언 승급 팝업에 해금 문구
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/safari-champion.png 1280 720 검증기록/probe/safari-champion.setup.js 300
(async () => {
  const STOP = window.__safariStop ?? '';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { errors: [] };
  const origErr = console.error;
  console.error = (...a) => { info.errors.push(a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 300)); origErr(...a); };
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const roster = window.__pbl.roster;
    const byKey = new Map(roster.map((e) => [e.key, e]));
    const safari = await import('/src/app/safari.ts');
    const { expProfileOf } = await import('/src/game/exp.ts');
    const maps = await safari.loadSafariMaps();
    const sorted = safari.sortSafariMaps(maps);
    const field = sorted[sorted.length - 1];
    checks.lastIsChampion = field.id === 'map_champion' && field.name === '챔피언의 들판';
    const { createStarterCareer } = await import('/src/app/career.ts');
    const brave = createStarterCareer('하나', byKey.get('0006'));
    brave.player = { ...brave.player, rank: '브레이브', money: 999999 };
    const champ = { ...brave, player: { ...brave.player, rank: '챔피언' } };
    checks.lockedForBrave = !safari.isSafariUnlocked(brave, field) && safari.unlockSafari(brave, field) === null;
    checks.openForChampion = safari.isSafariUnlocked(champ, field);
    checks.sameImage = safari.safariMapImage(field).endsWith('/safari/map_01.webp') && safari.safariThumb(field).endsWith('/safari/thumb/map_01.webp');
    // 비율: 같은 레벨 범위로 많이 굴린다
    const N = 6000;
    const count = (map) => {
      const rolled = safari.rollSafariMons(roster, map, '챔피언', N);
      const special = rolled.filter((m) => expProfileOf(m.entry).special).length;
      const strong = rolled.filter((m) => !expProfileOf(m.entry).special && (m.entry.base ?? []).reduce((s, v) => s + v, 0) > 350).length;
      const types = new Set(rolled.flatMap((m) => m.entry.types));
      return { special: +(special / N * 100).toFixed(2), strong, types: types.size };
    };
    info.champion = count(field);
    info.wild = count(sorted.find((m) => m.id === 'map_01'));
    checks.rate5 = info.champion.special > 4.2 && info.champion.special < 5.8;
    checks.wildRate3 = info.wild.special > 2.3 && info.wild.special < 3.7;
    checks.noBaseCap = info.champion.strong > 0 && info.wild.strong === 0;
    checks.allTypes = info.champion.types >= 18;

    // ② 화면
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    const c = createStarterCareer('하나', byKey.get('0006'), new Date(), 'female');
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true, starterId: c.party[0] };
    c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '하나' };
    c.player = { ...c.player, rank: '브레이브', season: 1, day: 3, period: '낮', money: 1000 };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(1)), decided: true };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    window.__pbl.farm.onMenuSelect('outing', '사파리존');
    await until(() => document.querySelector('.safari-list'), 8000);
    await wait(500);
    const list = document.querySelector('.safari-list');
    const cards = [...list.querySelectorAll('.safari-card')];
    const last = cards[cards.length - 1];
    info.cards = cards.length;
    info.lastText = last?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 120);
    checks.lastLocked = last?.dataset.map === 'map_champion' && last.classList.contains('is-locked') && /챔피언 트레이너부터/.test(last.textContent) && !last.querySelector('[data-action="unlock"]');
    info.scroll = { client: list.clientHeight, scroll: list.scrollHeight, overflow: getComputedStyle(list).overflowY };
    checks.scrolls = list.scrollHeight > list.clientHeight && /auto|scroll/.test(info.scroll.overflow);
    list.scrollTop = list.scrollHeight;
    await wait(200);
    const lr = last.getBoundingClientRect(), lsr = list.getBoundingClientRect();
    checks.lastVisibleAfterScroll = lr.bottom <= lsr.bottom + 2;
    if (STOP === 'locked') return { checks, info };
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
