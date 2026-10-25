// 배틀 사이드바 배치 (2026-10-26 사용자 지시): 교체 링·글자 = 사이드바 맨 위, 항복 = 오른쪽 사이드바 맨 아래.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/battle-sidebar-layout.png 1280 720 검증기록/probe/battle-sidebar-layout.setup.js 3000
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
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const rect = (node) => {
    const r = node?.getBoundingClientRect();
    return r ? { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) } : null;
  };
  const stripL = document.getElementById('team-left');
  const stripR = document.getElementById('team-right');
  const ringL = rect(stripL.querySelector('.strip-cooldown'));
  const ringR = rect(stripR.querySelector('.strip-cooldown'));
  const iconsTopL = rect(stripL.querySelector('.strip-slot'))?.top ?? 0;
  const surrender = document.querySelector('.battle-surrender');
  const s = rect(surrender);
  const side = rect(stripR);
  const slotsL = [...stripL.querySelectorAll('.strip-slot')].map((n) => rect(n).top);
  const slotsR = [...stripR.querySelectorAll('.strip-slot')].map((n) => rect(n).top);
  const checks = {
    ringAtTopLeft: Boolean(ringL) && ringL.top <= 20 && ringL.bottom <= iconsTopL,
    ringAtTopRight: Boolean(ringR) && ringR.top <= 20,
    surrenderVisible: Boolean(surrender) && !surrender.hidden,
    surrenderInRightSidebar: Boolean(s && side) && s.left >= side.left && s.right <= side.right,
    surrenderAtBottom: Boolean(s) && s.bottom >= 680 && s.bottom <= 720,
  };
  return { slotsL, slotsR, checks, ringL, ringR, iconsTopL, surrender: s, side, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k) };
})();
