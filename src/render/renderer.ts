import { MEGA_SHEET, megaSheet } from '../assets/megaFx';
import { RELEASE_ANCHOR, RECALL_ANCHOR, SWAP_SHEET, swapImage, type SwapImage } from '../assets/releaseFx';
import { RING, ringFrame, ringImage } from '../assets/ring';
import { SUBSTITUTE_MAX_HEIGHT, substituteFrame, substituteImage } from '../assets/substitute';
import { vfxImage } from '../assets/vfx';
import { SPRITE_SCALE, VIEW_H, VIEW_W } from '../config';
import {
  AILMENT_INFO,
  BIND_COLOR,
  FLOATER_TICKS,
  GUARD_COLOR,
  commonLook,
  moveLook,
  type Beam,
  type Drop,
  type Fan,
  type Projectile,
  type VfxLook,
  type Wave,
} from '../game/effects';
import { ailmentFxActive, ailmentFxSetting, type AilmentFxKey } from '../game/ailmentFx';
import { CLIMATE, TERRAIN_INFO, WEATHER_INFO } from '../game/climate';
import { isPermanentTicks } from '../game/durations';
import { FIELD, SIDE_FIELD_KO } from '../game/field';
import { DATA, isMelee } from '../game/data';
import { STAGE_LABELS, type Game } from '../game/game';
import { currentMap, fieldBox, type MapDef } from '../game/maps';
import { megaFrame, megaPokemonVisible, type MegaFxState } from '../game/megaFx';
import { HAZARD_MOVES, type StageKey } from '../game/moveParser';
import { dirFromVector, type Pokemon } from '../game/pokemon';
import { STATS } from '../game/stats';
import {
  sampleSwap,
  swapEffectScale,
  waitingSample,
  type SwapOptions,
  type SwapSample,
  type ViewBox,
} from '../game/swapFx';


const FONT = '"Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
/** 진영별 색 (왼쪽, 오른쪽). index.html 의 --left / --right 와 맞춘다. */
const SIDE_COLORS = ['#4aa3ff', '#ff6b5e'];
const SIDE_LABELS = ['왼쪽', '오른쪽'];

/** 오른 랭크와 내린 랭크의 색 (떠오르는 글자와 같은 색) */
const STAGE_UP_COLOR = '#ff9d94';
const STAGE_DOWN_COLOR = '#8fc3ff';
/** 레이저 빔이 사라지기 전에 흐려지는 시간 (틱) */
const BEAM_FADE_TICKS = 6;
/** 부채꼴이 사라지기 전에 흐려지는 시간 (틱) */
const FAN_FADE_TICKS = 10;
/** 방사형 파동이 범위의 이만큼을 지나면 흐려지기 시작한다 */
const WAVE_FADE_FROM = 0.7;

/** 설치기가 여러 종류 깔렸을 때, 맵 끝에서 안쪽으로 한 줄씩 밀어 놓는 거리 (px) */
const INSTALL_LINE_GAP = 96;

/** 씨뿌리기·지속 회복 표시 색 */
const LINGER_COLOR = '#8fe08a';

/** 남은 틱을 "12" 또는 "영구" 로 적는다 (개발자 모드에서 영구로 둔 효과) */
function leftSeconds(ticks: number): string {
  return isPermanentTicks(ticks) ? '영구' : String(Math.ceil(ticks / 60));
}

/** 값을 두 값 사이로 묶는다 (화면 밖 표시를 가장자리에 붙여 두는 데 쓴다) */
function clamp(value: number, low: number, high: number): number {
  return value < low ? low : value > high ? high : value;
}

/**
 * 스프라이트 한 칸을 한 가지 색으로 채운 그림 (교체 연출의 섬광·붉은 빛).
 * 원래 그림의 모양(알파)은 그대로 두고 색만 갈아 끼우므로, 칸 하나만 담은 작은 캔버스면 된다.
 * 같은 칸·색을 다시 쓰면 만들어 둔 것을 그대로 쓴다 (프레임마다 새로 만들면 매 프레임 캔버스가 쌓인다).
 */
const tintCache = new Map<string, HTMLCanvasElement>();

function tintedCell(
  image: CanvasImageSource,
  srcX: number,
  srcY: number,
  width: number,
  height: number,
  tint: string,
): HTMLCanvasElement {
  const key = `${tint}|${width}x${height}|${srcX},${srcY}|${(image as HTMLImageElement).src ?? ''}`;
  let canvas = tintCache.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, srcX, srcY, width, height, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, width, height);
    tintCache.set(key, canvas);
  }
  return canvas;
}

/**
 * 화면 가운데에 놓을 월드 좌표와 확대 배율 (`src/render/camera.ts`).
 * 배틀 화면은 자리를 스스로 잡는 `BattleCamera` 를 쓰고, 기술시연 창처럼 고정된 카메라는
 * 이 꼴의 값만 만들어 넘긴다. 없으면 맵 전체를 그린다.
 */
import type { Camera } from './camera';
// 캔버스에 얹는 연출(fx): 기절·급소 임팩트(암전 + 집중선)와 화면 흔들림. ui/battleFx.ts 가 만든다.
import { drawImpact, type FxWorldFrame } from './fxImpact';

