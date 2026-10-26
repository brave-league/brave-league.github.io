// 기술 설명 툴팁이 게임 화면 밖으로 잘리던 문제 (2026-10-26 보고, 창 1920×1080 에서 오른쪽 기술 툴팁이 잘림)
// 원인: body(1280×720)가 --app-scale 로 확대되는데 창 px 로 위치를 계산했다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/move-tip-edge.png 1920 1080 검증기록/probe/move-tip-edge.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { createStarterOwned } = await import('/src/app/career.ts');
    const { MonInfoPanel } = await import('/src/ui/monInfoPanel.ts');
    const mon = createStarterOwned(byKey.get('0696'));
    mon.moves = ['tackle', 'tailwhip', 'bite', 'dragontail'];
    const panel = new MonInfoPanel(document.body);
    panel.open(byKey.get('0696'), mon);
    await wait(300);
    const body = document.body.getBoundingClientRect();
    info.scale = body.width / 1280;
    const rows = [...document.querySelectorAll('.mi-move')];
    info.rows = rows.length;
    const results = [];
    for (const row of rows) {
      row.dispatchEvent(new MouseEvent('mouseenter'));
      await wait(80);
      const tip = document.querySelector('.move-tip');
      const r = tip.getBoundingClientRect();
      const inside = r.left >= body.left - 0.5 && r.right <= body.right + 0.5 && r.top >= body.top - 0.5 && r.bottom <= body.bottom + 0.5;
      const rowRect = row.getBoundingClientRect();
      // 툴팁이 기술 칸 근처(가로로 겹치거나 맞닿음)에 뜨는지
      const near = r.right >= rowRect.left - 4 && r.left <= rowRect.right + 4;
      results.push({ inside, near, tip: [Math.round(r.left), Math.round(r.right)], body: [Math.round(body.left), Math.round(body.right)] });
      row.dispatchEvent(new MouseEvent('mouseleave'));
    }
    info.results = results;
    checks.allInsideGame = results.length > 0 && results.every((x) => x.inside);
    checks.nearItsRow = results.every((x) => x.near);
    // 사진: 오른쪽 기술 툴팁을 띄운 채
    rows[rows.length - 1]?.dispatchEvent(new MouseEvent('mouseenter'));
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
