// 프리배틀 야생은 스스로 교체하지 않는다 (2026-10-21, TeamSetup.noSwitch · main.ts 프리배틀 야생 팀)
//  화면 없이 Game.step() 으로 AI 대 AI 3:3 을 여러 판 돌리며 requestSwitch 를 센다.
//  - 왼쪽 noSwitch: true → 살아 있는데 바꾸는 교체 0번 (쓰러진 뒤 내보내기는 그대로)
//  - 오른쪽 기본 AI → 같은 대면에서 교체가 일어난다 (대조군: 교체 AI 가 살아 있음을 확인)
//  - main.ts 프리배틀 야생 팀이 noSwitch: true 를 넘기고 loadTeam 이 Game 까지 전한다
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/wild-no-switch.png 1280 760 검증기록/probe/wild-no-switch.setup.js 100
(async () => {
  const checks = {};
  const result = {};
  const { Game } = await import('/src/game/game.ts');
  const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
  const { createWildOwned, buildOfOwned } = await import('/src/app/career.ts');
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await new Promise((r) => setTimeout(r, 50));
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const fighter = async (key) => {
    const entry = byKey.get(key);
    const mon = createWildOwned(entry, 50);
    return { entry, sprites: await loadSpriteSet(entry), shiny: false, gender: mon.gender, build: buildOfOwned(entry, mon), mega: null };
  };
  const team = async (keys, noSwitch) => ({ members: await Promise.all(keys.map(fighter)), control: 'ai', autoSend: true, mega: 'auto', noSwitch });
  const counts = { 0: 0, 1: 0 };
  const original = Game.prototype.requestSwitch;
  Game.prototype.requestSwitch = function (side, index) {
    // 살아 있는 포켓몬을 바꾸는 요청만 센다 (쓰러진 뒤 내보내기는 빼고)
    if (this.fighters?.[side]?.alive) counts[side]++;
    return original.call(this, side, index);
  };
  const lineups = [
    [['0006', '0003', '0009'], ['0009', '0006', '0003']],
    [['0003', '0009', '0006'], ['0006', '0003', '0009']],
    [['0009', '0006', '0003'], ['0003', '0009', '0006']],
  ];
  try {
    for (let round = 0; round < 3; round++) {
      for (const [a, b] of lineups) {
        // 같은 대면을 양쪽을 바꿔서도 돌린다: noSwitch 쪽만 교체가 0 인지 본다
        for (const flip of [false, true]) {
          const left = await team(flip ? b : a, true);
          const right = await team(flip ? a : b, false);
          const game = new Game([left, right], () => {});
          for (let t = 0; t < 12000 && !game.over; t++) game.step();
        }
      }
    }
  } finally {
    Game.prototype.requestSwitch = original;
  }
  result.switches = { noSwitchSide: counts[0], normalSide: counts[1] };
  checks.wildNeverSwitches = counts[0] === 0;
  checks.normalAiStillSwitches = counts[1] > 0;
  const main = await (await fetch('/src/main.ts')).text();
  // vite 가 바꾼 코드라 따옴표·주석이 달라질 수 있다: 야생 팀 설정과 loadTeam 전달만 본다
  const flat = main.replace(/'/g, '"');
  result.flagSnippet = (flat.match(/mega: "auto",[\s\S]{0,120}/g) ?? []).map((s) => s.slice(0, 120));
  checks.freeBattleWildFlag = /mega: "auto",\s*(\/\/[^\n]*\n\s*)?noSwitch: true/.test(flat) && flat.includes('noSwitch: team.noSwitch');
  result.checks = checks;
  result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  return result;
})();
