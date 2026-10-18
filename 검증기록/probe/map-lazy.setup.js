// 맵 그림 지연 로딩 확인: 부팅 때 지금 맵 하나만 받고, 배틀장 고르기 창을 열 때 나머지를 받는지.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/map-lazy.png 1280 760 검증기록/probe/map-lazy.setup.js 300
(async () => {
  const pbl = window.__pbl;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const mapRequests = () => [
    ...new Set(
      performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((name) => /\/assets\/map\/[^/]+\.png(?:\?|$)/.test(name))
        .map((name) => decodeURIComponent(name.split('/assets/map/')[1].split('?')[0])),
    ),
  ];

  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };

  const before = mapRequests();
  const currentFile = `${pbl.map.key}.png`;
  record('initial.only-current-map', before.length === 1 && before[0] === currentFile, {
    before,
    currentFile,
  });
  record('initial.current-image', Boolean(pbl.map.image), {
    image: Boolean(pbl.map.image),
  });
  const resourceCount = performance.getEntriesByType('resource').length;
  // 앞선 자원 기록이 버퍼를 채웠으면 뒤의 이미지 요청이 기록되지 않는다. 넉넉히 늘리고 새로 센다.
  performance.setResourceTimingBufferSize(10000);
  performance.clearResourceTimings();

  pbl.select.openMapModal();
  await sleep(1500);
  const opened = mapRequests();
  pbl.select.closeMapModal();
  record('modal.loads-more', opened.length > before.length, {
    before: before.length,
    opened: opened.length,
  });

  const other = pbl.maps.find((map) => map.key !== pbl.map.key);
  pbl.chooseMap(other);
  await sleep(1500);
  const chosen = mapRequests();
  record('choose.loads-image', Boolean(other.image), {
    key: other.key,
    image: Boolean(other.image),
  });
  record('choose.adds-request', chosen.includes(`${other.key}.png`), {
    chosen,
  });

  return JSON.stringify(
    { checks, before, opened, chosen, current: pbl.map.key, resourceCount },
    null,
    2,
  );
})();
