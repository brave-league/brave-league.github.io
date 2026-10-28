/**
 * 게임 그림·데이터의 기준 주소. **절대 주소**로 만든다 (2026-10-21):
 * CSS 변수에 넣은 url("./assets/...") 은 그 변수를 쓰는 CSS 파일 기준으로 풀려서, 빌드본(CSS 가 assets/ 안)에서는
 * assets/assets/... 가 되어 스카이 UI 등 그림이 전부 빠졌다 (개발 서버는 CSS 가 문서에 바로 붙어 멀쩡했다).
 */
export const ASSET_BASE =
  typeof document !== 'undefined'
    ? new URL(`${import.meta.env.BASE_URL}assets/`, document.baseURI).href
    : `${import.meta.env.BASE_URL}assets/`;

/** 그림 한 벌의 모션 정보. 색(일반·이로치)과 성별(수컷·암컷)마다 따로 적는다 */
export interface ArtInfo {
  /**
   * assets/sprite 또는 assets/sprite-shiny 기준 폴더 (예: "0001/0000/0001").
   * 이로치는 일반판과 폼·색 차이 칸이 한두 단계 더 들어가 있어 일반판 경로(spritePath)를 그대로 쓸 수 없다.
   */
  sprite: string;
  /** 그 폴더에서 쓸 기절 모션 이름. 일반판과 다를 수 있다 */
  faintAnim: string | null;
  /** 그 폴더에 있는 선택 애니메이션 ('Shoot', 'Charge') */
  extraAnims: string[];
  /** 그 폴더의 초상화가 있는지 (없으면 일반 초상화를 쓴다) */
  portrait: boolean;
}

/** 이로치 스프라이트를 쓸 때의 모션 정보 (assets/sprite-shiny · portrait-shiny 기준) */
export type ShinyInfo = ArtInfo;

/** 성별에 따라 그림이 다른 포켓몬의 암컷 그림 (assets/sprite · portrait-female 기준) */
export type GenderArt = ArtInfo;

/** scripts/copy-assets.mjs 가 만드는 roster.json 의 한 항목 */
export interface RosterEntry {
  /** 고유 키. 기본 폼은 번호, 기본 모습 그림이 폼 자리에만 있으면 "번호-폼번호"(예: 대여르 0870-0000), 리전폼도 "번호-폼번호" */
  key: string;
  no: string;
  ko: string;
  en: string;
  /** data/pokemon.json·learnsets.json 의 키. 데이터에 없으면 null */
  dataId: string | null;
  /** 타입 (영문 키, data/types.json 참고) */
  types: string[];
  /** 가질 수 있는 특성 (data/abilities.json 의 키). slot: 0 = 기본, 1 = 두 번째, H = 숨겨진 특성 */
  abilities: Array<{ id: string; slot: '0' | '1' | 'H' }>;
  /** 종족값 [hp, atk, def, spa, spd, spe]. 종족값 파일에 없으면 null */
  base: number[] | null;
  /** assets/sprite 기준 폴더. 폼 스프라이트를 찾지 못했으면 null */
  spritePath: string | null;
  portrait: boolean;
  /** 이로치 스프라이트를 갖췄으면 그 정보, 없으면 null. */
  shiny: ShinyInfo | null;
  /**
   * 성별에 따라 그림이 다른 포켓몬의 암컷 그림 (없으면 null → 성별과 상관없이 기본 그림을 쓴다).
   * 수컷은 늘 기본 그림(spritePath)을 쓴다.
   */
  female: GenderArt | null;
  /** 암컷 이로치 그림 (없으면 null → 이로치 암컷은 이로치 기본 그림을 쓴다) */
  femaleShiny: GenderArt | null;
  /**
   * 성비: 알에서 암컷이 나올 확률을 8분의 몇으로 보는지. -1 = 무성, 0 = 수컷만, 8 = 암컷만.
   * scripts/fetch-gender.mjs 가 채운 성비 자료에 없으면 null (게임은 무성으로 본다).
   */
  genderRate: number | null;
  /** 출전에 필요한 스프라이트를 모두 갖췄는지 */
  available: boolean;
  /** 기절 모션으로 쓸 애니메이션 이름 */
  faintAnim: string | null;
  /** 가지고 있는 선택 애니메이션 ('Shoot', 'Charge') */
  extraAnims: string[];
}

