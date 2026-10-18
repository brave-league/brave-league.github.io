// 일격기 · 록온 구현 검증.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/ohko-lockon.png 1400 900 검증기록/probe/ohko-lockon.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };

  for (let tries = 0; tries < 40 && !window.__pbl; tries++) await wait(100);
  const data = window.__pbl.data;
  const stats = window.__pbl.stats;
  const guillotine = data.moves.guillotine;
  const sheercold = data.moves.sheercold;
  const lockon = data.moves.lockon;
  const mindreader = data.moves.mindreader;

  record(
    'parse.ohko',
    guillotine?.usable && guillotine.ohko && guillotine.ohkoImmuneType === null,
    guillotine && {
      usable: guillotine.usable,
      ohko: guillotine.ohko,
      immuneType: guillotine.ohkoImmuneType,
      partial: guillotine.partial,
      unparsed: guillotine.unparsed,
    },
  );
  record(
    'parse.sheercold',
    sheercold?.usable && sheercold.ohko && sheercold.ohkoImmuneType === 'Ice',
    sheercold && {
      usable: sheercold.usable,
      ohko: sheercold.ohko,
      immuneType: sheercold.ohkoImmuneType,
      partial: sheercold.partial,
      unparsed: sheercold.unparsed,
    },
  );
  record(
    'parse.lockon',
    lockon?.usable && lockon.lockOn && !lockon.selfTarget && !lockon.partial,
    lockon && {
      usable: lockon.usable,
      lockOn: lockon.lockOn,
      selfTarget: lockon.selfTarget,
      partial: lockon.partial,
      unparsed: lockon.unparsed,
    },
  );
  record(
    'parse.mindreader',
    mindreader?.usable && mindreader.lockOn && !mindreader.selfTarget,
    mindreader && {
      usable: mindreader.usable,
      lockOn: mindreader.lockOn,
      selfTarget: mindreader.selfTarget,
    },
  );
  record('stats.ohko', stats.ohkoAccuracy === 30 && stats.ohkoAccuracyNonIce === 20, {
    base: stats.ohkoAccuracy,
    nonIce: stats.ohkoAccuracyNonIce,
  });
  record('stats.lockon', stats.lockOnTicks === 600, stats.lockOnTicks);

  // 선택 화면 설명이 원작 설명 대신 이 게임의 판정으로 바뀌었는지
  const { moveDescription } = await import('/src/game/moveText.ts');
  const guillotineText = moveDescription(guillotine);
  const sheercoldText = moveDescription(sheercold);
  const lockonText = moveDescription(lockon);
  record(
    'text.ohko',
    guillotineText.includes('바로 기절') && guillotineText.includes('30%') &&
      sheercoldText.includes('얼음타입에게는 통하지 않는다'),
    { guillotine: guillotineText, sheercold: sheercoldText },
  );
  record(
    'text.lockon',
    lockonText.includes('다음 기술이 반드시 맞게') && lockonText.includes('10초'),
    lockonText,
  );

  // 실제 판정 함수: 레벨 제한·얼음 면역·비얼음 절대영도 확률
  const { ohkoAccuracy } = await import('/src/game/hit.ts');
  const ice = { level: 50, types: ['Ice'] };
  const water = { level: 50, types: ['Water'] };
  const higher = { level: 51, types: ['Water'] };
  record(
    'accuracy.equal',
    ohkoAccuracy(water, water, guillotine) === 30 &&
      ohkoAccuracy(ice, water, sheercold) === 30,
    {
      guillotine: ohkoAccuracy(water, water, guillotine),
      sheercoldIceUser: ohkoAccuracy(ice, water, sheercold),
    },
  );
  record(
    'accuracy.ice-immune',
    ohkoAccuracy(ice, ice, sheercold) === 0,
    ohkoAccuracy(ice, ice, sheercold),
  );
  record(
    'accuracy.non-ice',
    ohkoAccuracy(water, water, sheercold) === 20,
    ohkoAccuracy(water, water, sheercold),
  );
  record(
    'accuracy.level',
    ohkoAccuracy(water, higher, guillotine) === 0 &&
      ohkoAccuracy(higher, water, guillotine) === 30,
    {
      lowerUser: ohkoAccuracy(water, higher, guillotine),
      higherUser: ohkoAccuracy(higher, water, guillotine),
    },
  );

  // 개발자 모드 지속시간 탭에 록온 줄이 있는지
  const open = document.querySelector('.btn-dev');
  open?.click();
  for (let tries = 0; tries < 40 && !document.querySelector('.dev-tabs'); tries++) await wait(100);
  [...document.querySelectorAll('.dev-tabs button')]
    .find((button) => button.textContent === '지속시간')
    ?.click();
  await wait(100);
  const row = [...document.querySelectorAll('.dev-duration-row')].find(
    (item) => item.querySelector('.dev-duration-label')?.textContent === '록온 · 마음의눈',
  );
  record('panel.lockon-row', Boolean(row) && row.querySelectorAll('input.num').length === 1, {
    rows: document.querySelectorAll('.dev-duration-row').length,
    value: row?.querySelector('input.num')?.value ?? null,
  });

  // 검증 중에 값을 바꾸지 않는다 (지속시간 설정은 사용자가 바꾼 값을 그대로 둔다).
  return checks;
})();
