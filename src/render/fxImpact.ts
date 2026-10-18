// =========================================================
// 기절·급소 임팩트: 화면을 어둡게(또는 밝게) 덮고 집중선을 그린 다음, 그 위에 스프라이트를 실루엣으로 얹는다.
//
// 자료/patch code/HP bar patch 의 pokemon-hud-kit(fx.js 의 impact)을 그대로 옮긴 것이라
// 쐐기(집중선)의 개수·각도 폭·안쪽 반지름과 첫 1~2프레임의 반전 플래시까지 킷과 같다.
// 킷은 무대 위에 별도 캔버스(fx-impact)를 얹어 그렸지만, 이 게임은 배경·스프라이트가 한 캔버스에
// 그려지므로 renderer 가 월드를 그린 뒤 같은 캔버스에 이어서 그린다 (차례는 renderer.draw 참고).
// =========================================================

/** 집중선 쐐기 하나 (킷 fx.js 의 _speedLines 와 같은 값) */
export interface FxWedge {
  /** 중심에서 뻗는 각도 (라디안) */
  a: number;
  /** 쐐기의 각도 폭 */
  w: number;
  /** 안쪽 시작 반지름: 중심을 비워 두는 거리 (킷이 쓰던 720 높이 기준 px) */
  r0: number;
}

/** 한 프레임의 임팩트 그림 (ui/battleFx.ts 가 만들고 renderer 가 그린다) */
export interface FxImpactFrame {
  /** flash = 첫 1~2프레임 반전 플래시, lines = 암전 + 집중선, fade = 끝나며 사라지는 중 */
  mode: 'flash' | 'lines' | 'fade';
  /** 어둡게 덮을지(참) 밝게 덮을지. 실루엣 색도 이 값을 뒤집어 쓴다 */
  dark: boolean;
  /** 임팩트 중심 (캔버스 px) */
  x: number;
  y: number;
  /** 이번 프레임의 불투명도 (페이드아웃에 쓴다) */
  alpha: number;
  /** 집중선 조각들 (킷은 20fps 로 갈아 끼워 지글거리게 한다) */
  lines: FxWedge[];
}

/**
 * 이번 프레임에 캔버스에 그릴 연출 (ui/battleFx.ts 가 만들고 renderer 가 그린다).
 * 떠오르는 글자는 DOM 레이어가 맡으므로 여기에는 캔버스에 얹을 것만 들어 있다.
 */
export interface FxWorldFrame {
  /** 기절·급소 임팩트 (없으면 null) */
  impact: FxImpactFrame | null;
  /** 화면 흔들림 (캔버스 px). 월드 그리기에만 얹고 HUD·글자는 흔들지 않는다 */
  shake: { x: number; y: number } | null;
}

/** 집중선 조각 수 (킷과 같다) */
export const SPEED_LINE_COUNT = 64;
/** 킷이 쓰던 무대 높이 (1280×720). 집중선 반지름을 이 크기에 맞춰 늘린다 */
const KIT_HEIGHT = 720;

/** 집중선 조각을 새로 뽑는다 (킷은 20fps 마다 다시 뽑아 지글거리게 한다) */
export function rollWedges(): FxWedge[] {
  const lines: FxWedge[] = [];
  for (let i = 0; i < SPEED_LINE_COUNT; i++) {
    lines.push({
      a: (i / SPEED_LINE_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.09,
      w: 0.004 + Math.random() * 0.016,
      r0: 150 + Math.random() * 170,
    });
  }
  return lines;
}

/**
 * 임팩트 한 프레임을 캔버스에 그린다.
 * 부르는 쪽이 setTransform 으로 화면 좌표계(월드 변환 없는 상태)로 바꿔 두어야 한다.
 * @param width 캔버스의 논리 크기. 킷은 무대 크기를 그대로 썼다
 */
export function drawImpact(
  ctx: CanvasRenderingContext2D,
  frame: FxImpactFrame,
  width: number,
  height: number,
): void {
  // 킷의 20px(중심을 살짝 내리는 값)와 집중선 반지름은 720 높이 기준이라, 이 캔버스 높이에 맞춰 늘린다.
  const scale = height / KIT_HEIGHT;
  ctx.save();
  if (frame.mode === 'flash') {
    ctx.globalAlpha = frame.alpha * 0.95;
    ctx.fillStyle = frame.dark ? '#ffffff' : '#0b0d14';
    ctx.fillRect(0, 0, width, height);
  } else {
    // 암전. 킷도 0.9 라 월드가 살짝 비친다 (그 위에 스프라이트만 실루엣으로 얹힌다).
    ctx.globalAlpha = frame.alpha * 0.9;
    ctx.fillStyle = frame.dark ? '#0b0d14' : '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = frame.alpha;
    speedLines(ctx, frame.x, frame.y + 20 * scale, frame.lines, width, height, scale, frame.dark);
  }
  ctx.restore();
}

/** 중심에서 바깥으로 뻗는 쐐기들을 채운다 (킷 fx.js 의 _speedLines 와 같다) */
function speedLines(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  lines: FxWedge[],
  width: number,
  height: number,
  scale: number,
  dark: boolean,
): void {
  const R = Math.hypot(width, height);
  ctx.fillStyle = dark ? '#f4f1e8' : '#161a26';
  for (const line of lines) {
    const r0 = line.r0 * scale;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(line.a) * r0, cy + Math.sin(line.a) * r0);
    ctx.lineTo(cx + Math.cos(line.a - line.w) * R, cy + Math.sin(line.a - line.w) * R);
    ctx.lineTo(cx + Math.cos(line.a + line.w) * R, cy + Math.sin(line.a + line.w) * R);
    ctx.closePath();
    ctx.fill();
  }
}
