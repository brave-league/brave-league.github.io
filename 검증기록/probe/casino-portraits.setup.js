// 카지노 투기장 무작위 포켓몬의 초상화·타입 아이콘이 모두 받아지는지 (2026-10-26)
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 400 && !window.__pbl; i++) await wait(50);
  const C = await import('/src/app/casino.ts');
  const { portraitUrl, ASSET_BASE } = await import('/src/assets/roster.ts');
  const roster = window.__pbl.roster;
  const urls = new Set();
  for (let i = 0; i < 1500; i++) {
    for (const m of C.rollArenaPair(roster)) {
      urls.add(portraitUrl(m.entry, m.owned.shiny, m.owned.gender === 'female'));
      for (const t of m.entry.types) urls.add(`${ASSET_BASE}ui/brave/types/${t.toLowerCase()}.png`);
    }
  }
  const bad = [];
  const list = [...urls];
  for (let i = 0; i < list.length; i += 40) {
    await Promise.all(list.slice(i, i + 40).map((url) => new Promise((res) => { const im = new Image(); im.onload = () => res(); im.onerror = () => { bad.push(url); res(); }; im.src = url; })));
  }
  return { total: list.length, bad, failed: bad.length ? ['bad'] : [] };
})();
