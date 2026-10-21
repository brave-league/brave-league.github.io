// 드래그 선택 막기 · 도트 글꼴 통일 · 스카이 UI 틈새(조각 겹쳐 깔기) 검증.
// 게스트 세이브를 지우고 게스트로 플레이 → 파트너 화면 → '나만의 포켓몬' 확인창을 띄운 채 끝난다 (캡처용).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/ui-polish.png 1280 760 검증기록/probe/ui-polish.setup.js 600
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 8000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const font = (node) => getComputedStyle(node).fontFamily;
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  await new LocalCareerStore(guestDbName()).delete(0).catch(() => {});

  // 1) 글꼴: 두 도트 글꼴이 실제로 받아졌는지, 기본·선택 화면은 Galmuri11B
  await document.fonts.ready;
  await Promise.all([document.fonts.load('22px "Galmuri11B"'), document.fonts.load('18px "Galmuri9"')]);
  checks.fontsLoaded = document.fonts.check('22px "Galmuri11B"') && document.fonts.check('18px "Galmuri9"');
  result.bodyFont = font(document.body);
  checks.bodyPixel = result.bodyFont.startsWith('Galmuri11B') || result.bodyFont.startsWith('"Galmuri11B"');
  checks.noPretendardFace = ![...document.fonts].some((f) => /pretendard/i.test(f.family));
  const loginNote = document.querySelector('.login-note');
  checks.loginNoteRegular = Boolean(loginNote) && /Galmuri9/.test(font(loginNote));
  const guestButton = document.querySelector('[data-action="guest"]');
  checks.buttonPixel = /Galmuri11B/.test(font(guestButton));
  checks.googleKeepsRoboto = /Roboto/.test(font(document.querySelector('[data-action="google"]') ?? document.body));

  // 2) 선택 막기: 글자를 통째로 골라도 아무것도 선택되지 않는다. 입력칸은 그대로 선택된다.
  const selection = window.getSelection();
  selection.selectAllChildren(document.querySelector('.login-screen'));
  result.loginSelected = selection.toString().length;
  checks.loginNotSelectable = selection.toString() === '';
  selection.removeAllRanges();
  checks.userSelectNone = getComputedStyle(document.body).userSelect === 'none';
  const input = document.createElement('input');
  document.body.append(input);
  checks.inputSelectable = getComputedStyle(input).userSelect !== 'none';
  input.remove();

  // 3) 파트너 화면: 카드 이름 Galmuri11B, 드래그 선택 안 됨
  guestButton.click();
  const screen = await until(() => document.querySelector('.starter-screen'));
  checks.starterShown = Boolean(screen);
  if (screen) {
    const name = screen.querySelector('.starter-name');
    checks.starterNamePixel = /Galmuri11B/.test(font(name));
    checks.starterTitlePixel = /Galmuri11B/.test(font(screen.querySelector('.starter-title')));
    selection.selectAllChildren(screen);
    checks.starterNotSelectable = selection.toString() === '';
    selection.removeAllRanges();
    // 4) 확인창: 본문 Galmuri9(긴 글), 버튼 Galmuri11B, 그림은 9조각을 겹쳐 깐다 (border-image 없음)
    screen.querySelector('.starter-card--mystery').click();
    const dialog = await until(() => document.querySelector('.sky-dialog'));
    checks.dialogShown = Boolean(dialog);
    if (dialog) {
      checks.dialogTextRegular = /Galmuri9/.test(font(dialog.querySelector('.sky-dialog-message')));
      const yes = dialog.querySelector('[data-answer="yes"]');
      checks.dialogButtonPixel = /Galmuri11B/.test(font(yes));
      const pieces = ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'];
      const layered = (node) => {
        const style = getComputedStyle(node);
        return style.borderImageSource === 'none' && pieces.every((p) => style.backgroundImage.includes(`/ui/home/sky/button-${p}.png`));
      };
      checks.dialogLayered = layered(dialog);
      checks.buttonLayered = layered(yes);
      // 조각 그림이 실제로 받아지는지
      const loaded = await Promise.all(
        pieces.map(
          (p) =>
            new Promise((resolve) => {
              const img = new Image();
              img.onload = () => resolve(img.naturalWidth > 0);
              img.onerror = () => resolve(false);
              img.src = `/assets/ui/home/sky/button-${p}.png`;
            }),
        ),
      );
      checks.piecesLoad = loaded.every(Boolean);
    }
  }
  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
