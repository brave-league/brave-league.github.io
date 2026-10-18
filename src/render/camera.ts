// 배틀 화면의 카메라. 두 포켓몬을 함께 비추면서 가까우면 확대하고, 멀어지면 물러난다.
// 배율과 창 크기, 창이 머물 수 있는 범위는 모두 '지금 맵'의 값(크기·viewFraction)에서 나온다.
import { CAMERA, TICK_MS, VIEW_H, VIEW_W } from '../config';
import { currentMap } from '../game/maps';
import type { Game } from '../game/game';
import type { Pokemon } from '../game/pokemon';

/**
 * 화면 가운데에 놓을 월드 좌표와 확대 배율. 없으면 맵 전체를 그린다.
 * (기술시연 창처럼 고정된 카메라를 쓰는 곳은 이 꼴의 값을 그냥 넘기면 된다.)
 */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
  /** 개발용 자동 줌아웃 스위치. 개발용 표시(F1)에만 쓴다. 없는 카메라는 켜진 것으로 본다. */
  autoZoomOut?: boolean;
}

/**
 * 맵 전체가 화면에 꼭 들어오는 배율. 이보다 작아지면 맵 바깥(빈 곳)이 보인다.
 * 화면이 맵보다 크면(작은 시연 창 등) 1보다 작아진다.
 */
function fitZoom(): number {
  const map = currentMap();
  return Math.min(VIEW_W / map.width, VIEW_H / map.height);
}

/**
 * 붙어 있을 때의 배율: 맵 세로의 `viewFraction` 만큼만 보이도록 당긴다 (맵마다 다르다).
 * 값이 1보다 크므로(=화면 밖으로 나가므로) 맵 끝에서는 화면이 맵 안에 머물도록 자리를 clamp 한다.
 */
function nearZoom(): number {
  const map = currentMap();
  return VIEW_H / (map.height * map.viewFraction);
}

function clamp(value: number, low: number, high: number): number {
  return value < low ? low : value > high ? high : value;
}

/** 프레임 사이의 시간이 아무리 길어도(탭을 벗어났다 돌아온 경우) 이만큼까지만 본다 (ms) */
const MAX_DT = 100;

/**
 * 프레임 비율로 적어 둔 이징 값을, 이번 프레임의 실제 시간에 맞게 바꾼다.
 * (`rate` 가 0.14 라면 1/60초 한 프레임에 남은 거리의 14% 를 간다는 뜻이라,
 *  주사율이 달라도 같은 시간에 같은 만큼 움직이게 한다.)
 */
function ease(rate: number, dtMs: number): number {
  return 1 - Math.pow(1 - rate, Math.min(dtMs, MAX_DT) / TICK_MS);
}

/**
 * 배틀 카메라. 두 포켓몬의 중점을 비추면서,
 * - 붙어 있으면 맵 세로의 `viewFraction`(기본 맵은 70% = 1.43배)로 확대하고 (배경 그림이 화면에서 1픽셀 = 1픽셀이 된다)
 * - 벌어지면 둘 다 화면에 남을 때까지 물러나며 (자동 줌아웃),
 * - 아무리 멀어져도 맵 전체(맵이 화면에 꼭 들어오는 배율)보다 더 멀리는 못 간다.
 *
 * 배율과 맵 크기는 '지금 맵'에서 나오므로, 맵을 바꾸면(맵마다 크기·viewFraction 이 다르다)
 * 다음 프레임에 그 맵 기준으로 다시 잡힌다 (배틀 시작·R 다시 시작에는 snap 으로 곧바로 맞춘다).
 *
 * 배율이 맵 전체 배율 밑으로 내려가지 않고 화면이 늘 맵 안에 머무므로, 자동 줌아웃이 켜져 있는 한
 * 두 포켓몬이 화면 밖으로 나가는 일은 없다 (가장자리 표시를 그릴 일도 없다).
 *
 * 자리를 잡는 순서가 중요하다: 먼저 이번 프레임의 배율을 정하고, **그 배율로 보이는 창 크기로**
 * 중점을 clamp 한다. 순서를 뒤집으면(자리를 먼저 clamp 하고 배율을 나중에 줄이면) 줌아웃하는
 * 동안 창이 맵 밖으로 나가 화면 가장자리에 빈 곳이 잠깐 보인다.
 *
 * 배율과 창 크기는 배틀 캔버스(VIEW_*)를 기준으로 센다. 기술시연 창처럼 캔버스 크기가 다른 곳은
 * 자기 카메라 값을 만들어 넘기므로(`ui/moveDemo.ts`) 이 클래스를 쓰지 않는다.
 */
