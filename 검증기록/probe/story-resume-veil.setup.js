// 스토리 이벤트 배틀(VS 화면)에서 껐다가 '이어하기' 하면 검은 화면에서 안 넘어가던 문제 (2026-10-28 제보).
// 체크포인트가 없는 스토리(유리의 점검2)를 진행 중(story.active, checkpoint '')인 세이브로 게스트 입장해서
// 검은 막(.story-veil.is-on)이 걷히고 대사 → VS 화면까지 보이는지 본다. PBL_SHOW_LOGIN=1 로 찍는다.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 30000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((e) => [e.key, e]));
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
  const c = createStarterCareer('하나', byKey.get('0006'), new Date(), 'female');
  c.owned = [...c.owned, ...['0025', '0133', '0009'].map((k) => createWildOwned(byKey.get(k), 25))];
  c.party = c.owned.map((m) => m.id);
  const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
  const STORY = 'story-9-copy';
  c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
  // 이 스토리만 '진행 중' — 시작할 때 저장되는 그대로 (체크포인트 없음, 끝낸 스텝 없음)
  c.story = {
    active: { id: STORY, checkpoint: '', vars: {}, doneSteps: [] },
    done: Object.fromEntries(stories.filter((s) => s.id !== STORY).map((s) => [s.id, { at: 0, count: 1 }])),
  };
  c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '하나' };
  c.player = { ...c.player, rank: '슈퍼', season: 1, day: 8, period: '낮' };
  const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
  c.sponsor = { ...newSponsorState(bundleOf(1)), decided: true };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(c);
  document.querySelector('[data-action="guest"]').click();
  const shot = () => ({
    veil: Boolean(document.querySelector('.story-veil.is-on')),
    veils: document.querySelectorAll('.story-veil').length,
    dialog: (document.querySelector('.story-dialog-overlay .tutorial-dialog-lines')?.textContent ?? '').trim().slice(0, 40),
    vs: Boolean(document.querySelector('.friendly-screen')),
  });
  const timeline = [];
  await until(() => document.querySelector('.story-dialog-overlay'), 20000);
  await wait(1500);
  timeline.push({ at: 'dialog', ...shot() });
  // 대사를 클릭으로 넘긴다 (막이 덮여 있으면 클릭이 막에 걸린다)
  for (let i = 0; i < 8 && !document.querySelector('.friendly-screen'); i++) {
    const target = document.elementFromPoint(640, 600);
    target?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    target?.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    target?.click();
    await wait(900);
  }
  timeline.push({ at: 'after-clicks', top: document.elementFromPoint(640, 600)?.className ?? '', ...shot() });
  const active = (await store.load(0))?.story?.active ?? null;
  return { timeline, active };
})();
