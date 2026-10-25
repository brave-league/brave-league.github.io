// 사파리 초상화 대체 원인 확인 (2026-10-25): 치코리타·지그제구리 스프라이트 로드.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  for (let i = 0; i < 300 && !window.__pbl; i++) await wait(50);
  const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
  const results = [];
  for (const key of ['0152', '0263']) {
    const entry = window.__pbl.roster.find((row) => row.key === key);
    const row = { key, ko: entry?.ko ?? null, female: entry?.female ?? null, available: entry?.available ?? null };
    if (!entry) {
      results.push({ ...row, ok: false, error: 'no roster entry' });
      continue;
    }
    for (const female of [false, true]) {
      try {
        const set = await loadSpriteSet(entry, false, female);
        results.push({ ...row, female, ok: true, dir: set.key, anims: Object.keys(set.anims) });
      } catch (error) {
        results.push({ ...row, female, ok: false, error: String(error) });
      }
    }
  }
  return {
    results,
    failed: results.filter((row) => !row.ok).map((row) => `${row.key}:${row.female}`),
  };
})();
