// 화면 (배경 이미지 원본 크기와 동일)
export const VIEW_W = 1536;
export const VIEW_H = 1024;

/**
 * 기본 맵(배틀장)의 크기. 실제 맵 크기는 지도 그림에서 온다(maps.json) — 맵마다 다를 수 있고,
 * 게임은 지금 배틀하는 맵의 크기를 `src/game/maps.ts` 의 `currentMap()` 으로 읽는다.
 * 이 값은 (1) 맵 목록을 읽기 전에 쓰는 기본 맵의 크기이고, (2) 아래 `DEFAULT_FIELD` 의 기준 크기다.
 *
 * 필드 안 어느 자리를 가리키는 좌표(스폰 자리, 발사체를 지울 기준)는 맵 크기로 잡는다.
 * 카메라가 맵을 확대해 비추면 화면에 보이는 것은 맵의 일부일 뿐이라서, 화면 크기를 필드 좌표로 쓰면
 * 카메라 배율에 따라 뜻이 달라져 버린다.
 */
export const WORLD_W = 1536;
export const WORLD_H = 1024;

// 스프라이트 정수 확대 배율
export const SPRITE_SCALE = 3;

// 로직 틱 (AnimData 의 Duration 단위와 동일한 1/60초)
export const TICK_MS = 1000 / 60;

/**
 * 이동 가능 영역의 기본값 (배경의 안쪽 흰 라인 기준, 스프라이트 크기만큼 여유를 둠).
 * 맵마다의 실제 값은 `scripts/map-settings.json` 에 있고, 게임은 `src/game/maps.ts` 의
 * `fieldBox()` 로 지금 맵의 박스를 읽는다 (박스 밖은 벽이다).
 * 이 값은 (1) 맵 설정이 없는 맵을 구울 때 `scripts/copy-assets.mjs` 가 그림 크기에 맞춰 늘려 쓰고,
 * (2) 맵 목록을 읽기 전에 쓰는 기본 맵이 그대로 쓴다.
 */
export const DEFAULT_FIELD = { left: 110, top: 95, right: 1426, bottom: 925 };

/**
 * 배틀 카메라 (`src/render/camera.ts`). 화면에 보이는 범위를 정하는 값들이라
 * 눈으로 보고 맞추는 손잡이다 (그림을 보며 조정할 것).
 */
export const CAMERA = {
  /**
   * 가까이 붙어 있을 때 보여 줄 맵 세로 비율 (0.7 = 맵 높이의 70%만 보이게 = 1.43배 확대).
   * 맵마다 다르게 둘 수 있다 — 그때는 맵 설정의 `viewFraction` 이 쓰이고(개발자 모드 '맵' 탭에서
   * 미리보기를 보며 정한다), 이 값은 설정이 없는 맵의 기본값이 된다.
   */
  viewFraction: 0.7,
  /**
   * 두 포켓몬의 중점보다 이만큼 위를 비춘다. 머리 위로 뜨는 이름표·글자와 화면 아래 기술 패널을
   * 감안해 위쪽에 여유를 조금 더 주는 값이다 (기술시연 창의 DEMO_CAMERA_LIFT 와 같은 값).
   */
  lookUp: 62,
  /** 두 포켓몬의 중점을 따라가는 정도 (프레임 비율. 1이면 그 자리로 즉시 붙는다) */
  follow: 0.14,
  /** 줌을 바꾸는 정도. 따라가는 것보다 느리게 둬서 줌이 출렁이지 않게 한다 */
  zoomFollow: 0.06,
  /**
   * 둘 다 화면에 남겨 두려고 화면 가장자리에서 띄워 둘 거리 (캔버스 px, 가로·세로).
   * 둘이 이만큼 벌어지면 카메라가 물러나기 시작해, 아무리 멀어져도 맵 전체(배율 1)까지 물러난다.
   */
  padX: 150,
  padY: 150,
} as const;

