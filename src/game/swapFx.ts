/**
 * 포켓몬 교체 연출(볼에서 나오기 = 방출, 볼로 들어가기 = 회수)의 시간표.
 *
 * 자료/ui/pokemon_release_recall_fx 의 ball-effects.mjs(화면 좌표용 샘플러)와 animation.json 을
 * 이 게임에 맞춰 옮긴 것이다 — 게임의 로직은 60Hz 틱으로 돌므로 시간을 전부 틱으로 세고,
 * 좌표는 화면 픽셀이 아니라 **월드 좌표**로 다룬다(카메라가 확대해 비추기 때문).
 *
 * 여기에는 그리기 코드가 없다. 매 틱 sampleSwap 만 불러 몸의 자리·배율·색을 읽어 그린다
 * (render/renderer.ts). 트레이너는 만들지 않고, 볼·레이저는 늘 화면 밖에서 나온다.
 */
import { TICK_MS } from '../config';

export type SwapKind = 'release' | 'recall';

/** 원본 자료의 시간표 (ms). 시트는 96×96 칸 24개를 50ms 씩 한 번만 재생한다. */
const RELEASE_FLIGHT_MS = 300;
const RELEASE_TOTAL_MS = 1500;
const RECALL_TOTAL_MS = 1200;
/** 나올 때의 흰/청록 섬광, 들어갈 때의 붉은 빛 */
const RELEASE_TINT = '#e6ffff';
const RECALL_TINT = '#ff526d';

/** 연출 한 번의 길이(틱). 이만큼 지나면 Game 이 p.swap 을 지운다. */
const RELEASE_TICKS = Math.round(RELEASE_TOTAL_MS / TICK_MS); // 90
const RECALL_TICKS = Math.round(RECALL_TOTAL_MS / TICK_MS); // 72

/** 그 연출이 몇 틱 동안 흐르는지 (방출 90틱 = 1.5초, 회수 72틱 = 1.2초) */
export function swapTicks(kind: SwapKind): number {
  return kind === 'release' ? RELEASE_TICKS : RECALL_TICKS;
}

/**
 * 앞 연출이 끝나기를 기다리는 동안 그릴 값 (교체는 회수 → 방출 순서라, 볼로 들어가는 것이 다 끝난 뒤에야
 * 들어오는 쪽이 나온다). 기다리는 동안 그 포켓몬은 필드에 없는 셈이라 몸도 링도 그림자도 없고,
 * 볼·레이저·오라도 아직 없다. 자리(x·y)는 몸을 그리지 않으므로 쓰이지 않는다.
 */
export function waitingSample(kind: SwapKind): SwapSample {
  return {
    kind,
    done: false,
    frame: -1,
    pokemon: {
      visible: false,
      x: 0,
      y: 0,
      scale: 1,
      alpha: 0,
      tint: kind === 'release' ? RELEASE_TINT : RECALL_TINT,
      tintMix: 0,
    },
    ball: null,
    beam: null,
    aura: null,
  };
}

/**
 * 효과 그림(96px 칸)의 배율. 포켓몬이 크면 볼·섬광도 그만큼 커진다.
 * 아주 작은 포켓몬과 아주 큰 포켓몬에서 연출이 지나치게 작아지거나 커지지 않게 묶어 둔다.
 */
export function swapEffectScale(bodyHeight: number): number {
  return Math.max(0.75, Math.min(2.5, bodyHeight / 96));
}

/**
 * 지금 화면에 보이는 세계의 사각형 (월드 좌표). 볼과 레이저는 이 사각형의 가장자리 밖에서 나온다
 * (화면 가장자리 중앙을 정확히 통과하게 하려고 사각형 밖 32px 을 쓴다).
 */
export interface ViewBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** 연출을 계산하는 데 필요한 값 (전부 월드 좌표) */
export interface SwapOptions {
  /** 발밑 = 포켓몬 그림의 아랫변 가운데 */
  footX: number;
  footY: number;
  /** 화면에 그려지는 포켓몬의 키 (px) */
  bodyHeight: number;
  /** 지금 화면에 보이는 세계 사각형 */
  view: ViewBox;
  /** 0 = 왼쪽(화면 왼쪽 밖에서 나온다), 1 = 오른쪽 (아군/적군의 기본값을 그대로 쓴다) */
  side: 0 | 1;
  /** 효과 그림의 배율 (swapEffectScale) */
  scale: number;
}

/** 이번 틱에 그릴 것들. 자리만 알려 주고 그리는 일은 renderer 가 한다. */
export interface SwapSample {
  kind: SwapKind;
  /** 연출이 다 끝났는지 (끝난 틱에는 아무것도 그리지 않는다) */
  done: boolean;
  /** 방출 시트에서 그릴 칸 (0~23). 아직 시트를 쓸 때가 아니면 -1 */
  frame: number;
  /** 포켓몬 몸: 그릴 곳(한가운데)과 배율·투명도·틴트 */
  pokemon: {
    visible: boolean;
    x: number;
    y: number;
    scale: number;
    alpha: number;
    tint: string;
    tintMix: number;
  };
  /** 방출 시작에 날아가는 볼 (그때가 아니면 null) */
  ball: { x: number; y: number; angle: number } | null;
  /** 회수의 레이저: 화면 밖에서 몸까지 (없으면 null) */
  beam: { fromX: number; fromY: number; toX: number; toY: number; alpha: number; thickness: number } | null;
  /** 회수의 붉은 오라: 몸이 오므라들며 화면 밖으로 빨려 가는 자리 (없으면 null) */
  aura: { x: number; y: number; scale: number; frame: number } | null;
}