export class BattleCamera implements Camera {
  x = currentMap().width / 2;
  y = currentMap().height / 2;
  zoom = nearZoom();
  /**
   * 개발용(F3): 자동 줌아웃을 끄고 늘 확대한 채로 둔다. 끄면 둘이 멀어질 때
   * 남는 쪽만 보이게 되므로, 화면 밖으로 나간 포켓몬을 화면 가장자리 화살표로 알린다
   * (renderer.drawOffscreenMarks). 배포본에는 F3 이 없어 늘 켜져 있다.
   */
  autoZoomOut = true;

  /** 지금 보이는 창의 크기 (월드 px). 개발용 표시에 쓴다. */
  get visibleW(): number {
    return VIEW_W / this.zoom;
  }

  get visibleH(): number {
    return VIEW_H / this.zoom;
  }

  /**
   * 이징 없이 곧바로 두 포켓몬을 담는다 (배틀 시작·다시 시작 때).
   * 시작 자리에서 천천히 밀려 들어오는 것보다, 처음부터 제자리에 있는 편이 낫다.
   */
  snap(game: Game): void {
    const aim = this.aim(game);
    this.x = aim.x;
    this.y = aim.y;
    this.zoom = aim.zoom;
    this.settle();
  }

  /**
   * 매 프레임. @param dtMs 지난 프레임에서 흐른 시간(ms)
   * @returns 이번 프레임에 쓸 카메라 (그대로 렌더러에 넘긴다)
   */
  update(game: Game, dtMs: number): Camera {
    const aim = this.aim(game);
    // 배율을 먼저 정해 두고, 그 배율의 창 안으로 중점을 당겨 온다 (클래스 주석 참고).
    this.zoom += (aim.zoom - this.zoom) * ease(CAMERA.zoomFollow, dtMs);
    this.x += (aim.x - this.x) * ease(CAMERA.follow, dtMs);
    this.y += (aim.y - this.y) * ease(CAMERA.follow, dtMs);
    this.settle();
    return this;
  }

  /** 화면이 맵 밖으로 나가지 않게 자리를 잡고, 배율도 맵 전체~확대 사이로 묶는다. */
  private settle(): void {
    const map = currentMap();
    this.zoom = clamp(this.zoom, fitZoom(), nearZoom());
    this.x = clamp(this.x, this.visibleW / 2, map.width - this.visibleW / 2);
    this.y = clamp(this.y, this.visibleH / 2, map.height - this.visibleH / 2);
  }

  /** 이번 프레임에 가고 싶은 자리와 배율. */
  private aim(game: Game): Camera {
    const [left, right] = game.fighters;
    return {
      // 둘의 한가운데를 비춘다 (어느 한쪽으로 쏠리지 않게).
      x: (left.x + right.x) / 2,
      // 머리 위로 뜨는 이름표·글자가 잘리지 않도록 조금 위를 비춘다.
      y: (left.y + right.y) / 2 - CAMERA.lookUp,
      zoom: this.autoZoomOut ? this.zoomFor(left, right) : nearZoom(),
    };
  }

  /**
   * 둘 다 화면에 남는 가장 큰 배율. 붙어 있으면 확대한 그대로(1.43배)를 돌려준다.
   *
   * `padX`·`padY` 는 캔버스 픽셀이라, 벌어진 거리에 배율을 곱한 값이
   * "화면 폭 - 양쪽 여백" 안에 들어와야 한다: `|dx| * zoom + 2 * padX <= VIEW_W`.
   */
  private zoomFor(left: Pokemon, right: Pokemon): number {
    const dx = Math.abs(left.x - right.x);
    const dy = Math.abs(left.y - right.y);
    // 둘이 겹쳐 있으면(dx=0) 가로는 아무것도 막지 않는다 (0으로 나누지 않게 1로 본다).
    const fitX = (VIEW_W - 2 * CAMERA.padX) / Math.max(dx, 1);
    const fitY = (VIEW_H - 2 * CAMERA.padY) / Math.max(dy, 1);
    return Math.min(nearZoom(), fitX, fitY);
  }
}
