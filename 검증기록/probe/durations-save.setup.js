// 지속시간 저장 경로 검증 1단계: 날씨를 3초(180틱)로 저장한다.
(async () => {
  const response = await fetch('/__dev/duration-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ durations: { weatherTicks: 180 } }),
  });
  const result = await response.json();
  const saved = await (await fetch(`assets/data/durations.json?t=${Date.now()}`)).json();
  return {
    'save.status': { pass: response.ok && result.ok === true, detail: { status: response.status, result } },
    'save.file': { pass: saved.durations?.weatherTicks === 180, detail: saved },
  };
})();
