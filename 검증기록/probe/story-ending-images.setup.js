// 스토리 생성기 '배경 → assets 그림' 에 엔딩샷 3장 (2026-10-28): 넣어 둔 그림 선택칸 · 그림 파일
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-ending-images.png 1280 720 검증기록/probe/story-ending-images.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const forms = await import('/src/ui/story/storyForms.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const step = { id: 's1', kind: 'scene', scene: 'image', value: '' };
    let rerendered = 0;
    const ctx = { onChange: () => undefined, rerender: () => { rerendered += 1; }, stories: () => [], characters: () => [], byKey, roster: window.__pbl.roster, maps: () => [] };
    const form = forms.stepForm(step, ctx);
    const select = [...form.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'ui/ending/aurora.webp'));
    info.options = select ? [...select.options].map((o) => o.textContent) : null;
    checks.presetSelect = JSON.stringify(info.options) === JSON.stringify(['(직접 입력)', '엔딩샷 · 오로라', '엔딩샷 · 유리', '엔딩샷 · 카일']);
    select.value = 'ui/ending/kyle.webp';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    select.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(50);
    checks.pickSetsPath = step.value === 'ui/ending/kyle.webp';
    const loads = await Promise.all(['aurora', 'yuri', 'kyle'].map((n) => new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img.naturalWidth > 0); img.onerror = () => resolve(false); img.src = `/assets/ui/ending/${n}.webp`; })));
    checks.imagesLoad = loads.every(Boolean);
    // 화면 확인용
    const img = document.createElement('img');
    img.src = '/assets/ui/ending/kyle.webp';
    img.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:99999';
    document.body.append(img);
    await wait(500);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
