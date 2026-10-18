// 지속시간 저장 경로 검증 2단계: 새로 연 게임이 저장된 값을 읽어 STATS 에 적용했는지 보고, 초기화한다.
(async () => {
  const pbl = window.__pbl;
  const checks = {};
  checks['load.weather'] = {
    pass: pbl.stats.weatherTicks === 180,
    detail: pbl.stats.weatherTicks,
  };
  const reset = await fetch('/__dev/duration-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ durations: {} }),
  });
  const result = await reset.json();
  const cleared = await (await fetch(`assets/data/durations.json?t=${Date.now()}`)).json();
  checks['reset.status'] = { pass: reset.ok && result.ok === true, detail: result };
  checks['reset.file'] = { pass: Object.keys(cleared.durations ?? {}).length === 0, detail: cleared };
  return checks;
})();
