// CPU 라인업 타입 상성 + 챔피언 결정 검증 (2026-10-22).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/cpu-lineup.png 1280 720 검증기록/probe/cpu-lineup.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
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

  await until(() => window.__pbl);
  const { pickCpuLineup } = await import('/src/app/leagueSim.ts');
  const { championFromBrave, updateChampion } = await import('/src/app/news.ts');

  const mon = (species, level) => ({
    species,
    level,
    nature: 'hardy',
    ability: '',
    moves: [],
    item: null,
    ivs: null,
    evs: null,
    shiny: false,
    gender: null,
  });
  const types = {
    fire: ['Fire'],
    water: ['Water'],
    grass: ['Grass'],
    electric: ['Electric'],
    flying: ['Flying'],
    ground: ['Ground'],
    ice: ['Ice'],
    rock: ['Rock'],
  };
  const typesOf = (species) => types[species] ?? [];

  // 물 6마리 상대: 풀(2배) > 전기(2배, 물 반감) > 물(반감) > 불꽃(약점)
  const myTeam = [mon('fire', 50), mon('water', 50), mon('grass', 50), mon('electric', 50)];
  const waterFoes = Array.from({ length: 6 }, () => mon('water', 50));
  const picked = pickCpuLineup(myTeam, waterFoes, typesOf);
  result.pickedVsWater = picked.map((entry) => entry.species);
  checks.picksThree = picked.length === 3 && new Set(picked.map((entry) => entry.species)).size === 3;
  checks.typeLead = picked[0]?.species === 'grass';
  checks.typeSet = JSON.stringify(picked.map((entry) => entry.species).sort()) === JSON.stringify(['electric', 'grass', 'water']);
  checks.fireExcluded = !picked.some((entry) => entry.species === 'fire');
  checks.inputNotMutated = myTeam[0].species === 'fire' && waterFoes.length === 6;

  // 상대가 물/땅/비행이면 풀이 여전히 1순위, 불꽃은 꼴찌
  const mixedFoes = [mon('water', 50), mon('ground', 50), mon('flying', 50), mon('water', 50), mon('ground', 50), mon('flying', 50)];
  const mixed = pickCpuLineup(myTeam, mixedFoes, typesOf);
  result.pickedVsMixed = mixed.map((entry) => entry.species);
  checks.mixedLead = mixed[0]?.species === 'grass';
  checks.mixedFireExcluded = !mixed.some((entry) => entry.species === 'fire');

  // 타입 정보가 없으면 예전처럼 레벨 높은 3마리 (동점 → 레벨)
  const levels = [mon('fire', 10), mon('water', 50), mon('grass', 30), mon('electric', 20)];
  const byLevel = pickCpuLineup(levels, waterFoes, () => []);
  result.byLevel = byLevel.map((entry) => `${entry.species}:${entry.level}`);
  checks.levelFallback = JSON.stringify(byLevel.map((entry) => entry.level)) === JSON.stringify([50, 30, 20]);

  // 챔피언: 브레이브 1위(플레이어) / 트레이너 / 경기 전 null
  const settings = {
    trainers: [
      { id: 'trainer-1', name: '블루', image: 'league/trainers/trainer-1.png', color: '#2f7fd8', startLeague: 'brave', rosters: { junior: [], super: [], hyper: [], master: [], brave: [] } },
      { id: 'trainer-2', name: '그린', image: null, color: '#2e9e4f', startLeague: 'brave', rosters: { junior: [], super: [], hyper: [], master: [], brave: [] } },
    ],
  };
  const career = {
    version: 1,
    saveId: 'probe',
    createdAt: '',
    updatedAt: '',
    player: { name: '나', money: 0, day: 14, season: 2, reputation: 0 },
    owned: [],
    party: [],
    boxes: [],
    league: {
      season: 2,
      week: 7,
      schedule: [],
      standings: {},
      standingsByLeague: {
        brave: {
          player: { played: 7, wins: 7, draws: 0, losses: 0, points: 21 },
          'trainer-1': { played: 7, wins: 6, draws: 0, losses: 1, points: 18 },
        },
      },
    },
    flags: {},
    news: { items: [], lastWeekKey: '', lastSeenKey: '', champion: '레드' },
  };
  checks.championPlayer = championFromBrave(career, settings) === '나';
  const updated = updateChampion(career, settings);
  checks.championStored = updated.news.champion === '나';
  const trainerFirst = {
    ...career,
    league: {
      ...career.league,
      standingsByLeague: {
        brave: {
          player: { played: 7, wins: 5, draws: 0, losses: 2, points: 15 },
          'trainer-1': { played: 7, wins: 6, draws: 1, losses: 0, points: 19 },
        },
      },
    },
  };
  checks.championTrainer = championFromBrave(trainerFirst, settings) === '블루';
  const noGames = {
    ...career,
    league: { ...career.league, standingsByLeague: { brave: { player: { played: 0, wins: 0, draws: 0, losses: 0, points: 0 } } } },
  };
  checks.championNone = championFromBrave(noGames, settings) === null;
  checks.championKeepsRed = updateChampion(noGames, settings).news.champion === '레드';

  return done();
})();