export type { Camera };

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  /** 지금 깔려 있는 맵. 배경 그림과 맵 크기(월드 좌표의 범위)가 여기서 나온다 */
  private map: MapDef;

  /**
   * 이번 프레임에 화면에 담긴 세계 사각형 (월드 좌표). 교체 연출의 볼·레이저가 나오는 자리를
   * 잡는 데 쓴다 — 화면 가장자리에서 나와야 하므로 카메라를 알아야 한다(computeView).
   */
  private view: ViewBox = { left: 0, right: 1, top: 0, bottom: 1 };

  /**
   * 이번 프레임에 메가진화 연출로 몸을 감춘 포켓몬 (빛의 구체·마크·섬광이 몸을 덮는다). draw 가 채운다 —
   * 몸을 그리는 곳과 그림자를 그리는 곳이 함께 보므로 여기서 한 번만 정해 둔다.
   * 양쪽이 함께 메가진화하면 둘 다 들어간다.
   */
  private hiddenByMega = new Set<Pokemon>();

  /**
   * @param map 배경으로 깔 맵. 그림·맵 크기·이동 범위가 모두 이 맵의 값이다 (바꾸려면 `setMap`)
   * @param width,height 캔버스의 논리 크기. 기본은 필드 전체 크기다.
   */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    map: MapDef,
    width = VIEW_W,
    height = VIEW_H,
  ) {
    canvas.width = width;
    canvas.height = height;
    this.map = map;
    this.ctx = canvas.getContext('2d')!;
  }

  /** 배경 맵을 바꾼다 (선택 화면·개발자 모드에서 다른 맵을 고를 때). */
  setMap(map: MapDef): void {
    this.map = map;
  }

  /**
   * 이번 프레임에 화면에 담긴 세계 사각형. draw 가 캔버스에 거는 변환(가운데가 카메라 자리)을
   * 거꾸로 푼 것이라, 카메라가 없을 때(선택 화면 뒤)는 맵 전체가 화면이다.
   */
  private computeView(camera?: Camera): ViewBox {
    const { width, height } = this.canvas;
    if (!camera) return { left: 0, right: this.map.width, top: 0, bottom: this.map.height };
    const halfW = width / 2 / camera.zoom;
    const halfH = height / 2 / camera.zoom;
    return {
      left: camera.x - halfW,
      right: camera.x + halfW,
      top: camera.y - halfH,
      bottom: camera.y + halfH,
    };
  }

  /**
   * 배틀이 없을 때(선택 화면 뒤)는 배경만 그린다.
   * @param fx 이번 프레임의 연출(기절·급소 임팩트와 화면 흔들림). ui/battleFx.ts 의 frame() 이 만든다
   */
  draw(game: Game | null, camera?: Camera, fx: FxWorldFrame | null = null): void {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b1530';
    ctx.fillRect(0, 0, width, height);
    // 화면 흔들림(fx): 월드 변환에만 얹는다. 위아래 HUD·떠오르는 글자는 흔들지 않는다.
    const shake = fx?.shake ?? null;
    const shakeX = shake ? shake.x : 0;
    const shakeY = shake ? shake.y : 0;
    if (camera) {
      ctx.setTransform(
        camera.zoom,
        0,
        0,
        camera.zoom,
        width / 2 - camera.x * camera.zoom + shakeX,
        height / 2 - camera.y * camera.zoom + shakeY,
      );
    } else {
      // 카메라가 없으면(선택 화면 뒤) 맵을 캔버스 가운데에 놓는다. 맵이 화면보다 크면 가운데가 보이고,
      // 작으면 빈 색이 둘레에 남는다.
      ctx.setTransform(
        1,
        0,
        0,
        1,
        (width - this.map.width) / 2 + shakeX,
        (height - this.map.height) / 2 + shakeY,
      );
    }

    ctx.imageSmoothingEnabled = true;
    // 맵 그림의 픽셀 하나가 맵 좌표 하나다 (맵 크기 = 그림 크기). 못 받은 그림이면 빈 색으로 남는다.
    if (this.map.image) ctx.drawImage(this.map.image, 0, 0, this.map.width, this.map.height);
    ctx.imageSmoothingEnabled = false;
    if (!game) return;

    if (game.debug) {
      const field = fieldBox();
      ctx.strokeStyle = 'rgba(255, 60, 60, 0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(field.left, field.top, field.right - field.left, field.bottom - field.top);
    }

    // 교체 연출이 화면 밖에서 나오는 자리를 잡으려면 이번 프레임의 창(카메라)을 알아야 한다.
    this.view = this.computeView(camera);
    // 메가진화 연출: 800~1840ms 동안 진화하는 포켓몬의 몸은 연출에 감춰진다 (그림자도 같이 감춘다).
    // 양쪽이 함께 메가진화할 수 있으므로 쪽마다 따진다.
    const hidden = new Set<Pokemon>();
    for (const fx of game.megaFx) {
      if (fx && !megaPokemonVisible(fx.tick)) hidden.add(game.fighters[fx.side]);
    }
    this.hiddenByMega = hidden;
    // 교체 연출 중인 포켓몬: 방금 나가서 필드에 없는 쪽(회수 중)은 fighters 에 없어 따로 모은다.
    const leaving = [...game.teams[0], ...game.teams[1]].filter(
      (p) => p.swap?.kind === 'recall' && !game.fighters.includes(p),
    );
    // 아래쪽에 있는 포켓몬이 위에 그려지도록 Y 순으로 정렬
    const sorted = [...game.fighters].sort((a, b) => a.y - b.y);
    // 연출 중인 포켓몬(들어오는 쪽의 방출 · 나간 쪽의 회수)은 뒤 층·앞 층으로 나누어 그린다.
    const swapping = [...sorted, ...leaving].filter((p) => p.swap !== null);
    // 필드는 바닥에 깔리는 것이라 가장 먼저 그린다.
    this.drawTerrain(game.tick);
    // 설치기가 깔려 있으면, 깔린 진영의 맵 끝에 늘어놓는다 (포켓몬 뒤에 깔린다).
    this.drawInstalls(game);
    // 낙하형이 떨어질 자리는 바닥에 그리므로 포켓몬보다 먼저 그린다.
    for (const drop of game.drops) this.drawDropMarker(drop);
    // 발밑에 도는 진영 링은 바닥에 깔리는 것이라, 그림자·몸보다 먼저(뒤에) 그린다.
    for (const p of sorted) this.drawRing(p, game.tick);
    // 교체 연출의 뒤 층: 방출의 바닥 링과 회수의 레이저 (몸 뒤에 깔린다).
    for (const p of swapping) this.drawSwapBack(p);
    for (const p of sorted) this.drawShadow(p);
    // 메가진화 연출은 몸 앞에 한 장으로 덮이므로 뒤 층에 그릴 것이 없다 (자료가 그렇게 합쳐 둔 시트다).
    for (const p of sorted) this.drawSprite(p);
    // 방금 나가서 필드에 없는 포켓몬(회수 중): fighters 에 없어 위에서 그려지지 않았다.
    for (const p of leaving) this.drawGhost(p);
    // 교체 연출의 앞 층: 방출의 볼·섬광 시트와 회수의 오라 (몸 앞에 덮인다).
    for (const p of swapping) this.drawSwapFront(p);
    // 메가진화 연출 시트: 몸 앞에 덮인다 (빛 띠·구체·마크·섬광이 한 장에 합쳐져 있다).
    this.drawMegaFx(game);
    // 상태이상에 걸려 있는 동안 도는 연출 (개발자 모드 '상태연출' 탭에서 켠다).
    // 몸 앞에 얹되, 기술 이펙트보다는 뒤에 둔다.
    for (const p of sorted) this.drawAilmentFx(p);
    for (const effect of game.effects) {
      const x = effect.follow ? effect.follow.x : effect.x;
      const y = (effect.follow ? effect.follow.y : effect.y) - effect.rise * effect.tick;
      this.drawVfx(effect.look, x, y, effect.tick, effect.tick / effect.life);
    }
    for (const beam of game.beams) this.drawBeam(beam);
    for (const wave of game.waves) this.drawWave(wave);
    for (const fan of game.fans) this.drawFan(fan);
    for (const drop of game.drops) this.drawDrop(drop);
    for (const shot of game.projectiles) this.drawProjectile(shot);
    this.drawWeather(game.tick);
    for (const p of sorted) this.drawFieldTags(p);
    if (game.debug) for (const p of sorted) this.drawDebug(p);
    // 포켓몬을 따라가는 글자(피해량 등)는 월드에 붙어 있다. 화면에 붙은 알림은 아래에서 따로 그린다.
    this.drawFloaters(game, false);

    // 기절·급소 임팩트(암전 + 집중선): 월드를 통째로 덮는 그림이라 다 그린 뒤 같은 캔버스에 얹는다.
    // 중심 좌표가 캔버스 px 이므로 월드 변환을 풀고 그린다 (킷도 무대 위 별도 캔버스에 그렸다).
    if (fx?.impact) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawImpact(ctx, fx.impact, width, height);
    }

    // 기술시연에는 승패·시간 표시가 없다.
    if (game.demo) return;
    // 여기서부터는 화면 고정: 월드에 걸어 둔 카메라 변환을 풀고 그린다.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // 날씨·필드 알림은 카메라를 따라가지 않는다 (확대해 보는 동안에도 늘 같은 자리에 뜬다).
    this.drawFloaters(game, true);
    // 자동 줌아웃을 꺼 두면 둘이 화면 밖으로 갈 수 있다. 그때만 가장자리에서 알린다.
    if (camera) this.drawOffscreenMarks(game, camera);
    this.drawTimer(game);
    this.drawClimateHud();
    // 팀은 화면 양옆의 줄(ui/teamBar.ts)에, 기술 패널은 화면 아래(ui/movePanel.ts)에 보인다. 여기서는 고르는 동안의 안내만 띄운다.
    const teamed = this.hasTeams(game);
    if (teamed) this.drawReplacePrompt(game);
    if (game.over) this.drawBanner(game);

    // 아래쪽은 기술 패널이 쓰고, 위쪽 좌/우는 배틀 HUD(ui/battleHud.ts)가 쓴다.
    // 그래서 조작 안내는 두 HUD 사이의 가운데 틈(1536 폭의 1024 기준 약 284px)에 넣는다.
    // 남은 시간·날씨 표시 아래라, 줄을 늘리면 HUD 위로 올라가니 폭(284px)과 줄 수를 넘기지 말 것.
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 30, 80, 0.75)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    const lines = teamed
      ? ['교체: 옆줄 아이콘을 필드로', '끌어다 놓기 · 오른쪽 Shift+1~6', 'R 다시 시작 · Esc 선택 · F1 디버그']
      : ['R 다시 시작 · Esc 포켓몬 선택', 'F1 디버그'];
    lines.forEach((line, i) => {
      const y = 140 + i * 19;
      ctx.strokeText(line, VIEW_W / 2, y);
      ctx.fillText(line, VIEW_W / 2, y);
    });
    // 개발용: 카메라가 어디를 얼마나 확대해 보는지 (F1 을 켰을 때만, 안내 줄 아래에).
    if (game.debug && camera) this.drawCameraInfo(camera, 140 + lines.length * 19 + 4);
  }

  /**
   * 화면 밖으로 나간 포켓몬을 가장자리 화살표로 알린다.
   * 자동 줌아웃이 켜져 있으면 둘 다 창 안에 들어오므로(맵 전체보다 멀리 물러나지 않는다) 그릴 일이 없고,
   * 개발용 F3 으로 자동 줌아웃을 껐을 때만 이 표시가 쓰인다. 화살표는 늘 화면에 붙어 있으므로
   * 화면 고정 구간(카메라 변환을 푼 뒤)에서 그린다.
   */
  private drawOffscreenMarks(game: Game, camera: Camera): void {
    if (game.demo) return;
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    // 화살표가 잘리지 않게 가장자리에서 이만큼 안쪽에 놓는다.
    const margin = 34;
    game.fighters.forEach((p, side) => {
      // 월드 좌표 -> 화면 좌표. draw 가 캔버스에 거는 변환과 같은 식이다.
      const sx = width / 2 + (p.x - camera.x) * camera.zoom;
      const sy = height / 2 + (p.y - camera.y) * camera.zoom;
      if (sx >= 0 && sx <= width && sy >= 0 && sy <= height) return;
      // 창 밖이면 가장자리에 붙여 놓고, 그 자리에서 포켓몬 쪽을 가리킨다.
      const cx = clamp(sx, margin, width - margin);
      const cy = clamp(sy, margin, height - margin);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(sy - cy, sx - cx));
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-10, 14);
      ctx.lineTo(-10, -14);
      ctx.closePath();
      ctx.fillStyle = SIDE_COLORS[side];
      ctx.strokeStyle = 'rgba(15, 30, 80, 0.9)';
      ctx.lineWidth = 3;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  /** 개발용(F1): 카메라 자리·배율과 지금 화면에 담기는 월드 크기. 화면 고정이라 늘 같은 자리다. */
  private drawCameraInfo(camera: Camera, y: number): void {
    const ctx = this.ctx;
    // 줌은 캔버스 논리 크기 기준이라, 화면 크기로 나눠 보이는 월드 크기를 구한다.
    const winW = VIEW_W / camera.zoom;
    const winH = VIEW_H / camera.zoom;
    const map = currentMap();
    const text =
      `카메라 ${Math.round(camera.x)}, ${Math.round(camera.y)} · 줌 ${camera.zoom.toFixed(2)}` +
      ` · 보이는 월드 ${Math.round(winW)}×${Math.round(winH)}` +
      ` · 맵 ${map.key} ${map.width}×${map.height}` +
      ` · 자동 줌아웃 ${camera.autoZoomOut === false ? '끔 (F3)' : '켬'}`;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 30, 80, 0.75)';
    ctx.fillStyle = 'rgba(255, 220, 140, 0.95)';
    ctx.strokeText(text, VIEW_W / 2, y);
    ctx.fillText(text, VIEW_W / 2, y);
  }

  private drawShadow(p: Pokemon): void {
    // 사라져 있는 동안에는 그림자도 없다 (메가진화 연출에 감춰진 동안도 같다).
    if (p.vanishTicks > 0 || this.hiddenByMega.has(p)) return;
    const [sx, sy] = p.shadowOffset();
    // 볼에서 나오는 중에는 아직 몸이 없으므로 그림자도 없다. 몸이 커지는 만큼 그림자도 커진다.
    const swap = this.swapOf(p);
    if (swap) {
      if (swap.pokemon.visible) this.drawEllipseShadow(p.x + sx, p.y + sy, swap.pokemon.scale);
      return;
    }
    // 흔들리는 모션(메가 폼의 내지르기·떨기)에서는 그림자도 가로로 따라간다. 세로는 땅에 붙어 있다.
    const pose = p.motionPose();
    this.drawEllipseShadow(p.x + sx + pose.dx * SPRITE_SCALE * p.anim.meta.scale, p.y + sy, 1);
  }

  /** 발밑에 깔리는 타원 그림자. @param scale 교체 연출에서 몸이 커지고 작아지는 만큼 */
  private drawEllipseShadow(x: number, y: number, scale: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10, 25, 80, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x, y, 8 * SPRITE_SCALE * scale, 3.5 * SPRITE_SCALE * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * 발밑에 도는 진영 표시 링: 왼쪽(사람이 조작하는 쪽)은 파랑, 오른쪽은 빨강.
   * 몸집과 상관없이 발밑 한가운데에 놓으므로, 그림자와 같은 자리(그림자 시트가 가리키는 발밑)를 쓴다.
   */
  private drawRing(p: Pokemon, tick: number): void {
    // 쓰러졌거나(기절 동작 포함) 일시무적형으로 사라져 있는 동안에는 링도 감춘다 (그림자와 같다).
    if (!p.alive || p.vanishTicks > 0) return;
    // 볼에서 나오는 중에는 아직 몸이 없으므로 발밑 링도 감춘다 (몸과 함께 켜진다).
    if (this.swapOf(p)?.pokemon.visible === false) return;
    const sheet = ringImage(p.side);
    // 아직 그림을 받는 중이면 그 프레임은 건너뛴다 (다음 프레임부터 보인다).
    if (!sheet) return;
    const { frameWidth: fw, frameHeight: fh, pivotX, pivotY, scale } = RING;
    const [sx, sy] = p.shadowOffset();
    // 픽셀 그림이라 자리를 정수로 맞춰야 또렷하다 (스프라이트와 같다).
    const x = Math.round(p.x + sx - pivotX * scale);
    const y = Math.round(p.y + sy - pivotY * scale);
    this.ctx.drawImage(
      sheet,
      ringFrame(tick) * fw,
      0,
      fw,
      fh,
      x,
      y,
      fw * scale,
      fh * scale,
    );
  }

  /** 머리 위 표시 기준 높이. 대타 중에는 작은 인형 키에 맞춘다. */
  private headOffsetOf(p: Pokemon): number {
    if (p.subHp > 0) return Math.round(SUBSTITUTE_MAX_HEIGHT * SPRITE_SCALE + 12);
    return p.headOffset;
  }

  private drawSprite(p: Pokemon): void {
    // 일시무적형으로 사라져 있는 동안에는 몸이 화면에 없다 (맞지도 않는다).
    // 다시 나타나는 순간(타격)에는 사라진 자리에서 blink 이펙트가 터진다.
    if (p.vanishTicks > 0) return;
    // 메가진화 연출에 감춰져 있는 동안에도 몸은 없다.
    if (this.hiddenByMega.has(p)) return;
    const ctx = this.ctx;
    const { frameWidth: fw, frameHeight: fh } = p.anim.meta;
    // 교체 연출(볼에서 나오기·볼로 들어가기)이 걸려 있으면, 그 시간표가 정한 자리·배율·색으로 그린다.
    // 아직 볼 안에 있는 동안에는 그리지 않는다.
    const swap = this.swapOf(p);
    if (swap && !swap.pokemon.visible) return;
    // 대타출동 중에는 포켓몬 대신 인형 그림을 그린다 (제자리에서 상대를 바라본다).
    if (p.subHp > 0) {
      this.drawSubstitute(p, swap);
      return;
    }
    const scale = swap ? swap.pokemon.scale : 1;
    // 칸 크기가 커진 새 메가 그래픽은 meta.scale 로 예전과 같은 세계 크기로 그린다.
    const spriteScale = SPRITE_SCALE * p.anim.meta.scale * scale;
    const w = fw * spriteScale;
    const h = fh * spriteScale;
    // 그림을 빌려 쓰는 모션(걷기 그림 하나뿐인 메가 폼)은 조금 흔들리거나 기울어 보이게 한다.
    // 흔들기는 그림에만 얹는다 (맞는 판정은 p.x·p.y 그대로다). 연출로 커진 만큼 흔들림도 커진다.
    const pose = p.motionPose();
    const x = (swap ? swap.pokemon.x : p.x) + pose.dx * spriteScale;
    const y = (swap ? swap.pokemon.y : p.y) + pose.dy * spriteScale;

    // 피격 직후 무적 시간 동안 깜빡인다. 연출이 더 흐려지라고 하면 그만큼 더 옅게 그린다.
    const blink = p.alive && p.invuln > 0 && Math.floor(p.invuln / 3) % 2 === 0;
    const alpha = (blink ? 0.45 : 1) * (swap ? swap.pokemon.alpha : 1);
    ctx.globalAlpha = alpha;
    if (pose.rotate !== 0 || pose.dx !== 0 || pose.dy !== 0) {
      ctx.save();
      ctx.translate(x, y);
      if (pose.rotate !== 0) ctx.rotate((pose.rotate * Math.PI) / 180);
      ctx.drawImage(p.anim.image, p.frame * fw, p.row * fh, fw, fh, -w / 2, -h / 2, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(
        p.anim.image,
        p.frame * fw,
        p.row * fh,
        fw,
        fh,
        Math.round(x - w / 2),
        Math.round(y - h / 2),
        w,
        h,
      );
    }
    // 섬광(나올 때 흰/청록)과 붉은 빛(들어갈 때): 그림의 모양 그대로 색만 덮어쓴다.
    if (swap && swap.pokemon.tintMix > 0) {
      ctx.globalAlpha = alpha * swap.pokemon.tintMix;
      ctx.drawImage(
        tintedCell(p.anim.image, p.frame * fw, p.row * fh, fw, fh, swap.pokemon.tint),
        Math.round(x - w / 2),
        Math.round(y - h / 2),
        w,
        h,
      );
    }
    ctx.globalAlpha = 1;
  }

  /**
   * 대타출동 인형. 5방향 시트에서 지금 바라볼 방향의 칸을 고르고, 오른쪽 계열은 좌우를 뒤집는다.
   * 인형은 발밑(p.y)에 세우고, 기술을 써도 제자리에서 방향만 바뀐다 (공격 모션은 그리지 않는다).
   */
  private drawSubstitute(p: Pokemon, swap: SwapSample | null): void {
    const image = substituteImage();
    if (!image) return;
    const ctx = this.ctx;
    const facing =
      p.foe && p.foe.alive ? dirFromVector(p.foe.x - p.x, p.foe.y - p.y) : p.dir;
    const frame = substituteFrame(facing);
    const scale = SPRITE_SCALE * (swap ? swap.pokemon.scale : 1);
    const w = frame.w * scale;
    const h = frame.h * scale;
    const x = Math.round(swap ? swap.pokemon.x : p.x);
    const y = Math.round(swap ? swap.pokemon.y : p.y);
    // 맞은 직후 무적 시간에는 포켓몬과 같은 방식으로 깜빡인다.
    const blink = p.alive && p.invuln > 0 && Math.floor(p.invuln / 3) % 2 === 0;
    const alpha = (blink ? 0.45 : 1) * (swap ? swap.pokemon.alpha : 1);
    ctx.globalAlpha = alpha;
    const drawCell = (source: CanvasImageSource): void => {
      ctx.save();
      ctx.translate(x, y);
      if (frame.flip) ctx.scale(-1, 1);
      ctx.drawImage(source, frame.x, frame.y, frame.w, frame.h, -w / 2, -h, w, h);
      ctx.restore();
    };
    drawCell(image);
    if (swap && swap.pokemon.tintMix > 0) {
      ctx.globalAlpha = alpha * swap.pokemon.tintMix;
      drawCell(tintedCell(image, frame.x, frame.y, frame.w, frame.h, swap.pokemon.tint));
    }
    ctx.globalAlpha = 1;
  }

  /**
   * 교체 연출에 필요한 값 (발밑·키·지금 창·진영). 키는 지금 재생 중인 모션의 칸 높이로 재고,
   * 연출 그림(96px 칸)의 배율도 그 키에 맞춰 정한다 (큰 포켓몬은 볼·섬광도 크게).
   */
  private swapOptions(p: Pokemon): SwapOptions {
    const bodyHeight = p.anim.meta.frameHeight * SPRITE_SCALE * p.anim.meta.scale;
    return {
      footX: p.x,
      footY: p.y + bodyHeight / 2,
      bodyHeight,
      view: this.view,
      side: p.side,
      scale: swapEffectScale(bodyHeight),
    };
  }

  /** 연출 중이면 이번 틱의 값과 그 계산에 쓴 값들을 함께 돌려준다 (아니면 null). */
  private swapStateOf(p: Pokemon): { sample: SwapSample; options: SwapOptions } | null {
    const swap = p.swap;
    if (!swap) return null;
    const options = this.swapOptions(p);
    // 앞 연출(회수)이 끝나기를 기다리는 동안: 아직 필드에 없는 셈이라 아무것도 그리지 않는다.
    if (swap.wait > 0) return { sample: waitingSample(swap.kind), options };
    return { sample: sampleSwap(swap.kind, swap.tick, options), options };
  }

  /** 이 포켓몬이 교체 연출 중이면 그 시간표를 이번 틱 값으로 읽어 준다 (아니면 null). */
  private swapOf(p: Pokemon): SwapSample | null {
    return this.swapStateOf(p)?.sample ?? null;
  }

  /**
   * 교체 연출의 뒤 층 — 몸보다 먼저 그려야 하는 것들.
   * 방출: 볼이 닿은 발밑에서 바닥 링·섬광이 퍼진다.
   * 회수: 화면 밖에서 흰 코어를 가진 붉은 레이저가 몸까지 뻗는다 (몸이 빨려 가면 끝점도 따라간다).
   */
  private drawSwapBack(p: Pokemon): void {
    const state = this.swapStateOf(p);
    if (!state || state.sample.done) return;
    const { sample, options } = state;
    if (sample.kind === 'release') {
      this.drawSwapSheet('back', sample.frame, options.footX, options.footY, options.scale);
      return;
    }
    const beam = sample.beam;
    const image = beam ? swapImage('beam') : null;
    if (!beam || !image || beam.alpha <= 0) return;
    const dx = beam.toX - beam.fromX;
    const dy = beam.toY - beam.fromY;
    const length = Math.hypot(dx, dy);
    if (length < 1) return;
    // 흰 코어 텍스처(64×12)를 길이만큼 늘려 그린다. 두께는 늘리지 않는다.
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = beam.alpha;
    ctx.translate(beam.fromX, beam.fromY);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.drawImage(image, 0, -beam.thickness / 2, length, beam.thickness);
    ctx.restore();
  }

  /**
   * 교체 연출의 앞 층 — 몸 위에 덮이는 것들.
   * 방출: 볼이 열리며 번지는 섬광·반짝임과, 처음에 화면 밖에서 날아오는 볼.
   * 회수: 몸을 감싸는 붉은 오라가 몸과 함께 화면 밖으로 빨려 간다.
   */
  private drawSwapFront(p: Pokemon): void {
    const state = this.swapStateOf(p);
    if (!state || state.sample.done) return;
    const { sample, options } = state;
    if (sample.kind === 'release') {
      this.drawSwapSheet('front', sample.frame, options.footX, options.footY, options.scale);
      const ball = sample.ball;
      const image = ball ? swapImage('ball') : null;
      if (ball && image) {
        // 24×24 볼이 포물선을 그리며 날아온다. 좌우에 따라 도는 방향이 반대다.
        const size = 24 * options.scale;
        const ctx = this.ctx;
        ctx.save();
        ctx.translate(ball.x, ball.y);
        ctx.rotate(ball.angle);
        ctx.drawImage(image, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      return;
    }
    if (sample.aura) {
      const { x, y, scale, frame } = sample.aura;
      this.drawSwapSheet('aura', frame, x, y, options.scale * scale, RECALL_ANCHOR);
    }
  }

  /**
   * 방금 나가서 필드에 없는 포켓몬(회수 중)의 몸. fighters 에 없어서 위의 몸 그리기에서 빠졌다.
   * 몸이 오므라드는 만큼 그림자도 줄고, 몸이 사라지는 650ms 에 그림자도 같이 사라진다.
   */
  private drawGhost(p: Pokemon): void {
    const state = this.swapStateOf(p);
    if (!state) return;
    const { sample, options } = state;
    if (sample.pokemon.visible) {
      this.drawEllipseShadow(
        sample.pokemon.x,
        sample.pokemon.y + (options.bodyHeight * sample.pokemon.scale) / 2,
        sample.pokemon.scale,
      );
    }
    this.drawSprite(p);
  }

  /**
   * 연출 시트 한 칸을 그린다.
   * @param frame 그 시트에서 그릴 칸 (0~23, -1 이면 아직 그릴 때가 아니다)
   * @param anchor 칸 안에서 포켓몬의 어디에 맞출지 (방출은 발밑, 회수는 몸통 한가운데)
   */
  private drawSwapSheet(
    name: SwapImage,
    frame: number,
    x: number,
    y: number,
    scale: number,
    anchor: { x: number; y: number } = RELEASE_ANCHOR,
  ): void {
    if (frame < 0) return;
    const image = swapImage(name);
    if (!image) return;
    const { cell, columns } = SWAP_SHEET;
    this.ctx.drawImage(
      image,
      (frame % columns) * cell,
      Math.floor(frame / columns) * cell,
      cell,
      cell,
      Math.round(x - anchor.x * scale),
      Math.round(y - anchor.y * scale),
      cell * scale,
      cell * scale,
    );
  }

  /**
   * 메가진화 연출 — 시트 한 칸을 몸 앞에 덮는다. 빛 띠·구체·무지개 마크·금빛 섬광이 이미 한 장에
   * 합쳐진 시트라 따로 겹칠 레이어가 없다 (자료의 안내). 자리와 크기는 연출이 시작될 때 정한 그대로
   * 쓰므로 도중에 모습이 바뀌어도(1680ms) 어긋나지 않고, 좌우 반전도 하지 않는다 — 적 측도 같은 그림이다.
   */
  private drawMegaFx(game: Game): void {
    // 양쪽이 함께 메가진화하면 두 연출을 같이 그린다 (쪽마다 자기 자리·크기로 그린다).
    for (const fx of game.megaFx) {
      if (fx) this.drawOneMegaFx(fx);
    }
  }

  /** 한 쪽의 메가진화 연출 — 시트 한 칸을 몸 앞에 덮는다. */
  private drawOneMegaFx(fx: MegaFxState): void {
    const frame = megaFrame(fx.tick);
    if (frame < 0) return;
    const sheet = megaSheet();
    if (!sheet) return;
    // 픽셀 그림이라 자리·크기를 정수로 맞춰야 또렷하다 (스프라이트와 같다).
    const { cell, columns } = MEGA_SHEET;
    const size = Math.round(fx.size);
    this.ctx.drawImage(
      sheet,
      (frame % columns) * cell,
      Math.floor(frame / columns) * cell,
      cell,
      cell,
      Math.round(fx.x - size / 2),
      Math.round(fx.y - size / 2),
      size,
      size,
    );
  }

  /**
   * 이펙트 한 프레임을 그린다. 맞는 시트가 없으면 역할에 따라 간단한 도형으로 대신한다.
   * @param progress 0~1, 도형으로 그릴 때의 진행도
   */
  private drawVfx(look: VfxLook, x: number, y: number, tick: number, progress: number): void {
    if (look.hidden) return;
    const ctx = this.ctx;
    if (look.sheet && look.key) {
      const image = vfxImage(look.key, look.tint);
      if (!image) return;
      const { w, h, frames, cols } = look.sheet;
      const frame = Math.floor(tick / look.tpf) % frames;
      const dw = w * look.scale;
      const dh = h * look.scale;
      ctx.drawImage(
        image,
        (frame % cols) * w,
        Math.floor(frame / cols) * h,
        w,
        h,
        Math.round(x - dw / 2),
        Math.round(y - dh / 2),
        dw,
        dh,
      );
      return;
    }

    ctx.save();
    ctx.strokeStyle = look.color;
    ctx.fillStyle = look.color;
    ctx.lineWidth = 4;
    if (look.role === 'projectile') {
      // 빛나는 구슬
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(x, y, 22 + Math.sin(tick / 2) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (look.role === 'buff' || look.role === 'debuff' || look.role === 'heal') {
      // 위로(버프·회복) 또는 아래로(디버프) 흐르는 화살표들
      const up = look.role !== 'debuff';
      ctx.globalAlpha = 1 - progress;
      for (let i = -1; i <= 1; i++) {
        const ax = x + i * 26;
        const travel = (up ? -1 : 1) * progress * 46;
        const ay = y + (up ? 14 : -40) + travel + Math.abs(i) * 8;
        const tip = up ? -14 : 14;
        ctx.beginPath();
        ctx.moveTo(ax, ay + tip);
        ctx.lineTo(ax - 10, ay);
        ctx.lineTo(ax + 10, ay);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(ax - 3, up ? ay : ay - 14, 6, 14);
      }
    } else {
      // 퍼져 나가는 고리 (타격, 시전, 상태이상)
      ctx.globalAlpha = 1 - progress;
      ctx.beginPath();
      ctx.arc(x, y, 14 + progress * (look.role === 'impact' ? 44 : 34), 0, Math.PI * 2);
      ctx.stroke();
      if (look.role === 'impact') {
        ctx.beginPath();
        ctx.arc(x, y, 6 + progress * 20, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawProjectile(shot: Projectile): void {
    this.drawVfx(shot.look, shot.x, shot.y, shot.tick, 0);
  }

  /**
   * 낙하형 기술이 떨어질 자리: 바닥에 타입 색 원을 그린다.
   * 떨어질 때가 가까울수록 안쪽이 차올라서, 언제 어디에 떨어지는지 보인다.
   */
  private drawDropMarker(drop: Drop): void {
    if (drop.look.hidden) return;
    const ctx = this.ctx;
    const progress = 1 - drop.left / drop.total;
    ctx.save();
    ctx.fillStyle = drop.look.color;
    ctx.strokeStyle = drop.look.color;
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, drop.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, drop.radius * progress, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, drop.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 낙하형 기술이 떨어지는 모습: '날아가는 것' 이펙트가 위에서 떨어질 자리로 내려온다.
   * 바닥에서 솟는 경우에는 때가 될 때까지 바닥의 원만 보이고, 솟는 모습은 그때 따로 나온다.
   */
  private drawDrop(drop: Drop): void {
    if (drop.fromGround) return;
    const height = STATS.dropHeight * (drop.left / drop.total);
    this.drawVfx(drop.look, drop.x, drop.y - height, drop.tick, 0);
  }

  /**
   * 방사형 기술의 파동: '날아가는 것' 이펙트 여러 개를 원을 따라 늘어놓고 반경을 키워 간다.
   * 맞는 시트가 없으면 타입 색 고리로 대신한다. 범위 끝에 가까워지면 흐려진다.
   */
  private drawWave(wave: Wave): void {
    const { look } = wave;
    if (look.hidden) return;
    const ctx = this.ctx;
    const spent = wave.radius / wave.maxRadius;
    const fade = spent < WAVE_FADE_FROM ? 1 : Math.max(0.15, (1 - spent) / (1 - WAVE_FADE_FROM));
    ctx.save();
    if (look.sheet && look.key) {
      ctx.globalAlpha = fade;
      for (let i = 0; i < STATS.radialCount; i++) {
        const angle = (i / STATS.radialCount) * Math.PI * 2;
        this.drawVfx(
          look,
          wave.x + Math.cos(angle) * wave.radius,
          wave.y + Math.sin(angle) * wave.radius,
          wave.tick,
          0,
        );
      }
    } else {
      const ring = (width: number, color: string, alpha: number): void => {
        ctx.globalAlpha = fade * alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
        ctx.stroke();
      };
      ring(26, look.color, 0.3);
      ring(12, look.color, 1);
      ring(4, '#ffffff', 1);
    }
    ctx.restore();
  }

  /**
   * 부채꼴형 기술의 부채꼴: 꼭짓점에서 뻗는 부채꼴 그대로를 그린다 (이 모양이 그대로 판정이다).
   * '날아가는 것' 이펙트가 있으면 부채꼴 안쪽에 늘어놓고, 없으면 타입 색으로 채운다.
   * 남아 있는 시간이 얼마 안 남으면 흐려진다.
   */
  private drawFan(fan: Fan): void {
    const { look } = fan;
    if (look.hidden) return;
    const ctx = this.ctx;
    const from = fan.angle - fan.halfAngle;
    const to = fan.angle + fan.halfAngle;
    const fade = Math.min(1, (fan.life - fan.tick) / FAN_FADE_TICKS);
    // 꼭짓점에서 바깥 둘레까지 이어지는 부채꼴 길. 테두리와 채우기에 같이 쓴다.
    const wedge = (radius: number): void => {
      ctx.beginPath();
      ctx.moveTo(fan.x, fan.y);
      ctx.arc(fan.x, fan.y, radius, from, to);
      ctx.closePath();
    };
    ctx.save();
    // 어디까지 닿는지 한눈에 보이도록 안쪽을 옅게 채운다.
    ctx.fillStyle = look.color;
    ctx.globalAlpha = fade * 0.22;
    wedge(fan.range);
    ctx.fill();
    ctx.strokeStyle = look.color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = fade * 0.6;
    wedge(fan.range);
    ctx.stroke();
    const image = look.sheet && look.key ? vfxImage(look.key, look.tint) : null;
    if (image && look.sheet) {
      // 그림이 있으면 부채꼴 안쪽에 늘어놓는다 (바깥으로 갈수록 넓게 퍼진다).
      const { w, h, frames, cols } = look.sheet;
      const frame = Math.floor(fan.tick / look.tpf) % frames;
      const dw = w * look.scale;
      const dh = h * look.scale;
      const ringCount = 3;
      const step = Math.max(8, dw);
      ctx.globalAlpha = fade;
      for (let ring = 1; ring <= ringCount; ring++) {
        const radius = (fan.range * ring) / ringCount;
        const spread = fan.halfAngle * (0.4 + (0.6 * ring) / ringCount);
        const count = Math.max(1, Math.round((2 * spread * radius) / step));
        for (let i = 0; i < count; i++) {
          const angle =
            count === 1 ? fan.angle : fan.angle - spread + (i / (count - 1)) * 2 * spread;
          ctx.drawImage(
            image,
            (frame % cols) * w,
            Math.floor(frame / cols) * h,
            w,
            h,
            Math.round(fan.x + Math.cos(angle) * radius - dw / 2),
            Math.round(fan.y + Math.sin(angle) * radius - dh / 2),
            dw,
            dh,
          );
        }
      }
    } else {
      // 맞는 시트가 없으면 타입 색의 빛나는 부채꼴로 대신한다.
      ctx.globalAlpha = fade;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      wedge(fan.range * 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 레이저형 기술의 빔: '날아가는 것' 이펙트를 쏜 방향으로 이어 붙여 그린다.
   * 맞는 시트가 없으면 타입 색의 빛나는 선으로 대신한다. 끝날 때 흐려진다.
   */
  private drawBeam(beam: Beam): void {
    const { look } = beam;
    if (look.hidden) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(beam.x, beam.y);
    ctx.rotate(beam.angle);
    const fade = Math.min(1, (beam.life - beam.tick) / BEAM_FADE_TICKS);
    ctx.globalAlpha = fade;
    if (look.sheet && look.key) {
      const image = vfxImage(look.key, look.tint);
      if (image) {
        const { w, h, frames, cols } = look.sheet;
        const frame = Math.floor(beam.tick / look.tpf) % frames;
        const dw = w * look.scale;
        const dh = h * look.scale;
        // 그림 가장자리의 빈 부분 때문에 끊겨 보이지 않도록 절반씩 겹쳐 놓는다.
        const step = Math.max(8, dw / 2);
        for (let x = 0; x <= beam.length; x += step) {
          ctx.drawImage(
            image,
            (frame % cols) * w,
            Math.floor(frame / cols) * h,
            w,
            h,
            Math.round(x - dw / 2),
            Math.round(-dh / 2),
            dw,
            dh,
          );
        }
      }
    } else {
      ctx.lineCap = 'round';
      const line = (width: number, color: string, alpha: number): void => {
        ctx.globalAlpha = fade * alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(beam.length, 0);
        ctx.stroke();
      };
      line(30, look.color, 0.35);
      line(14, look.color, 1);
      line(5, '#ffffff', 1);
    }
    ctx.restore();
  }

  /**
   * 걸려 있는 상태이상의 '계속 도는 연출'.
   *
   * 개발자 모드 '상태연출' 탭에서 상태이상마다 켜고, 표시 방식을 고른다.
   * - timed: 걸린 뒤 정해진 시간(틱) 동안만 돈다. 끝나기 직전 0.5초는 서서히 흐려진다.
   * - permanent: 걸려 있는 동안(풀릴 때까지) 계속 돈다.
   *
   * 걸릴 때 한 번 나오는 이펙트(game.effects)와 같은 시트를 쓰되, 프레임을 0 부터 다시 세므로
   * 계속 돌아도 매번 같은 자리에서 시작한다.
   */
  private drawAilmentFx(p: Pokemon): void {
    if (!p.alive) return;
    // 상태이상과 혼란은 따로 걸리므로 둘 다 그린다.
    const active: Array<{ key: AilmentFxKey; elapsed: number }> = [];
    if (p.ailment) active.push({ key: p.ailment, elapsed: p.ailmentAge });
    if (p.confusionTicks > 0) active.push({ key: 'confusion', elapsed: p.confusionAge });
    for (const { key, elapsed } of active) {
      const setting = ailmentFxSetting(key);
      if (!ailmentFxActive(setting, elapsed)) continue;
      const info = AILMENT_INFO[key];
      const look = commonLook(key, info.color);
      if (look.hidden) continue;
      const ctx = this.ctx;
      ctx.save();
      // timed 연출이 끝나 가면 서서히 흐려진다 (마지막 0.5초).
      const left = setting.ticks - elapsed;
      if (setting.mode === 'timed' && left < 30) ctx.globalAlpha = Math.max(0, left / 30);
      // 잠듦·혼란은 머리 위, 나머지는 몸 중앙에 얹는다.
      const aboveHead = key === 'slp' || key === 'confusion';
      const y = aboveHead ? p.y - this.headOffsetOf(p) - 10 : p.y - 40;
      this.drawVfx(look, p.x, y, elapsed, 0);
      ctx.restore();
    }
  }

  /**
   * 포켓몬 위에 붙는 상태·랭크 줄. 이름과 HP 바는 화면 위쪽 좌/우의 배틀 HUD(ui/battleHud.ts)가 맡고,
   * 기술명은 발동 순간의 팝업(ui/battleFx.ts 의 moveCast)이 맡으므로 여기서는 그리지 않는다.
   */
  private drawFieldTags(p: Pokemon): void {
    // 머리 바로 위에 쌓는다 (예전에는 이 자리에 이름과 HP 바가 있었다).
    const y = Math.round(p.y - this.headOffsetOf(p));
    if (p.alive) this.drawStatusRow(p, y - 12);
  }

  /** 이름 윗줄: 상태이상은 색 칸으로, 랭크 변화는 "공격+2" 같은 글자로 보여 준다. */
  private drawStatusRow(p: Pokemon, top: number): void {
    const ctx = this.ctx;
    ctx.font = `bold 13px ${FONT}`;
    const gap = 5;

    const items: Array<{ text: string; color: string; boxed: boolean; width: number; alpha: number }> = [];
    // 상대를 쓰러뜨리고 다음 상대를 기다리는 중 / 교체해 들어온 직후의 경직
    if (p.standby) items.push({ text: '대기중', color: '#cfd8ea', boxed: true, width: 52, alpha: 1 });
    if (p.entryTicks > 0) {
      const alpha = p.entryTicks < 60 && Math.floor(p.entryTicks / 6) % 2 === 0 ? 0.35 : 1;
      items.push({ text: '경직', color: '#c9b8a0', boxed: true, width: 40, alpha });
    }
    const ailments = [p.ailment, p.confusionTicks > 0 ? 'confusion' : null];
    for (const ailment of ailments) {
      if (!ailment) continue;
      const info = AILMENT_INFO[ailment];
      items.push({ text: info.ko, color: info.color, boxed: true, width: 40, alpha: 1 });
    }
    if (p.guardTicks > 0 && p.guard) {
      const text = p.guard.kind === 'endure' ? '버티기' : '방어';
      items.push({ text, color: GUARD_COLOR, boxed: true, width: 46, alpha: 1 });
    }
    if (p.rootTicks > 0) {
      // 풀리기 직전 1초 동안은 깜빡인다.
      const alpha = p.rootTicks < 60 && Math.floor(p.rootTicks / 6) % 2 === 0 ? 0.35 : 1;
      // 구속기에 묶였으면(그동안 피해도 입는다) '구속', 속박형에 맞았으면 '속박'.
      const text = p.trapTicks > 0 ? '구속' : '속박';
      items.push({ text, color: BIND_COLOR, boxed: true, width: 40, alpha });
    }
    // 교체해 나가면 풀리는 것들: 멸망의노래·하품은 남은 시간(초)을 같이 적는다.
    if (p.perishTicks > 0) {
      const text = `멸망 ${leftSeconds(p.perishTicks)}`;
      items.push({ text, color: '#c9a0e8', boxed: true, width: 58, alpha: 1 });
    }
    if (p.yawnTicks > 0) {
      const text = `하품 ${leftSeconds(p.yawnTicks)}`;
      items.push({ text, color: AILMENT_INFO.slp.color, boxed: true, width: 50, alpha: 1 });
    }
    if (p.selfBlock || (p.blockedBy !== null && p.blockedBy === p.foe && p.foe.alive)) {
      items.push({ text: '교체봉쇄', color: BIND_COLOR, boxed: true, width: 62, alpha: 1 });
    }
    if (p.seededBy) items.push({ text: '씨앗', color: LINGER_COLOR, boxed: true, width: 40, alpha: 1 });
    if (p.saltLeft > 0) items.push({ text: '소금', color: '#e8e8f0', boxed: true, width: 40, alpha: 1 });
    // 대타출동·도발·앙코르: 남은 시간(초)을 같이 적는다.
    if (p.subHp > 0) {
      const text = `대타 ${Math.ceil(p.subHp)}`;
      items.push({ text, color: LINGER_COLOR, boxed: true, width: ctx.measureText(text).width + 8, alpha: 1 });
    }
    if (p.tauntTicks > 0) {
      const text = `도발 ${leftSeconds(p.tauntTicks)}`;
      items.push({ text, color: '#c9a0e8', boxed: true, width: ctx.measureText(text).width + 8, alpha: 1 });
    }
    if (p.encoreTicks > 0) {
      const text = `앙코르 ${leftSeconds(p.encoreTicks)}`;
      items.push({ text, color: '#f2c46d', boxed: true, width: ctx.measureText(text).width + 8, alpha: 1 });
    }
    // 이 쪽에 걸린 장막·순풍과 트릭룸 (지금 나와 있는 포켓몬 위에 같이 보여 준다).
    const sideField = FIELD.sides[p.side];
    for (const key of ['tailwind', 'reflect', 'lightscreen', 'safeguard'] as const) {
      if (sideField[key] <= 0) continue;
      const text = `${SIDE_FIELD_KO[key]} ${leftSeconds(sideField[key])}`;
      items.push({ text, color: '#9fc4ff', boxed: true, width: ctx.measureText(text).width + 8, alpha: 1 });
    }
    if (FIELD.trickRoom > 0) {
      const text = `트릭룸 ${leftSeconds(FIELD.trickRoom)}`;
      items.push({ text, color: '#d8a8ff', boxed: true, width: ctx.measureText(text).width + 8, alpha: 1 });
    }
    if (p.regen > 0) {
      const text = '재생';
      items.push({ text, color: LINGER_COLOR, boxed: false, width: ctx.measureText(text).width, alpha: 1 });
    }
    for (const stat of Object.keys(p.stages) as StageKey[]) {
      const stage = p.stages[stat];
      if (stage === 0) continue;
      const text = `${STAGE_LABELS[stat]}${stage > 0 ? '+' : ''}${stage}`;
      // 풀리기 직전 1초 동안은 깜빡인다.
      const timer = p.stageTimers[stat];
      const alpha = timer < 60 && Math.floor(timer / 6) % 2 === 0 ? 0.35 : 1;
      items.push({
        text,
        color: stage > 0 ? STAGE_UP_COLOR : STAGE_DOWN_COLOR,
        boxed: false,
        width: ctx.measureText(text).width,
        alpha,
      });
    }
    if (items.length === 0) return;

    const total = items.reduce((sum, item) => sum + item.width, 0) + gap * (items.length - 1);
    let x = p.x - total / 2;
    ctx.textAlign = 'center';
    for (const item of items) {
      const cx = x + item.width / 2;
      ctx.globalAlpha = item.alpha;
      if (item.boxed) {
        ctx.fillStyle = 'rgba(15, 30, 80, 0.9)';
        ctx.fillRect(x - 1, top, item.width + 2, 18);
        ctx.fillStyle = item.color;
        ctx.fillRect(x, top + 1, item.width, 16);
        ctx.fillStyle = '#10204a';
        ctx.fillText(item.text, cx, top + 14);
      } else {
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(15, 30, 80, 0.9)';
        ctx.strokeText(item.text, cx, top + 14);
        ctx.fillStyle = item.color;
        ctx.fillText(item.text, cx, top + 14);
      }
      x += item.width + gap;
    }
    ctx.globalAlpha = 1;
  }

  /**
   * 떠오르는 글자. 화면에 붙은 글자(날씨·필드 알림)와 포켓몬을 따라가는 글자(피해량 등)를 나눠 그린다.
   * 화면에 붙은 글자는 카메라 변환 밖에서 그려야 해서(그러지 않으면 확대·이동을 함께 겪는다),
   * `screen` 이 true 면 화면 고정 글자만, false 면 나머지만 그린다.
   */
  private drawFloaters(game: Game, screen: boolean): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    for (const f of game.floaters) {
      if (Boolean(f.screen) !== screen) continue;
      const t = f.age / FLOATER_TICKS;
      ctx.font = `bold ${f.size}px ${FONT}`;
      ctx.lineWidth = Math.max(3, f.size / 5);
      ctx.globalAlpha = 1 - t * t;
      ctx.strokeStyle = 'rgba(20, 20, 50, 0.9)';
      ctx.strokeText(f.text, f.x, f.y - t * 50);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - t * 50);
    }
    ctx.globalAlpha = 1;
  }

  /** 필드: 배틀장 바닥을 그 필드의 색으로 물들이고, 테두리가 천천히 숨 쉬듯 빛난다. */
  private drawTerrain(tick: number): void {
    const terrain = CLIMATE.terrain;
    if (!terrain) return;
    const ctx = this.ctx;
    const { color } = TERRAIN_INFO[terrain];
    // 필드(이동 가능 범위)는 맵마다 다르다 — 박스 그대로 물들인다.
    const field = fieldBox();
    const w = field.right - field.left;
    const h = field.bottom - field.top;
    // 끝나기 직전 2초 동안은 깜빡여서 곧 사라진다는 것을 알린다.
    const ending = CLIMATE.terrainTicks < 120 && Math.floor(CLIMATE.terrainTicks / 10) % 2 === 0;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = ending ? 0.08 : 0.17;
    ctx.fillRect(field.left, field.top, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.45 + 0.2 * Math.sin(tick / 20);
    ctx.strokeRect(field.left + 3, field.top + 3, w - 6, h - 6);
    ctx.restore();
  }

  /**
   * 설치형 기술(스텔스록·압정 등)이 깔려 있는 동안, 깔린 진영의 맵 끝에 세로로 늘어놓는다.
   * 설치기는 기술을 맞은 진영에 깔리므로 그 진영의 바깥 끝선에 붙이되, 스프라이트가 아레나 밖(배경)으로
   * 나가지 않도록 넓이의 절반만큼 안쪽으로 물린다. 여러 종류가 겹치면 안쪽으로 한 줄씩 밀어 놓는다.
   * 이펙트를 지정하지 않은 설치기는 아무것도 그리지 않는다.
   */
  private drawInstalls(game: Game): void {
    const field = fieldBox();
    const step = (field.bottom - field.top) / STATS.installSprites;
    for (const side of [0, 1] as const) {
      const set = game.hazards[side];
      let line = 0;
      for (const [id, kind] of Object.entries(HAZARD_MOVES)) {
        if (set.ticks[kind] <= 0) continue;
        const move = DATA.moves[id];
        const look = move ? moveLook(move, 'install') : null;
        if (look?.key && look.sheet) {
          // 이 진영의 바깥 끝선에 스프라이트의 바깥쪽 변을 붙이고, 겹치는 종류는 안쪽으로 한 줄씩
          const half = (look.sheet.w * look.scale) / 2;
          const edge = side === 0 ? field.left + half : field.right - half;
          const x = edge + (side === 0 ? 1 : -1) * line * INSTALL_LINE_GAP;
          for (let i = 0; i < STATS.installSprites; i++) {
            this.drawVfx(look, x, field.top + step * (i + 0.5), game.tick, 0);
          }
        }
        line++;
      }
    }
  }

  /**
   * 날씨: 화면 전체에 옅은 색을 입히고, 날씨마다 다른 알갱이를 흘려보낸다
   * (쾌청은 비스듬한 빛줄기, 비는 빗줄기, 모래바람은 옆으로 날리는 모래, 눈은 천천히 내리는 눈송이).
   * 에어록으로 효과가 꺼져 있으면 흐리게만 보인다.
   */
  private drawWeather(tick: number): void {
    const weather = CLIMATE.weather;
    if (!weather) return;
    const ctx = this.ctx;
    const { color } = WEATHER_INFO[weather];
    const ending = CLIMATE.weatherTicks < 120 && Math.floor(CLIMATE.weatherTicks / 10) % 2 === 0;
    const strength = (CLIMATE.weatherOff ? 0.35 : 1) * (ending ? 0.5 : 1);
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.globalAlpha = (weather === 'sand' ? 0.16 : 0.1) * strength;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // 알갱이의 위치는 번호와 시간으로만 정해서, 따로 기억해 둘 것이 없다.
    const spread = (i: number, step: number, size: number): number => (((i * step) % size) + size) % size;
    if (weather === 'sun') {
      ctx.globalAlpha = 0.09 * strength;
      for (let i = 0; i < 6; i++) {
        const x = spread(i * 311 + tick, 1, VIEW_W + 500) - 250;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 90, 0);
        ctx.lineTo(x - 250, VIEW_H);
        ctx.lineTo(x - 340, VIEW_H);
        ctx.closePath();
        ctx.fill();
      }
    } else if (weather === 'rain') {
      ctx.globalAlpha = 0.55 * strength;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 90; i++) {
        const x = spread(i * 173 - tick * 5, 1, VIEW_W);
        const y = spread(i * 97 + tick * 22, 1, VIEW_H);
        ctx.moveTo(x, y);
        ctx.lineTo(x - 7, y + 26);
      }
      ctx.stroke();
    } else if (weather === 'sand') {
      ctx.globalAlpha = 0.6 * strength;
      for (let i = 0; i < 110; i++) {
        const x = spread(i * 131 + tick * (9 + (i % 5)), 1, VIEW_W);
        const y = spread(i * 71 + tick * 2, 1, VIEW_H);
        ctx.fillRect(x, y, 10 + (i % 3) * 5, 3);
      }
    } else {
      ctx.globalAlpha = 0.8 * strength;
      for (let i = 0; i < 70; i++) {
        const x = spread(i * 149, 1, VIEW_W) + Math.sin((tick + i * 40) / 30) * 16;
        const y = spread(i * 83 + tick * (2 + (i % 3)), 1, VIEW_H);
        ctx.beginPath();
        ctx.arc(x, y, 3 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** 남은 시간 아래에 지금의 날씨와 필드, 그리고 각각 몇 초 남았는지를 보여 준다. */
  private drawClimateHud(): void {
    const items: Array<{ text: string; color: string }> = [];
    if (CLIMATE.weather) {
      const { ko, color } = WEATHER_INFO[CLIMATE.weather];
      const off = CLIMATE.weatherOff ? ' (무효)' : '';
      items.push({ text: `${ko} ${leftSeconds(CLIMATE.weatherTicks)}${off}`, color });
    }
    if (CLIMATE.terrain) {
      const { ko, color } = TERRAIN_INFO[CLIMATE.terrain];
      items.push({ text: `${ko} ${leftSeconds(CLIMATE.terrainTicks)}`, color });
    }
    if (items.length === 0) return;
    const ctx = this.ctx;
    ctx.font = `bold 18px ${FONT}`;
    ctx.textAlign = 'center';
    const gap = 10;
    const widths = items.map((item) => ctx.measureText(item.text).width + 22);
    let x = VIEW_W / 2 - (widths.reduce((sum, w) => sum + w, 0) + gap * (items.length - 1)) / 2;
    items.forEach((item, i) => {
      ctx.fillStyle = 'rgba(15, 30, 80, 0.85)';
      ctx.fillRect(x, 92, widths[i], 28);
      ctx.fillStyle = item.color;
      ctx.fillRect(x, 92, 5, 28);
      ctx.fillText(item.text, x + widths[i] / 2 + 2, 112);
      x += widths[i] + gap;
    });
  }

  /** 팀 줄을 보여 줄지: 어느 한쪽이라도 포켓몬이 둘 이상일 때 */
  private hasTeams(game: Game): boolean {
    return game.teams.some((team) => team.length > 1);
  }

  /**
   * 다음 포켓몬을 직접 고르는 동안의 안내. 고를 때까지 기다려 주므로 남은 시간은 띄우지 않는다
   * (쓰러졌든 기술로 나갔든, 사람이 내보낼 때까지 배틀은 멈춰 있다).
   */
  private drawReplacePrompt(game: Game): void {
    const sides = ([0, 1] as const).filter((side) => game.isChoosing(side));
    if (sides.length === 0) return;
    const ctx = this.ctx;
    ctx.font = `bold 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(15, 30, 80, 0.9)';
    sides.forEach((side, i) => {
      const text = `${SIDE_LABELS[side]}: 교체할 포켓몬을 내보내세요`;
      const y = 210 + i * 44;
      ctx.strokeText(text, VIEW_W / 2, y);
      ctx.fillStyle = SIDE_COLORS[side];
      ctx.fillText(text, VIEW_W / 2, y);
    });
  }

  private drawTimer(game: Game): void {
    const ctx = this.ctx;
    const seconds = Math.max(0, Math.ceil((game.timeLimit - game.tick) / 60));
    ctx.font = `bold 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(15, 30, 80, 0.85)';
    ctx.strokeText(String(seconds), VIEW_W / 2, 78);
    ctx.fillStyle = seconds <= 10 ? '#ffb3ab' : '#fff';
    ctx.fillText(String(seconds), VIEW_W / 2, 78);
  }

  private drawBanner(game: Game): void {
    const ctx = this.ctx;
    const alpha = Math.min(1, game.overTicks / 30);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(10, 20, 60, 0.7)';
    ctx.fillRect(0, VIEW_H / 2 - 190, VIEW_W, 120);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = `bold 56px ${FONT}`;

    let title = '무승부!';
    const side = game.winnerSide;
    if (side !== null && this.hasTeams(game)) {
      const left = game.teams[side].filter((p) => p.alive).length;
      title = `${SIDE_LABELS[side]} 승리! (남은 포켓몬 ${left}마리)`;
    } else if (side !== null) {
      // 같은 포켓몬끼리 싸웠으면 어느 쪽이 이겼는지 덧붙인다.
      const winner = game.fighters[side];
      const mirror = game.fighters.every((f) => f.entry.key === winner.entry.key);
      title = `${winner.name}${mirror ? ` (${SIDE_LABELS[side]})` : ''} 승리!`;
    }
    if (game.timeUp) title = `시간 종료 · ${title}`;
    ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 110);
    ctx.globalAlpha = 1;
  }

  private drawDebug(p: Pokemon): void {
    const ctx = this.ctx;
    ctx.lineWidth = 1.5;

    ctx.strokeStyle = 'rgba(255, 255, 0, 0.8)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, STATS.meleeRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, STATS.rangedRange, 0, Math.PI * 2);
    ctx.stroke();

    if (p.state === 'attack' && p.currentMove && isMelee(p.currentMove)) {
      const [ax, ay] = p.strikePoint();
      ctx.strokeStyle = 'rgba(255, 40, 40, 1)';
      ctx.beginPath();
      ctx.arc(ax, ay, STATS.reach, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.font = `14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000';
    const planned = p.planned !== null ? p.moves[p.planned]?.ko : '-';
    const lines = [
      `${p.state} / ${p.mode} / cd ${p.cooldown}`,
      `다음: ${planned} · ${p.moves.map((m, i) => `${m.ko}(${p.moveCooldowns[i]})`).join(' ')}`,
      // 대쉬: 남은 쿨타임(쓰는 중이면 남은 틱), 이번에 나온 뒤 쓴 횟수
      `대쉬 ${p.dashing ? `중 ${p.dashTicks}틱` : p.dashCooldown} · ${p.dashUses}회`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, p.x, p.y + 20 * SPRITE_SCALE + i * 16));
  }
}
