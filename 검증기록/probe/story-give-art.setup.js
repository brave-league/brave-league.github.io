// 스토리 보상 팝업 그림: 가구·바닥 타일·포켓몬·시설(울타리) (2026-10-27)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-give-art.png 1280 720 검증기록/probe/story-give-art.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { StoryStage } = await import('/src/ui/story/storyStage.ts');
    const { floorTilesUrl, furnitureUrl } = await import('/src/ui/homeDecor.ts');
    const { furnitureDef } = await import('/src/app/furnitureCatalog.ts');
    const { frontSpriteEl } = await import('/src/ui/story/frontSprite.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const stage = new StoryStage();
    const loaded = async (img) => { await until(() => img.complete, 5000); return img.naturalWidth > 0; };
    const okClick = () => document.querySelector('.story-item-ok')?.click();
    // 가구
    const fimg = document.createElement('img'); fimg.className = 'story-item-furniture'; fimg.src = furnitureUrl(furnitureDef('f101'));
    let p = stage.itemPopup("'피카츄인형'(을)를 획득했다!", fimg);
    await wait(100);
    checks.furniture = Boolean(document.querySelector('.story-item-art .story-item-furniture')) && await loaded(fimg);
    okClick(); await p;
    // 바닥 타일
    const tile = document.createElement('span'); tile.className = 'story-item-tile'; tile.style.backgroundImage = `url("${floorTilesUrl('wood_planks')}")`;
    p = stage.itemPopup("'나무 바닥 타일'(을)를 획득했다!", tile);
    await wait(100);
    const probeImg = new Image(); probeImg.src = floorTilesUrl('wood_planks');
    checks.tile = Boolean(document.querySelector('.story-item-art .story-item-tile')) && await loaded(probeImg);
    okClick(); await p;
    // 시설 (울타리 아이콘)
    p = stage.itemPopup("시설 '작은 울타리'(을)를 획득했다!", 'fence_s');
    await wait(100);
    const fence = document.querySelector('.story-item-icon');
    checks.facility = Boolean(fence) && await loaded(fence);
    okClick(); await p;
    // 포켓몬 (화면 확인용으로 열어 둔다)
    stage.itemPopup('피카츄(을)를 받았다!', frontSpriteEl(byKey.get('0025'), 3));
    await wait(800);
    const art = document.querySelector('.story-item-art');
    const r = art?.getBoundingClientRect();
    info.monBox = r ? { w: Math.round(r.width), h: Math.round(r.height) } : null;
    checks.pokemon = Boolean(art && r.width > 30 && r.height > 30);
    // 실제 러너 코드가 그림을 넘기는지
    const src = await (await fetch('/src/ui/story/storyRunner.ts')).text();
    checks.runnerWired = /story-item-furniture/.test(src) && /story-item-tile/.test(src) && /icon = frontSpriteEl\(entry/.test(src);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
