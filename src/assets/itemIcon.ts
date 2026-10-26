// 지닌 도구 아이콘. 그림이 있으면 이름 앞에 붙이고, 없으면 지금처럼 이름만 보여 준다.
// 그림은 자료/item/<도구 id>.png 로 넣고 npm run assets 를 돌리면 public/assets/item 으로 복사된다.
// (그림을 넣기 전에도 코드는 그대로 둔다: 없는 그림은 조용히 건너뛴다.)
import { ASSET_BASE } from './roster';
import { FENCE_ICON_PACK } from '../app/facilityItems';

/** 그림 파일 경로 (public/assets/item/<id>.png). 도구 id 는 data/items.json 의 키와 같다. */
export function itemIconUrl(id: string): string {
  // 알은 도구 그림 대신 부화장 둥지 그림을 쓴다 (자료/ui/부화장, 2026-10-24).
  if (id === 'egg') return `${ASSET_BASE}ui/hatchery/egg-in.png`;
  // 목장 울타리는 갈색 목재 울타리 그림 (2026-10-26)
  const fence = FENCE_ICON_PACK[id];
  if (fence) return `${ASSET_BASE}ui/home/fence/wood/fence_${fence}.png`;
  return `${ASSET_BASE}item/${id}.png`;
}

const images = new Map<string, HTMLImageElement>();
/** 없는 그림은 다시 요청하지 않는다 (개발 중 404 가 계속 찍히는 것을 막는다). */
const missing = new Set<string>();

/**
 * 캔버스에 그릴 도구 아이콘. 아직 불러오는 중이거나 그림이 없으면 null (그 프레임은 이름만 보인다).
 * assets/vfx.ts 의 이펙트 시트 불러오기와 같은 방식이다.
 */
export function itemIconImage(id: string): HTMLImageElement | null {
  if (missing.has(id)) return null;
  let image = images.get(id);
  if (!image) {
    image = new Image();
    image.addEventListener('error', () => {
      missing.add(id);
      images.delete(id);
    });
    image.src = itemIconUrl(id);
    images.set(id, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

/**
 * 선택 화면처럼 DOM 에 넣을 아이콘. 그림이 없으면 스스로 숨어서 자리를 차지하지 않는다 (글자만 남는다).
 * 그래서 돌려주는 요소는 그림이 있는지와 상관없이 그냥 넣으면 된다.
 */
export function itemIconEl(id: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = 'item-icon';
  img.alt = '';
  img.loading = 'lazy';
  img.addEventListener('error', () => {
    img.hidden = true;
  });
  img.src = itemIconUrl(id);
  return img;
}

/** 배틀을 시작할 때 지닌 도구를 미리 불러 둔다 (첫 프레임부터 아이콘이 보이도록). */
export function preloadItemIcons(ids: Iterable<string | null | undefined>): void {
  for (const id of ids) if (id) itemIconImage(id);
}
