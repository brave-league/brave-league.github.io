// 로그인 화면 오른쪽 아래 바로가기 아이콘(디스코드·운빨더전) · 좌하단 고지 문구 (2026-10-28 사용자)
// ① 아이콘 2개: 주소 · 새 탭 · 그림 로드 · 오른쪽 아래 · DEV 버튼과 겹치지 않음 · 로그인 판과 겹치지 않음
// ② 로그인 화면 좌하단 '비상업적 팬 게임 · 스프라이트: PMD SpriteCollab (CC BY-NC 4.0)': 하얀 작은 글씨 · 왼쪽 아래 · 누름 통과 · 목장에선 없음
// 캡처는 목장 (문구·아이콘이 없어야 함). 로그인 화면 캡처는 검사 도중 값으로 확인
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/login-links.png 1280 720 검증기록/probe/login-links.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  const box = (node) => node && (({ left, top, right, bottom, width, height }) => ({ left: Math.round(left), top: Math.round(top), right: Math.round(right), bottom: Math.round(bottom), w: Math.round(width), h: Math.round(height) }))(node.getBoundingClientRect());
  const overlap = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const noticeState = () => {
    const note = document.querySelector('.login-fan-notice');
    const style = note && getComputedStyle(note);
    return { text: note?.textContent, box: box(note), color: style?.color, size: style?.fontSize, events: style?.pointerEvents, z: style?.zIndex, display: style?.display };
  };
  try {
    const links = await until(() => { const all = [...document.querySelectorAll('.login-shortcut')]; return all.length === 2 && all.every((a) => a.querySelector('img')?.complete && a.querySelector('img').naturalWidth > 0) ? all : null; });
    info.links = links?.map((a) => ({ key: a.dataset.link, href: a.href, target: a.target, rel: a.rel, label: a.getAttribute('aria-label'), box: box(a), img: a.querySelector('img').naturalWidth + 'x' + a.querySelector('img').naturalHeight }));
    checks.twoIcons = Boolean(links);
    checks.discordHref = info.links?.[0]?.href === 'https://discord.gg/vKxQPScEBj';
    checks.luckyHref = info.links?.[1]?.href === 'https://gall.dcinside.com/mgallery/board/view/?id=rayquaza&no=236366';
    checks.newTab = Boolean(links) && links.every((a) => a.target === '_blank' && a.rel.includes('noopener'));
    checks.bottomRight = Boolean(links) && links.every((a) => { const b = a.getBoundingClientRect(); return b.right <= innerWidth - 8 && b.bottom <= innerHeight - 8 && b.left > innerWidth * 0.6 && b.top > innerHeight * 0.75; });
    const dev = document.querySelector('.login-dev-toggle') ?? document.querySelector('.login-dev');
    info.dev = box(dev);
    checks.noDevOverlap = !dev || links.every((a) => !overlap(box(a), box(dev)));
    const panel = document.querySelector('.login-panel, .login-card, .login-box');
    info.panel = box(panel);
    checks.noPanelOverlap = !panel || links.every((a) => !overlap(box(a), box(panel)));
    // 아이콘 가운데를 누르면 그 링크가 맞는다 (다른 겹이 가리지 않음)
    checks.clickable = Boolean(links) && links.every((a) => { const b = a.getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('.login-shortcut') === a; });

    info.noticeLogin = noticeState();
    checks.noticeText = info.noticeLogin.text === '비상업적 팬 게임 · 스프라이트: PMD SpriteCollab (CC BY-NC 4.0)';
    checks.noticeBottomLeft = info.noticeLogin.box.left <= 12 && info.noticeLogin.box.bottom >= innerHeight - 8 && info.noticeLogin.box.bottom <= innerHeight;
    checks.noticeWhiteSmall = /rgba?\(255, 255, 255/.test(info.noticeLogin.color ?? '') && parseFloat(info.noticeLogin.size) <= 12 && info.noticeLogin.events === 'none';

    // 목장에서도 보이는지 (게스트 세이브로 들어간다)
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    await until(() => window.__pbl?.roster);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('고지검증', byKey.get('0004'));
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '하나' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    if (true) {
      document.querySelector('[data-action="guest"]').click();
      const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
      await wait(1500);
      info.noticeFarm = noticeState();
      // 로그인 화면에만 (게임 전체가 아님, 사용자 지시)
      checks.noticeGoneOnFarm = Boolean(farm) && (!info.noticeFarm.box || info.noticeFarm.box.w === 0);
      checks.linksGoneOnFarm = document.querySelectorAll('.login-shortcut').length === 0 || [...document.querySelectorAll('.login-shortcut')].every((a) => a.getBoundingClientRect().width === 0);
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
