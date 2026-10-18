// 팀 줄 확인용 캡처 설정: 배틀을 시작한 뒤 설치물 칩과 끌기 유령까지 한 화면에 올린다.
(async () => {
  const pbl = window.__pbl;
  const roster = pbl.roster;
  const genderOf = (entry, wantFemale) => {
    const rate = entry.genderRate;
    if (rate === -1 || rate === null) return 'none';
    if (rate === 0) return 'male';
    if (rate === 8) return 'female';
    return wantFemale ? 'female' : 'male';
  };
  const mk = (entry, wantFemale) => ({
    entry,
    build: pbl.defaultBuild(entry),
    shiny: false,
    gender: genderOf(entry, wantFemale),
  });
  const left = {
    members: [mk(roster[0], true), mk(roster[1], false), mk(roster[2], true)],
    control: 'manual',
    autoSend: false,
    mega: 'auto',
  };
  const right = {
    members: [mk(roster[3], false), mk(roster[4], true)],
    control: 'ai',
    autoSend: true,
    mega: 'auto',
  };
  await pbl.startBattle(left, right);
  await new Promise((resolve) => setTimeout(resolve, 900));

  // 설치물 칩이 어떻게 그려지는지 보려고 게임 쪽에 설치기를 직접 깔아 둔다.
  const game = pbl.game;
  if (game) {
    Object.assign(game.hazards[0], {
      spikes: 3,
      toxicspikes: 2,
      stealthrock: true,
      ticks: { spikes: 600, toxicspikes: 480, stealthrock: 720, stickyweb: 0 },
    });
  }
  await new Promise((resolve) => setTimeout(resolve, 250));

  // 벤치 아이콘을 끌기 시작해 유령(ghost)을 띄운다 (필드 밖으로 움직여 drop 표시는 켜지 않는다).
  const slot = document.querySelector('.team-strip-left .strip-slot.draggable');
  const rect = slot.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  slot.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 7, clientX: x, clientY: y, bubbles: true }));
  window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 7, clientX: x, clientY: y - 120, bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 150));

  const box = (node) => {
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  };
  const ghost = document.querySelector('.strip-ghost');
  return JSON.stringify({
    ghostRect: box(ghost),
    ghostBorder: ghost
      ? `${getComputedStyle(ghost).borderWidth} / ${getComputedStyle(ghost).borderImageSource.slice(-30)}`
      : null,
    chips: [...document.querySelectorAll('.team-strip-left .strip-hazard')].map((node) => [node.textContent, box(node)]),
    iconsRect: box(document.querySelector('.team-strip-left .strip-icons')),
    dragSlot: box(slot),
  });
})();