/**
 * 화면 아래의 기술 패널 (ui/movePanel.ts). 값은 캔버스 px(VIEW 1536×1024)이고, 무대에서는 0.703 을 곱해 쓴다.
 * 기술 버튼(브레이브 UI 알약) 4개를 2×2 로 쌓아, 왼쪽 팀은 왼쪽 끝 쪽·오른쪽 팀은 오른쪽 끝 쪽에 둔다.
 * 배틀 화면의 메가진화 아이콘(index.html 의 .mega-evo)도 이 자리를 기준으로 놓는다.
 */
export const PANEL_SLOTS = 4;
/** 한 줄에 놓는 기술 버튼 수 (2 → 2×2) */
export const PANEL_COLS = 2;
/** 칸 가로 (사용자 요청으로 164 → 230: 기술명 칸을 넓혀 긴 이름도 큰 글자로. 그림은 가운데만 늘린다) */
export const PANEL_BOX_W = 230;
export const PANEL_BOX_H = 42;
export const PANEL_GAP = 6;
/** 화면 좌우 끝에서 떨어진 거리 (사용자 요청으로 60 → 20: 양 끝에 더 붙인다) */
export const PANEL_MARGIN = 20;
/** 화면 아래끝에서 패널 아래끝까지 */
export const PANEL_BOTTOM = 20;

// 피격
export const HURT_TICKS = 20;
export const INVULN_TICKS = 32;
export const KNOCKBACK_SPEED = 7;
export const KNOCKBACK_DECAY = 0.86;

// AI
// 후퇴할 때는 추격할 때보다 느리게 움직여서, 쫓는 쪽이 따라잡을 수 있게 한다.
export const RETREAT_SPEED_SCALE = 0.8;
export const WALL_MARGIN = 130;
export const STRAFE_FLIP_MIN = 40;
export const STRAFE_FLIP_MAX = 120;
/**
 * 벽에 가까워졌을 때 안쪽으로 미는 세기. 너무 크면 뒤로 물러나려는 힘을 이겨서
 * 벽에 붙은 채 상대 쪽으로 밀려 들어가고, 너무 작으면 벽에 몸을 붙이고 서 있게 된다.
 */
export const WALL_PUSH = 0.9;
/**
 * 물러나려는 방향으로 벽까지 이만큼밖에 안 남았으면(px) 뒤로 가려는 힘을 줄이고
 * 벽을 따라 도는 쪽으로 바꾼다. 벽에 붙어 서서 화면 밖을 향해 걷는 것을 막는다.
 */
export const RETREAT_ROOM = 130;
/** 물러날 공간이 거의 없어도 이 비율만큼은 남겨서, 거리 유지 감각을 잃지 않게 한다 */
export const RETREAT_FLOOR = 0.3;
/** 벽에서 이만큼 안쪽까지 붙었으면(px) 벽 밖으로 나가는 성분을 아예 지운다 (벽 타기) */
export const WALL_PIN = 8;
/**
 * 옆걸음 방향이 벽 쪽으로 밀린 상태가 이만큼 이어져야 반대로 돈다 (틱).
 * 매 틱 뒤집으면 제자리에서 떨기만 해서, 코너에 몰리면 아무 데도 못 간다.
 */
export const WALL_FLIP_SUSTAIN = 8;
/** 한 번 옆걸음 방향을 뒤집고 나면 이만큼은 유지한다 (틱) */
export const WALL_FLIP_HOLD = 45;
/** 코너에서 벽을 따라 돌아 나갈 방향을 정하면 이만큼은 유지한다 (틱) */
export const CORNER_TURN_TICKS = 60;
/** 벽에 눌렸을 때의 옆걸음 비중 (평소에는 0.7) */
export const PRESSED_STRAFE = 1;

// 승패가 난 뒤 배너를 보여 주고 선택 화면으로 돌아가기까지의 틱
export const BANNER_TICKS = 210;
