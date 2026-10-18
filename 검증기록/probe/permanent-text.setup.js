// 지속시간을 '영구'로 두었을 때 기술·특성·도구 설명 문구가 숫자 대신 말로 적히는지 검증.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/permanent-text.png 1400 900 검증기록/probe/permanent-text.setup.js 800
// 지속시간 파일은 건드리지 않는다 (STATS 값을 직접 바꿨다가 원래 값으로 되돌린다).
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  for (let tries = 0; tries < 60 && !window.__pbl; tries++) await wait(100);

  const durations = await import('/src/game/durations.ts');
  const text = await import('/src/game/durationText.ts');
  const { DATA } = await import('/src/game/data.ts');
  const { moveDescription } = await import('/src/game/moveText.ts');
  const { abilityDescription, ABILITY_TEXT } = await import('/src/game/abilityText.ts');
  const { itemDescription, ITEMS } = await import('/src/game/items.ts');
  const P = durations.PERMANENT_TICKS;

  // 1) 문구 함수 자체 (초·범위·영구)
  record(
    'text.plain',
    text.spanText(150) === '2.5초' &&
      text.duringText(150) === '2.5초 동안' &&
      text.spanText([120, 260]) === '2초~4.3초' &&
      text.duringText([120, 260]) === '2초~4.3초 동안',
    { span: text.spanText(150), during: text.duringText([120, 260]) },
  );
  record(
    'text.permanent',
    text.spanText(P) === '배틀이 끝날 때까지' &&
      text.duringText(P) === '배틀이 끝날 때까지' &&
      text.intervalText(P) === '1년',
    { span: text.spanText(P), during: text.duringText(P), interval: text.intervalText(P) },
  );
  record(
    'text.permanent-range',
    text.isPermanentSpan([P, P]) && !text.isPermanentSpan([P, 300]) && text.duringText([P, P]) === '배틀이 끝날 때까지',
    { all: text.isPermanentSpan([P, P]), half: text.isPermanentSpan([P, 300]) },
  );

  // 2) 영구로 바꾸기 전/후의 설명을 전부 모은다
  const moves = Object.values(DATA.moves).filter((move) => move.usable);
  const abilityIds = Object.keys(ABILITY_TEXT);
  const itemIds = Object.keys(ITEMS).filter((id) => itemDescription(id) !== null);
  const collect = () => {
    const out = { moves: {}, abilities: {}, items: {} };
    for (const move of moves) out.moves[move.id] = moveDescription(move);
    for (const id of abilityIds) out.abilities[id] = abilityDescription(id);
    for (const id of itemIds) out.items[id] = itemDescription(id);
    return out;
  };
  const before = {};
  for (const def of durations.DURATION_DEFS) before[def.key] = durations.durationValue(def.key);
  const weatherBefore = text.duringText(durations.durationValue('weatherTicks'));
  const normal = collect();
  record(
    'normal.seconds',
    normal.moves.sunnyday.includes(`${weatherBefore} 날씨를`) && !normal.moves.sunnyday.includes('배틀이 끝날 때까지'),
    normal.moves.sunnyday,
  );

  // 범위형(잠듦·얼음·혼란)은 숫자 하나를 받지 않으므로 양 끝을 모두 영구로 넣는다.
  for (const def of durations.DURATION_DEFS) durations.setDuration(def.key, def.range ? [P, P] : P);
  const permanent = collect();
  const counts = {
    moves: Object.keys(permanent.moves).length,
    abilities: Object.keys(permanent.abilities).length,
    items: Object.keys(permanent.items).length,
  };
  record('scan.covered', counts.moves > 300 && counts.abilities > 50 && counts.items > 50, counts);

  // 3) 영구일 때 큰 초 숫자나 어색한 말이 남아 있지 않은지
  const leaked = [];
  const awkward = [];
  for (const group of ['moves', 'abilities', 'items']) {
    for (const [id, desc] of Object.entries(permanent[group])) {
      if (/[0-9]{5,}초/.test(desc)) leaked.push(`${group}:${id}`);
      for (const bad of ['배틀이 끝날 때까지 동안', '배틀이 끝날 때까지마다', '배틀이 끝날 때까지 뒤']) {
        if (desc.includes(bad)) awkward.push(`${group}:${id} (${bad})`);
      }
    }
  }
  record('permanent.no-huge-seconds', leaked.length === 0, leaked.slice(0, 10));
  record('permanent.no-awkward', awkward.length === 0, awkward.slice(0, 10));

  // 4) 자리마다 고른 말이 실제로 들어갔는지
  const expect = [
    ['move:sunnyday', permanent.moves.sunnyday, '배틀이 끝날 때까지 날씨를 쾌청으로 바꾼다'],
    ['move:sandstorm', permanent.moves.sandstorm, '배틀이 끝날 때까지 날씨를 모래바람으로 바꾼다'],
    ['move:spikes', permanent.moves.spikes, '깔린 뒤 배틀이 끝날 때까지 사라지지 않고'],
    ['move:stealthrock', permanent.moves.stealthrock, '깔린 뒤 배틀이 끝날 때까지 사라지지 않고'],
    ['move:swordsdance', permanent.moves.swordsdance, '랭크 변화는 배틀이 끝날 때까지 풀리지 않는다'],
    ['move:hypnosis', permanent.moves.hypnosis, '배틀이 끝날 때까지 아무것도 못 함'],
    ['move:confuseray', permanent.moves.confuseray, '배틀이 끝날 때까지, 기술을 쓸 때'],
    ['move:willowisp', permanent.moves.willowisp, '화상 (1년마다'],
    ['move:toxic', permanent.moves.toxic, '맹독 (1년마다'],
    ['move:perishsong', permanent.moves.perishsong, '배틀이 끝날 때까지는 쓰러지지 않는다'],
    ['move:yawn', permanent.moves.yawn, '배틀이 끝날 때까지는 잠들지 않는다'],
    ['move:lockon', permanent.moves.lockon, '조준은 시간이 지나도 풀리지 않는다'],
    ['move:magicroom', permanent.moves.magicroom, '배틀이 끝날 때까지 모든 도구의 효과가 사라진다'],
    ['move:fairylock', permanent.moves.fairylock, '배틀이 끝날 때까지 아무도 스스로 교체하지 못한다'],
    ['move:focusenergy', permanent.moves.focusenergy, '배틀이 끝날 때까지 자신의 급소율이 2단계'],
    ['ability:drizzle', permanent.abilities.drizzle, '배틀이 끝날 때까지 이어진다'],
    ['ability:speedboost', permanent.abilities.speedboost, '배틀이 끝날 때까지 풀리지 않는다'],
    ['ability:intimidate', permanent.abilities.intimidate, '배틀이 끝날 때까지 풀리지 않는다'],
    ['ability:slowstart', permanent.abilities.slowstart, '배틀이 끝날 때까지 공격과 스피드가 절반'],
    ['ability:cursedbody', permanent.abilities.cursedbody, '쿨타임을 배틀이 끝날 때까지 늘린다'],
    ['ability:sandspit', permanent.abilities.sandspit, '배틀이 끝날 때까지 이어진다'],
    ['ability:seedsower', permanent.abilities.seedsower, '배틀이 끝날 때까지 이어진다'],
    ['item:heatrock', permanent.items.heatrock, '배틀이 끝날 때까지 이어진다'],
    ['item:terrainextender', permanent.items.terrainextender, '배틀이 끝날 때까지 이어진다'],
    ['item:gripclaw', permanent.items.gripclaw, '배틀이 끝날 때까지 묶는다'],
    ['item:leftovers', permanent.items.leftovers, '1년마다'],
    ['item:stickybarb', permanent.items.stickybarb, '1년마다'],
    ['item:flameorb', permanent.items.flameorb, '배틀이 시작되고 1년 뒤에 화상을 입는다'],
    ['item:weaknesspolicy', permanent.items.weaknesspolicy, '배틀이 끝날 때까지 유지'],
    ['item:lansatberry', permanent.items.lansatberry, '배틀이 끝날 때까지 급소율이 2단계'],
    ['item:electricseed', permanent.items.electricseed, '배틀이 끝날 때까지 유지'],
  ];
  const missing = [];
  for (const [name, desc, needle] of expect) {
    if (!desc || !desc.includes(needle)) missing.push({ name, needle, desc: desc ?? null });
  }
  record('permanent.places', missing.length === 0, missing);

  // 5) 되돌리면 설명이 처음과 똑같아야 한다 (파일·STATS 를 남기지 않는다)
  for (const def of durations.DURATION_DEFS) durations.setDuration(def.key, before[def.key]);
  const after = collect();
  const diff = [];
  for (const group of ['moves', 'abilities', 'items']) {
    for (const [id, desc] of Object.entries(normal[group])) {
      if (after[group][id] !== desc) diff.push(`${group}:${id}`);
    }
  }
  record('restore.identical', diff.length === 0, { diff: diff.slice(0, 10), savedWeather: before.weatherTicks });

  // 6) 화면으로도 남긴다: 영구일 때 만들어진 문구를 그대로 띄운다 (지속시간은 이미 되돌린 뒤)
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;inset:0;z-index:99999;background:#11161c;color:#e6edf3;font:14px/1.65 "Malgun Gothic",sans-serif;padding:20px 24px;white-space:pre-wrap;overflow:hidden';
  box.textContent = [
    '[지속시간을 모두 영구로 두었을 때 선택 화면에 나오는 문구]',
    '',
    `기술 · 쾌청      : ${permanent.moves.sunnyday}`,
    `기술 · 압정      : ${permanent.moves.spikes}`,
    `기술 · 최면술    : ${permanent.moves.hypnosis}`,
    `기술 · 이상한빛  : ${permanent.moves.confuseray}`,
    `기술 · 멸망의노래: ${permanent.moves.perishsong}`,
    '',
    `특성 · 잔비      : ${permanent.abilities.drizzle}`,
    `특성 · 저주받은몸: ${permanent.abilities.cursedbody}`,
    `특성 · 느림보    : ${permanent.abilities.slowstart}`,
    '',
    `도구 · 먹다남은음식: ${permanent.items.leftovers}`,
    `도구 · 뜨거운바위  : ${permanent.items.heatrock}`,
    `도구 · 화염구슬    : ${permanent.items.flameorb}`,
    '',
    `(걸린 그대로: 날씨 ${permanent.moves.sandstorm.includes('배틀이 끝날 때까지') ? '영구' : '초'}, ` +
      `랭크 ${permanent.moves.swordsdance.includes('배틀이 끝날 때까지') ? '영구' : '초'})`,
  ].join('\n');
  document.body.append(box);

  return checks;
})();
