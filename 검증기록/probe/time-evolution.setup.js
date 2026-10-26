// 시간대·친밀도 진화 + 루가루암 한밤중·황혼의 모습 (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/time-evolution.png 1280 720 검증기록/probe/time-evolution.setup.js 200
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 400 && !window.__pbl; i++) await wait(50);
  const checks = {};
  const info = {};
  try {
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const { evolutionTarget, evolveOwned, setEvolutionPeriod } = await import('/src/app/evolution.ts');
    const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
    const { portraitUrl } = await import('/src/assets/roster.ts');
    const roster = window.__pbl.roster;
    const byKey = new Map(roster.map((e) => [e.key, e]));
    const byId = (id) => roster.find((e) => e.dataId === id);
    const mon = (id, patch = {}) => ({ ...createStarterOwned(byId(id)), ...patch });
    const target = (id, patch, period) => {
      setEvolutionPeriod(period);
      return evolutionTarget(byId(id), mon(id, patch), byKey)?.dataId ?? null;
    };
    // 루가루암
    const midnight = byId('lycanrocmidnight');
    const dusk = byId('lycanrocdusk');
    info.forms = [midnight, dusk].map((e) => e && `${e.key} ${e.ko} ${e.types} ${e.abilities.map((a) => a.id)}`);
    checks.formsInRoster = Boolean(midnight?.available && dusk?.available);
    checks.rockruffDay = target('rockruff', { level: 25 }, '낮') === 'lycanroc';
    checks.rockruffNight = target('rockruff', { level: 25 }, '밤') === 'lycanrocmidnight';
    checks.rockruffDusk = target('rockruff', { level: 25 }, '황혼') === 'lycanrocdusk';
    checks.rockruffLowLevel = target('rockruff', { level: 24 }, '밤') === null;
    // 이브이
    checks.eeveeLowFriendship = target('eevee', { friendship: 100 }, '낮') === null;
    checks.eeveeDay = target('eevee', { friendship: 160 }, '낮') === 'espeon';
    checks.eeveeNight = target('eevee', { friendship: 160 }, '밤') === 'umbreon';
    checks.eeveeFairy = target('eevee', { friendship: 160, moves: ['tackle', 'babydolleyes'] }, '밤') === 'sylveon';
    checks.eeveeStoneFirst = target('eevee', { friendship: 200, item: 'firestone' }, '밤') === 'flareon';
    // 코스모움 · 친밀도 진화
    checks.cosmoem = target('cosmoem', { level: 53 }, '낮') === 'solgaleo' && target('cosmoem', { level: 53 }, '밤') === 'lunala';
    checks.riolu = target('riolu', { friendship: 160 }, '낮') === 'lucario' && target('riolu', { friendship: 160 }, '밤') === null;
    checks.pichu = target('pichu', { friendship: 160 }, '밤') === 'pikachu' && target('pichu', { friendship: 50 }, '밤') === null;
    checks.levelEvoUnchanged = target('charmander', { level: 16 }, '밤') === 'charmeleon';
    // 실제 진화: 밤에 암멍이 → 한밤중의 모습 (세이브 시간대를 따른다)
    const career = createStarterCareer('t', byId('rockruff'));
    career.owned[0].level = 25;
    career.player = { ...career.player, period: '밤' };
    setEvolutionPeriod('낮');
    const evolved = evolveOwned(career, byKey, career.owned[0].id);
    info.evolved = evolved && `${evolved.to.ko} ability=${evolved.mon.ability}`;
    checks.evolveUsesSavePeriod = evolved?.to.dataId === 'lycanrocmidnight';
    // 그림
    for (const [name, e] of [['midnight', midnight], ['dusk', dusk]]) {
      const set = await loadSpriteSet(e, false, false).catch(() => null);
      const shiny = await loadSpriteSet(e, true, false).catch(() => null);
      checks[`${name}Sprite`] = Boolean(set && shiny);
      checks[`${name}Portrait`] = await new Promise((res) => { const im = new Image(); im.onload = () => res(true); im.onerror = () => res(false); im.src = portraitUrl(e, false, false); });
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
