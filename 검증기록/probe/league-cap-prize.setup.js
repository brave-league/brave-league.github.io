// 리그 결승 1·2위 병뚜껑 보상 (2026-10-28): 주니어·슈퍼·하이퍼 은색 1 · 마스터 금색 1 · 브레이브 1위 금색 3 (2위 금색 1)
// 시상식 대사: '상금으로 10,000G와 은색병뚜껑을 수여합니다!' · 실제 지급은 main.ts 결승 처리(addInventory)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/league-cap-prize.png 1280 720 검증기록/probe/league-cap-prize.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { leagueCapPrize } = await import('/src/app/leagueFinal.ts');
    const table = Object.fromEntries(['junior', 'super', 'hyper', 'master', 'brave'].map((l) => [l, [leagueCapPrize(l, 'win'), leagueCapPrize(l, 'runnerUp')].map((c) => `${c.item}x${c.qty}`).join(',')]));
    info.table = table;
    checks.table = JSON.stringify(table) === JSON.stringify({
      junior: 'bottlecapx1,bottlecapx1',
      super: 'bottlecapx1,bottlecapx1',
      hyper: 'bottlecapx1,bottlecapx1',
      master: 'goldbottlecapx1,goldbottlecapx1',
      brave: 'goldbottlecapx3,goldbottlecapx1',
    });
    const { LeagueAwardScreen } = await import('/src/ui/leagueAwardScreen.ts');
    const entry = window.__pbl.roster[0];
    const team = { name: '하나', roster: [entry], image: null };
    const base = { leagueKo: '주니어리그', champion: team, runnerUp: { ...team, name: '카일' }, mvp: { trainerName: '하나', monName: entry.ko, entry, koCount: 3, shiny: false, gender: 'none' }, promotions: [], winPrize: 10000, runnerPrize: 5000, championIsPlayer: true, runnerUpIsPlayer: false, brave: false };
    const lines = (data) => new LeagueAwardScreen(data, () => undefined).lines.map((l) => l.text);
    const j = lines({ ...base, winItem: '은색병뚜껑', runnerItem: '은색병뚜껑' });
    info.junior = j.filter((t) => t.startsWith('상금으로'));
    checks.juniorText = j.includes('상금으로 10,000G와 은색병뚜껑을 수여합니다!') && j.includes('상금으로 5,000G와 은색병뚜껑을 수여합니다!');
    const b = lines({ ...base, leagueKo: '브레이브리그', brave: true, winPrize: 50000, runnerPrize: 25000, winItem: '금색병뚜껑 3개', runnerItem: '금색병뚜껑' });
    info.brave = b.filter((t) => t.startsWith('상금으로'));
    checks.braveText = b.includes('상금으로 50,000G와 금색병뚜껑 3개를 수여합니다!');
    const none = lines(base);
    checks.noItemText = none.includes('상금으로 10,000G를 수여합니다!');
    const src = await (await fetch('/src/main.ts')).text();
    checks.mainGrants = /leagueCapPrize\(league, winnerId === ["']player["'] \? ["']win["'] : ["']runnerUp["']\)/.test(src) && /addInventory\(career, cap\.item, cap\.qty\)/.test(src);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
