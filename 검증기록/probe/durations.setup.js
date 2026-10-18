// 개발자 모드 '지속시간' 탭 검증.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/durations.png 1400 900 검증기록/probe/durations.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  const rowOf = (label) =>
    [...document.querySelectorAll('.dev-duration-row')].find(
      (row) => row.querySelector('.dev-duration-label')?.textContent === label,
    );
  const setInput = (row, index, value) => {
    const input = row.querySelectorAll('input.num')[index];
    input.value = String(value);
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  // 선택 화면의 '개발자 모드' 버튼을 연다 (F2 와 같은 길).
  const open = document.querySelector('.btn-dev');
  record('dev.button', Boolean(open), open?.textContent ?? null);
  open?.click();
  for (let tries = 0; tries < 40 && !document.querySelector('.dev-tabs'); tries++) await wait(100);

  const tabs = [...document.querySelectorAll('.dev-tabs button')].map((button) => button.textContent);
  record('dev.tabs', tabs.includes('지속시간'), tabs);
  const durationTab = [...document.querySelectorAll('.dev-tabs button')].find(
    (button) => button.textContent === '지속시간',
  );
  durationTab?.click();
  await wait(100);

  const rows = [...document.querySelectorAll('.dev-duration-row')];
  const weather = rowOf('날씨');
  const sleep = rowOf('잠듦');
  record('panel.rows', rows.length >= 20 && Boolean(weather) && Boolean(sleep), {
    rows: rows.length,
    panelVisible: !document.querySelector('.dev-durations')?.hidden,
  });

  const stats = window.__pbl.stats;
  const defaultWeather = stats.weatherTicks;
  record('default.weather', defaultWeather === 900, defaultWeather);
  record('input.weather', weather?.querySelectorAll('input.num').length === 1, weather?.innerText);

  // 단일 값: 날씨 15초 -> 3초
  setInput(weather, 0, 3);
  await wait(700);
  record('apply.weather', stats.weatherTicks === 180, stats.weatherTicks);

  // 범위 값: 잠듦 2초~4초
  setInput(sleep, 0, 2);
  setInput(sleep, 1, 4);
  await wait(700);
  record(
    'apply.sleep',
    Array.isArray(stats.sleepTicks) && stats.sleepTicks[0] === 120 && stats.sleepTicks[1] === 240,
    stats.sleepTicks,
  );

  // 게임이 읽는 파일과 저장 파일에 같이 적혔는지 (서버가 쓴 public/assets/data/durations.json)
  const saved = await (await fetch(`assets/data/durations.json?t=${Date.now()}`)).json();
  record(
    'save.file',
    saved.durations?.weatherTicks === 180 && saved.durations?.sleepTicks?.[1] === 240,
    saved,
  );
  const status = document.querySelector('.dev-duration-status')?.textContent ?? '';
  record('save.status', status.includes('저장됨'), status);

  // 전부 기본값으로 되돌려 검증이 남긴 설정이 없게 한다.
  const resetAll = [...document.querySelectorAll('.dev-duration-actions button')].find(
    (button) => button.textContent === '전부 기본값으로',
  );
  resetAll?.click();
  await wait(700);
  record(
    'reset.values',
    stats.weatherTicks === 900 && stats.sleepTicks[0] === 120 && stats.sleepTicks[1] === 260,
    { weather: stats.weatherTicks, sleep: stats.sleepTicks },
  );
  const cleared = await (await fetch(`assets/data/durations.json?t=${Date.now()}`)).json();
  record('reset.file', Object.keys(cleared.durations ?? {}).length === 0, cleared);
  record(
    'reset.summary',
    document.querySelector('.dev-duration-summary')?.textContent === '바뀐 항목 없음',
    document.querySelector('.dev-duration-summary')?.textContent,
  );

  return checks;
})();
