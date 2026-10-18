// 배틀 화면 캡처용 설정: 양쪽에 팀을 만들어 배틀을 시작한다.
(async () => {
  const pbl = window.__pbl;
  const roster = pbl.roster;
  // 성비(-1 = 무성, 0 = 수컷만, 8 = 암컷만)로 성별을 정한다 (그림·기호 확인용).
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
  // 캡처 전에 화면에 반영된 값(임시 진단)을 돌려준다.
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const panel = document.querySelector('.move-panel--left');
  const box = panel?.querySelector('.move-box');
  const boxName = panel?.querySelector('.move-box-name');
  const boxPp = panel?.querySelector('.move-box-pp');
  const rectOf = (node) => {
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return [Math.round(rect.x), Math.round(rect.y), Math.round(rect.width), Math.round(rect.height)];
  };
  const fontOf = (node) => (node ? `${getComputedStyle(node).fontFamily} ${getComputedStyle(node).fontSize}` : null);
  const root = getComputedStyle(document.documentElement);
  const names = [...(panel?.querySelectorAll('.move-box-name') ?? [])];
  // 옆 팀 줄: 킷 자산(얼굴 판 9-slice · HP 타일)이 제 눈금에 물렸는지 확인할 값들.
  const stage = document.querySelector('#stage');
  const strip = document.querySelector('.team-strip-left');
  const slots = [...(strip?.querySelectorAll('.strip-slot') ?? [])];
  const first = slots[0] ?? null;
  const face = first?.querySelector('.strip-face') ?? null;
  const hp = first?.querySelector('.strip-hp') ?? null;
  const cdBar = strip?.querySelector('.strip-cd-bar') ?? null;
  const bgOf = (node) => {
    if (!node) return null;
    const style = getComputedStyle(node);
    return `${style.backgroundImage.slice(-40)} ${style.backgroundSize}`;
  };
  return JSON.stringify({
    view: [window.innerWidth, window.innerHeight],
    u: stage ? getComputedStyle(stage).getPropertyValue('--u').trim() : root.getPropertyValue('--u').trim(),
    field: rectOf(document.querySelector('#field')),
    canvas: rectOf(document.querySelector('#field canvas')),
    panels: document.querySelectorAll('.move-panel').length,
    boxes: panel?.querySelectorAll('.move-box').length ?? 0,
    panelRect: rectOf(panel),
    boxRect: rectOf(box),
    nameRect: rectOf(boxName),
    ppRect: rectOf(boxPp),
    nameFont: fontOf(boxName),
    ppFont: fontOf(boxPp),
    headFont: panel ? fontOf(panel.querySelector('.move-head')) : null,
    // 기술 이름이 칸 안에 다 들어가는지 (넘치면 … 로 잘린다)
    nameFit: names.map((node) => [node.textContent, node.clientWidth, node.scrollWidth]),
    galmuri11: document.fonts.check('12px Galmuri11B'),
    galmuriMono: document.fonts.check('12px GalmuriMono9'),
    loaded: [...document.fonts].map((face) => `${face.family}:${face.status}`),
    boxBorder: box ? `${getComputedStyle(box).borderImageSource.slice(-30)} / ${getComputedStyle(box).borderWidth}` : null,
    head: panel ? panel.querySelector('.move-head')?.textContent : null,
    slot0: box ? box.textContent : null,
    stripRect: rectOf(strip),
    slotRects: slots.map(rectOf),
    faceRect: rectOf(face),
    faceBorder: face ? `${getComputedStyle(face).borderImageSource.slice(-34)} / ${getComputedStyle(face).borderWidth}` : null,
    numRect: rectOf(first?.querySelector('.strip-num') ?? null),
    numFont: first?.querySelector('.strip-num') ? fontOf(first.querySelector('.strip-num')) : null,
    genderRect: rectOf(first?.querySelector('.strip-gender') ?? null),
    hpRect: rectOf(hp),
    hpBg: bgOf(hp),
    hpFill: hp ? `${hp.querySelector('.strip-hp-fill')?.style.width} ${bgOf(hp.querySelector('.strip-hp-fill'))}` : null,
    hazards: [...(strip?.querySelectorAll('.strip-hazard') ?? [])].map((node) => [node.textContent, rectOf(node)]),
    cdRect: rectOf(strip?.querySelector('.strip-cooldown') ?? null),
    cdText: strip?.querySelector('.strip-cd-text')?.textContent ?? null,
    cdbRect: rectOf(cdBar),
    cdFill: cdBar ? `${cdBar.querySelector('.strip-cd-fill')?.style.width} ${bgOf(cdBar.querySelector('.strip-cd-fill'))}` : null,
  });
})();