export async function loadRoster(): Promise<RosterEntry[]> {
  const response = await fetch(`${ASSET_BASE}roster.json`);
  if (!response.ok) throw new Error('roster.json 로드 실패 (npm run assets 를 먼저 실행하세요)');
  return response.json();
}

/**
 * 이 개체가 쓸 그림 한 벌을 고른다. 색(일반·이로치)과 성별(수컷·암컷)마다 그림이 따로 있을 수 있어서
 * 있는 것 중 가장 알맞은 것을 쓴다 — 암컷 그림이 없으면 수컷과 같은 기본 그림을 쓴다 (원작에서 암수
 * 그림이 같은 포켓몬과 같다). 자료에 성별 그림이 있는 포켓몬은 61마리다 (피카츄·화염레오 등).
 * @param female 암컷인지 (수컷·무성은 기본 그림을 쓴다)
 * @returns info 게임이 읽을 모션 구성, root 게임이 읽을 자리 ('sprite' 또는 'sprite-shiny')
 */
export function artOf(
  entry: RosterEntry,
  shiny: boolean,
  female: boolean,
): { info: ArtInfo; root: 'sprite' | 'sprite-shiny' } {
  // 이로치 암컷 그림이 없으면 일반 색 암컷 그림을 쓴다 (색보다 성별 그림을 먼저 본다).
  if (female && shiny && entry.femaleShiny) return { info: entry.femaleShiny, root: 'sprite-shiny' };
  if (female && entry.female) return { info: entry.female, root: 'sprite' };
  if (shiny && entry.shiny) return { info: entry.shiny, root: 'sprite-shiny' };
  return {
    info: {
      sprite: entry.spritePath ?? '',
      faintAnim: entry.faintAnim,
      extraAnims: entry.extraAnims,
      portrait: entry.portrait,
    },
    root: 'sprite',
  };
}

/** 메가스톤 하나로 메가진화했을 때의 모습. scripts/copy-assets.mjs 가 만드는 data/mega.json 의 한 항목 */
export interface MegaForm {
  /** 메가진화 전 포켓몬의 roster 키 (예: 리자몽은 "0006") */
  fromKey: string;
  /** 메가진화한 모습. roster.json 의 한 항목과 같은 꼴이라 스프라이트·종족값을 그대로 쓴다 */
  form: RosterEntry;
}

/**
 * 메가스톤 id -> 메가진화한 모습. 스톤 92개 중 이 게임에 그 모습(스프라이트)이 있는 것만 들어 있다.
 * (npm run assets 를 아직 안 돌렸으면 빈 값으로 두고 메가진화 없이 돈다.)
 */
export async function loadMegaForms(): Promise<Record<string, MegaForm>> {
  const response = await fetch(`${ASSET_BASE}data/mega.json`);
  if (!response.ok) return {};
  return response.json();
}

/**
 * 폼 체인지 모습 (2026-10-28, data/forms.json): 원래 모습 key → [{ id, items, form }]. src/game/forms.ts 가 쓴다.
 * 없으면(아직 npm run assets 전) 빈 값 — 폼 체인지 없이 돈다.
 */
export async function loadFormChanges(): Promise<Record<string, Array<{ id: string; items: string[] | null; form: RosterEntry }>>> {
  const response = await fetch(`${ASSET_BASE}data/forms.json`).catch(() => null);
  if (!response?.ok) return {};
  return response.json();
}

/**
 * 포켓몬(과 이로치 여부, 성별)의 초상화 주소.
 * 그 조합의 초상화가 없으면 있는 것 중 가장 가까운 것을 쓴다 (암컷 이로치 → 암컷 → 이로치 → 기본).
 */
export function portraitUrl(entry: RosterEntry, shiny = false, female = false): string {
  if (female) {
    if (shiny && entry.femaleShiny?.portrait) return `${ASSET_BASE}portrait-shiny-female/${entry.key}.png`;
    if (entry.female?.portrait) return `${ASSET_BASE}portrait-female/${entry.key}.png`;
  }
  if (shiny && entry.shiny?.portrait) return `${ASSET_BASE}portrait-shiny/${entry.key}.png`;
  // 폼 초상화가 없으면 기본 모습(번호) 초상화로 (2026-10-22: 리그 설정의 폼이 인게임에서 깨지던 문제)
  return `${ASSET_BASE}portrait/${entry.portrait ? entry.key : entry.no}.png`;
}