/** 값을 0~1 로 묶는다 */
function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** 0~1 을 부드럽게 오가게 한다 (시작·끝에서 느리게) */
function smooth(value: number): number {
  const x = clamp01(value);
  return x * x * (3 - 2 * x);
}

function mix(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/**
 * 이번 틱에 그릴 것들을 계산한다 (원본 ball-effects.mjs 의 sampleEffect 를 틱·월드 좌표로 옮긴 것).
 *
 * 방출: 볼이 화면 밖에서 발밑으로 날아가고(0~300ms), 그동안 포켓몬은 없다. 볼이 열리면 시트가
 *       한 번 재생되면서 포켓몬이 0.12배에서 원래 크기로 커지고(600~950ms) 흰/청록 섬광이 걷힌다(750~1000ms).
 * 회수: 화면 밖에서 흰 코어를 가진 붉은 레이저가 몸에 닿고(0~100ms), 몸이 붉게 물들어(100~250ms)
 *       몸통을 중심으로 오므라들어(250~650ms) 사라진 뒤, 남은 빛이 레이저를 따라 화면 밖으로 빨려 간다(650~900ms).
 */
export function sampleSwap(kind: SwapKind, tick: number, options: SwapOptions): SwapSample {
  const { footX, footY, bodyHeight, view, side, scale } = options;
  const ms = Math.max(0, tick) * TICK_MS;
  const totalMs = kind === 'release' ? RELEASE_TOTAL_MS : RECALL_TOTAL_MS;
  // 몸통 한가운데와, 화면 밖에서 나오는 자리(가장자리 중앙)
  const body = { x: footX, y: footY - bodyHeight / 2 };
  const source = { x: side === 0 ? view.left : view.right, y: (view.top + view.bottom) / 2 };
  const dx = body.x - source.x;
  const dy = body.y - source.y;
  const length = Math.hypot(dx, dy) || 1;
  // 나가는 자리는 같은 직선 위 화면 밖 32px 이다 (레이저가 가장자리를 정확히 통과한다).
  const outside = { x: source.x - (dx / length) * 32, y: source.y - (dy / length) * 32 };

  const sample: SwapSample = {
    kind,
    done: ms >= totalMs,
    frame: -1,
    pokemon: {
      visible: true,
      x: body.x,
      y: body.y,
      scale: 1,
      alpha: 1,
      tint: kind === 'release' ? RELEASE_TINT : RECALL_TINT,
      tintMix: 0,
    },
    ball: null,
    beam: null,
    aura: null,
  };
  if (sample.done) {
    // 끝난 뒤: 방출은 포켓몬이 그대로 서 있고, 회수는 숨긴 채로 남는다.
    sample.pokemon.visible = kind === 'release';
    return sample;
  }

  if (kind === 'release') {
    if (ms < RELEASE_FLIGHT_MS) {
      // 볼이 포물선을 그리며 날아간다. 좌우에 따라 도는 방향이 반대다.
      const u = ms / RELEASE_FLIGHT_MS;
      sample.pokemon.visible = false;
      sample.pokemon.alpha = 0;
      sample.ball = {
        x: mix(outside.x, footX, u),
        y: mix(outside.y, footY, u) - Math.sin(Math.PI * u) * 56 * scale,
        angle: (side === 0 ? 1 : -1) * u * Math.PI * 2,
      };
      return sample;
    }
    // 볼이 열린 뒤: 시트를 한 번만 재생한다 (50ms 짜리 24칸 = 1200ms).
    sample.frame = Math.min(23, Math.floor((ms - RELEASE_FLIGHT_MS) / 50));
    const grow = smooth((ms - 600) / 350);
    const appear = smooth((ms - 600) / 150);
    sample.pokemon.visible = ms >= 600;
    sample.pokemon.alpha = ms < 600 ? 0 : appear;
    sample.pokemon.scale = mix(0.12, 1, grow);
    sample.pokemon.tintMix = ms <= 750 ? 1 : 1 - smooth((ms - 750) / 250);
    // 발밑은 그대로 두고 커진다 (작은 몸이 땅에서 자라나는 것처럼 보인다).
    sample.pokemon.y = footY - (bodyHeight * sample.pokemon.scale) / 2;
    return sample;
  }

  // 회수
  const shrink = smooth((ms - 250) / 400); // 250~650ms: 몸이 오므라든다
  const travel = smooth((ms - 650) / 250); // 650~900ms: 남은 빛이 화면 밖으로 간다
  const point = { x: mix(body.x, outside.x, travel), y: mix(body.y, outside.y, travel) };
  sample.pokemon.visible = ms < 650;
  sample.pokemon.alpha = 1 - smooth((ms - 550) / 100);
  sample.pokemon.scale = 1 - 0.94 * shrink;
  sample.pokemon.tintMix = smooth((ms - 100) / 150);
  sample.pokemon.x = point.x;
  sample.pokemon.y = point.y;
  const arrival = clamp01(ms / 100);
  sample.beam = {
    fromX: source.x,
    fromY: source.y,
    toX: mix(source.x, point.x, arrival),
    toY: mix(source.y, point.y, arrival),
    alpha: 1 - smooth((ms - 900) / 150),
    thickness: 5 * scale,
  };
  // 오라는 몸이 사라진 뒤에도 남아 같이 빨려 간다. 몸을 감쌀 만한 크기로 그린다.
  // 시트는 이 연출이 시작된 때부터 50ms 씩 흐르므로, 오라의 칸도 같은 시간으로 센다.
  if (ms >= 100 && ms < 900) {
    sample.aura = {
      x: point.x,
      y: point.y,
      scale: Math.max(0.6, bodyHeight / 96) * 1.25,
      frame: Math.min(23, Math.floor(ms / 50)),
    };
  }
  return sample;
}

