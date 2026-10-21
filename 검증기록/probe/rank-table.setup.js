// 트레이너 등급 표 검증 (2026-10-21, src/app/ranks.ts)
//  - 등급 6개(주니어·슈퍼·하이퍼·마스터·브레이브·챔피언)와 성장 제한 20/30/40/50/65/100, 배팅 1,000~5,000·챔피언 10,000,
//    사파리 최대 10/20/30/40/50/65, 목장 6/10/15/20/25/30
//  - 이름: 챔피언만 '챔피언', 나머지 'n 트레이너'. 모르는 등급은 주니어. 게임 최대 레벨 100
//  - 성장 제한(applyBattleResult): 주니어 Lv.19 가 큰 경험치를 얻어도 Lv.20 에서 멈추고 넘친 경험치는 버림,
//    슈퍼로 오르면 다시 쌓임, 이미 제한을 넘은 포켓몬은 레벨 그대로·경험치 0, 결과창 '레벨 제한 (주니어 Lv.20)'
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/rank-table.png 1280 760 검증기록/probe/rank-table.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await wait(50);
  const checks = {};
  const result = {};
  const R = await import('/src/app/ranks.ts');
  const { LEVEL_MAX } = await import('/src/game/build.ts');
  const { EXP_LEVEL_MAX, expForLevel } = await import('/src/game/exp.ts');
  const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
  const { applyBattleResult } = await import('/src/app/freeBattle.ts');
  const { BattleResultScreen } = await import('/src/ui/battleResultScreen.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));

  // ── 표 ──
  checks.ranks = R.RANKS.join() === '주니어,슈퍼,하이퍼,마스터,브레이브,챔피언';
  const col = (k) => R.RANKS.map((r) => R.RANK_TABLE[r][k]).join();
  checks.levelCaps = col('levelCap') === '20,30,40,50,65,100';
  checks.betLimits = col('betLimit') === '1000,2000,3000,4000,5000,10000';
  checks.safariMax = col('safariMax') === '10,20,30,40,50,65';
  checks.ranch = col('ranchCapacity') === '6,10,15,20,25,30';
  checks.labels = R.rankLabel('챔피언') === '챔피언' && R.rankLabel('마스터') === '마스터 트레이너' && R.rankLabel(undefined) === '주니어 트레이너' && R.rankOf('없는등급') === '주니어';
  checks.levelMax100 = LEVEL_MAX === 100 && EXP_LEVEL_MAX === 100 && R.levelCapOf('챔피언') === 100;

  // ── 성장 제한 ──
  const char = byKey.get('0004');
  const make = (rank, level) => {
    const career = createStarterCareer('게스트', char);
    const mon = career.owned[0];
    mon.level = level;
    mon.exp = expForLevel(char.no, level);
    career.player = { ...career.player, rank };
    return { career, id: mon.id };
  };
  // 큰 경험치를 주는 야생 (Lv.60 갸라도스 셋)
  const gyara = byKey.get('0130');
  const wilds = [0, 1, 2].map(() => ({ entry: gyara, owned: createWildOwned(gyara, 60), level: 60 }));
  const a = make('주니어', 19);
  const resA = applyBattleResult(a.career, byKey, [a.id], wilds, true);
  const rowA = resA.rows[0];
  const monA = resA.career.owned.find((m) => m.id === a.id);
  result.junior = { after: rowA.afterLevel, exp: monA.exp, capExp: expForLevel(char.no, 20), gain: rowA.gain, total: resA.totalGain };
  checks.juniorCapped = rowA.afterLevel === 20 && monA.level === 20 && monA.exp === expForLevel(char.no, 20) && rowA.gain < resA.totalGain && rowA.levelCap === 20 && rowA.capRank === '주니어';
  // 같은 주니어에서 한 번 더: 경험치 0
  const again = applyBattleResult(resA.career, byKey, [a.id], wilds, true);
  checks.juniorStays = again.rows[0].gain === 0 && again.rows[0].afterLevel === 20;
  // 슈퍼로 오르면 다시 쌓인다
  const promoted = { ...resA.career, player: { ...resA.career.player, rank: '슈퍼' } };
  const resB = applyBattleResult(promoted, byKey, [a.id], wilds, true);
  result.super = { after: resB.rows[0].afterLevel, gain: resB.rows[0].gain };
  checks.superGrows = resB.rows[0].afterLevel > 20 && resB.rows[0].afterLevel <= 30 && resB.rows[0].gain > 0;
  // 이미 제한을 넘은 포켓몬(주니어인데 Lv.25): 그대로
  const c = make('주니어', 25);
  const resC = applyBattleResult(c.career, byKey, [c.id], wilds, true);
  checks.overCapKept = resC.rows[0].afterLevel === 25 && resC.rows[0].gain === 0;

  // ── 결과창 문구 ──
  const screen = new BattleResultScreen({
    win: true,
    draw: false,
    wilds,
    rows: again.rows,
    totalGain: again.totalGain,
    byKey,
    saveError: '',
    onConfirm: async () => {},
  });
  screen.show();
  await wait(300);
  const gainText = [...document.querySelectorAll('.sky-result-gain')].map((n) => n.textContent);
  const levelText = [...document.querySelectorAll('.sky-result-level')].map((n) => n.textContent);
  result.screen = { gainText, levelText };
  checks.resultText = gainText.includes('레벨 제한 (주니어 Lv.20)') && levelText.includes('Lv.20 (제한)');
  screen.root.remove();
  document.querySelectorAll('.sky-scene-backdrop').forEach((n) => n.remove());

  result.checks = checks;
  result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
  return result;
})();
