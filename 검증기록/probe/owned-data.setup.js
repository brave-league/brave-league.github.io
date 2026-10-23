// 소유 포켓몬 개체 데이터 검증 (src/app/career.ts):
//  - 첫 파트너: Lv.5 · 개체값 6V · 첫 번째 특성 · 성격 목록 안 · 성별이 성비에 맞음 · 기술 = Lv.5 까지 레벨업 기술의 마지막 4개
//  - 첫 시작 세이브: 봄(season 1) 1일 · 낮 · 500G · 주니어 → 목장 HUD 글자도 그대로
//  - 개발 홈 랜덤: Lv.50 · 개체값 0~31 · 기술 4개는 배울 수 있는 기술 안 · 특성은 그 포켓몬의 특성 중 하나
//  - ownedStats 가 원작 공식(개체값·성격)과 맞는지
// 게스트 세이브를 지우고 게스트로 플레이 → 이상해씨를 고른다 → 목장. 끝 상태는 목장 (캡처).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/owned-data.png 1280 760 검증기록/probe/owned-data.setup.js 600
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 8000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createDevOwned, ownedStats } = await import('/src/app/career.ts');
  const { DATA, levelUpMovesAt } = await import('/src/game/data.ts');
  const { NATURES } = await import('/src/game/build.ts');
  await new LocalCareerStore(guestDbName()).delete(0).catch(() => {});
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((e) => [e.key, e]));

  // 1) 게스트 → 이상해씨 → YES → 목장으로
  document.querySelector('[data-action="guest"]').click();
  const screen = await until(() => document.querySelector('.starter-screen'));
  screen.querySelector('.starter-card[data-key="0001"]').click();
  const dialog = await until(() => document.querySelector('.sky-dialog'));
  dialog.querySelector('[data-answer="yes"]').click();
  const go = await until(() => document.querySelector('.starter-go'));
  go.click();
  await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(500);

  // 2) 세이브
  const save = await new LocalCareerStore(guestDbName()).load(0);
  const mon = save?.owned[0];
  const entry = byKey.get('0001');
  result.player = save?.player;
  result.starter = mon && { level: mon.level, ivs: mon.ivs, evs: mon.evs, nature: mon.nature, ability: mon.ability, moves: mon.moves, pp: mon.pp, gender: mon.gender, hp: mon.hp };
  checks.starterLevel5 = mon?.level === 5;
  checks.starter6V = mon && Object.values(mon.ivs).length === 6 && Object.values(mon.ivs).every((v) => v === 31);
  checks.starterFirstAbility = mon?.ability === entry.abilities[0].id;
  checks.starterNature = NATURES.some((n) => n.id === mon?.nature);
  checks.starterGender = ['male', 'female'].includes(mon?.gender); // 이상해씨 성비 1:7 → 수컷/암컷
  const learned = levelUpMovesAt('bulbasaur', 5).slice(-4);
  result.expectedMoves = learned;
  checks.starterMoves = JSON.stringify(mon?.moves) === JSON.stringify(learned) && learned.length > 0;
  checks.starterPp = mon?.pp.every((pp, i) => pp === DATA.moves[mon.moves[i]].pp);
  checks.starterFullHp = mon?.hp === ownedStats(entry, mon).hp;
  checks.careerStart =
    save?.player.season === 1 && save.player.day === 1 && save.player.period === '낮' && save.player.rank === '주니어' && save.player.money === 500;
  // 3) 목장 HUD 글자
  const hudText = (name) => document.querySelector(`.pobre-hud-${name}`)?.textContent ?? '';
  result.hud = ['season', 'day', 'period', 'rank', 'money'].map(hudText);
  checks.hudValues = hudText('season').includes('봄') && /1/.test(hudText('day')) && hudText('period').includes('낮') && hudText('rank').includes('주니어') && hudText('money').includes('500');

  // 4) 개발 랜덤 (여러 번)
  const pikachu = roster.find((e) => e.dataId === 'pikachu');
  const devs = Array.from({ length: 40 }, () => createDevOwned(pikachu));
  const learnable = new Set(DATA.learnsets.pikachu);
  checks.devLevel50 = devs.every((d) => d.level === 50);
  checks.devIvRange = devs.every((d) => Object.values(d.ivs).every((v) => Number.isInteger(v) && v >= 0 && v <= 31));
  checks.devIvVaries = new Set(devs.map((d) => d.ivs.atk)).size > 5;
  checks.devMoves = devs.every((d) => d.moves.length === 4 && new Set(d.moves).size === 4 && d.moves.every((m) => learnable.has(m) && DATA.moves[m]));
  checks.devAbility = devs.every((d) => pikachu.abilities.some((a) => a.id === d.ability)) && new Set(devs.map((d) => d.ability)).size > 1;
  checks.devNatureVaries = new Set(devs.map((d) => d.nature)).size > 5;
  checks.devNoEv = devs.every((d) => Object.values(d.evs).every((v) => v === 0));

  // 5) 능력치 공식: 이상해씨 Lv.50, 개체값 31, 노력치 0, 고집(공격↑ 특공↓) → HP 120, 공격 69×1.1=75, 특공 85×0.9=76 (본가 공식)
  const sample = { ...devs[0], level: 50, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, nature: 'adamant' };
  const stats = ownedStats(entry, sample);
  result.sampleStats = stats;
  checks.statFormula = stats.hp === 120 && stats.atk === 75 && stats.spa === 76 && stats.def === 69;
  const lowIv = ownedStats(entry, { ...sample, ivs: { ...sample.ivs, atk: 0 } });
  checks.ivMatters = lowIv.atk < stats.atk;
  return done();
})();
