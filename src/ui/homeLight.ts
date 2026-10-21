// 목장 지도의 때별 조명 (황혼·밤). CSS filter 의 hue-rotate 는 색을 돌려 버려(밤에 풀이 보라, 파이리가 청록)
// 쓰지 않는다. 대신 SVG feColorMatrix 로 '채도를 조금 빼고 → 채널별로 곱하기'를 한다:
//   결과 = 곱(R,G,B) × 채도(s) 행렬 × 원래 색 — 색상은 그대로 두고 어둡게·물들인다 (multiply 와 같은 효과).
// 필터는 루트 안에 숨긴 <svg> 에 만들어 두고, CSS(devHomeScreen.css '때별 조명')가 url(#home-light-<이름>) 으로 건다.

interface LightTone {
  /** 채널별 곱 (0~1, 1 이면 그대로) */
  mul: [number, number, number];
  /** 채도 (1 그대로, 0 흑백) */
  sat: number;
}

/**
 * 때별 조명. 2026-10-20 후보 비교(검증기록/probe/game-time-light-candidates.png)에서
 * 황혼 = C 보랏빛 저녁, 밤 = A 밝은 달밤을 골랐다.
 */
export const HOME_LIGHT_TONES: Record<string, LightTone> = {
  dusk: { mul: [0.92, 0.7, 0.8], sat: 0.85 },
  night: { mul: [0.55, 0.65, 0.95], sat: 0.75 },
};

/** 채도 행렬에 채널 곱을 얹은 feColorMatrix values (4×5) */
function matrixValues({ mul, sat }: LightTone): string {
  const lum = [0.2126, 0.7152, 0.0722];
  const rows: number[][] = [0, 1, 2].map((row) => {
    const values = lum.map((weight, col) => (weight * (1 - sat) + (row === col ? sat : 0)) * mul[row]);
    return [...values, 0, 0];
  });
  rows.push([0, 0, 0, 1, 0]);
  return rows.map((row) => row.map((value) => Number(value.toFixed(4))).join(' ')).join('  ');
}

/** 루트에 조명 필터 정의(<svg>)를 붙인다. 한 번만 부른다. */
export function mountHomeLightFilters(root: HTMLElement): void {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'home-light-defs');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  const defs = document.createElementNS(ns, 'defs');
  for (const [name, tone] of Object.entries(HOME_LIGHT_TONES)) {
    const filter = document.createElementNS(ns, 'filter');
    filter.setAttribute('id', `home-light-${name}`);
    // 색 계산은 sRGB 그대로 (기본 linearRGB 면 어두운 쪽이 더 떠 보인다)
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    const matrix = document.createElementNS(ns, 'feColorMatrix');
    matrix.setAttribute('type', 'matrix');
    matrix.setAttribute('values', matrixValues(tone));
    filter.append(matrix);
    defs.append(filter);
  }
  svg.append(defs);
  root.append(svg);
}
