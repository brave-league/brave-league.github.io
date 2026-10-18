// 개발자 모드 '상태연출' 탭 검증.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/ailment-fx.png 1400 900 검증기록/probe/ailment-fx.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  const readGameFile = async () =>
    (await fetch(`assets/data/durations.json?t=${Date.now()}`)).json();

  // 선택 화면의 '개발자 모드' 버튼을 연다 (F2 와 같은 길).
  const open = document.querySelector('.btn-dev');
  record('dev.button', Boolean(open), open?.textContent ?? null);
  open?.click();
  for (let tries = 0; tries < 40 && !document.querySelector('.dev-tabs'); tries++) await wait(100);

  const tabs = [...document.querySelectorAll('.dev-tabs button')].map((button) => button.textContent);
  record('dev.tabs', tabs.includes('상태연출'), tabs);
  const tab = [...document.querySelectorAll('.dev-tabs button')].find(
    (button) => button.textContent === '상태연출',
  );
  tab?.click();
  await wait(100);

  const panel = document.querySelector('.dev-ailments');
  const rows = [...(panel?.querySelectorAll('.dev-duration-row') ?? [])];
  const rowOf = (label) =>
    rows.find((row) => row.querySelector('.dev-duration-label')?.textContent === label);
  const burn = rowOf('화상');
  record('panel.rows', rows.length === 7 && Boolean(burn), {
    rows: rows.length,
    labels: rows.map((row) => row.querySelector('.dev-duration-label')?.textContent),
    visible: panel ? !panel.hidden : false,
    durationHidden: document.querySelector('.dev-durations')?.hidden,
  });

  const { setting } = window.__pbl.ailmentFx;
  const before = await readGameFile();
  record('default.off', setting('brn').enabled === false, setting('brn'));

  const toggle = burn?.querySelector('input[type=checkbox]');
  const mode = burn?.querySelector('select');
  const seconds = burn?.querySelector('input.num');
  const change = (element, value) => {
    if (value !== undefined) element.value = value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  };

  // 켜기 -> 지금 방식(영구 반복)으로 적용되고 초 입력은 잠긴다.
  toggle.checked = true;
  change(toggle);
  await wait(100);
  record('enable.brn', setting('brn').enabled === true, setting('brn'));
  record('enable.permanent-locks-seconds', seconds.disabled === true, {
    disabled: seconds.disabled,
    mode: mode.value,
  });

  // '초 동안' + 1.5초 -> 90틱
  change(mode, 'timed');
  await wait(100);
  change(seconds, 1.5);
  await wait(700);
  record(
    'timed.seconds',
    setting('brn').mode === 'timed' && setting('brn').ticks === 90,
    setting('brn'),
  );
  record('timed.seconds-enabled', seconds.disabled === false, seconds.disabled);

  const saved = await readGameFile();
  record('save.file', saved.ailmentFx?.brn?.ticks === 90, saved.ailmentFx);
  record(
    'save.other-sections',
    JSON.stringify(saved.durations) === JSON.stringify(before.durations) &&
      JSON.stringify(saved.damage) === JSON.stringify(before.damage),
    { durations: saved.durations, damage: saved.damage },
  );
  const status = panel?.querySelector('.dev-duration-status')?.textContent ?? '';
  record('save.status', status.includes('저장됨'), status);

  // 하한보다 작은 초는 3틱(0.05초)으로 자른다.
  change(seconds, 0.01);
  await wait(100);
  record('clamp.min', setting('brn').ticks === 3, setting('brn'));

  // 영구 반복은 시간과 상관없이 계속 돈다.
  change(mode, 'permanent');
  await wait(100);
  const { ailmentFxActive } = await import('/src/game/ailmentFx.ts');
  record('active.timed', ailmentFxActive({ enabled: true, mode: 'timed', ticks: 90 }, 89) === true);
  record('active.timed-end', ailmentFxActive({ enabled: true, mode: 'timed', ticks: 90 }, 90) === false);
  record('active.permanent', ailmentFxActive({ enabled: true, mode: 'permanent', ticks: 90 }, 99999) === true);
  record('active.off', ailmentFxActive({ enabled: false, mode: 'permanent', ticks: 90 }, 0) === false);

  // '전부 끄기' -> 기본값(꺼짐)으로 돌아가고 파일에서도 비운다.
  const resetAll = [...document.querySelectorAll('.dev-duration-actions button')].find(
    (button) => button.textContent === '전부 끄기',
  );
  resetAll?.click();
  await wait(700);
  record('reset.values', setting('brn').enabled === false, setting('brn'));
  const cleared = await readGameFile();
  record('reset.file', Object.keys(cleared.ailmentFx ?? {}).length === 0, cleared.ailmentFx);
  record(
    'reset.summary',
    panel?.querySelector('.dev-duration-summary')?.textContent === '바뀐 항목 없음',
    panel?.querySelector('.dev-duration-summary')?.textContent,
  );

  return checks;
})();
