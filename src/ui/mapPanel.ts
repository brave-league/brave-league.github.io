// 개발자 모드의 '맵' 탭: 맵을 고르고, 게임에 보이는 이름을 정하고, 이동 가능 범위(벽)를 박스로 잡고,
// 카메라 기본 배율을 본다.
//
//   왼쪽 캔버스   = 맵 전체 보기. 박스를 끌어 늘리면 그만큼이 걸어 다닐 수 있는 범위가 된다
//                   (박스 밖은 붉게 덮어 못 가는 곳임을 보여 준다).
//   오른쪽 캔버스 = 배틀 화면 미리보기. 이 맵에서 배틀을 시작했을 때 카메라가 비추는 화면 그대로를
//                   (배경 그림 + 시작 자리) 실제 배틀 렌더러로 그린다.
//
// 바꾼 값은 scripts/map-settings.json 에 저장되고, 게임이 읽는 public/assets/map/maps.json 도 같이
// 갱신된다 (vite.config.ts 의 /__dev/map-settings). 값은 게임이 쓰는 맵 객체를 그대로 고치므로
// 다음 배틀(또는 R 다시 시작)부터 바로 반영된다.
import { CAMERA } from '../config';
import { START_GAP } from '../game/game';
import { currentMap, mapImageUrl, mapList, type MapDef, type MapField } from '../game/maps';
import { Renderer } from '../render/renderer';
import { el } from './dom';

const SAVE_URL = '/__dev/map-settings';
const SAVE_DELAY_MS = 400;
/** 미리보기 캔버스의 논리 크기. 화면이 좁으면 css 로 줄여 보여 주고, 좌표는 사각형에서 되돌려 센다 */
const VIEW_W = 560;
const VIEW_H = 372;
/** 이동 범위 박스의 최소 크기 (px). 이보다 작으면 서로 지나갈 자리가 없다 */
const MIN_SIZE = 240;
/** 박스를 잡을 수 있는 자리: 모서리 정사각형의 반지름과 변 띠의 너비 (캔버스 px) */
const HANDLE_RADIUS = 9;
const EDGE_BAND = 8;
/** 확대 비율(맵 세로의 몇 할을 보여 줄지)의 범위. 서버(vite.config.ts)도 같은 범위로 막는다 */
const VIEW_FRACTION_MIN = 0.3;
const VIEW_FRACTION_MAX = 1;
/** 게임에 보이는 이름의 최대 글자 수. 서버(vite.config.ts)도 같은 값으로 막는다 */
const NAME_MAX = 24;
/** 왼쪽(파랑)·오른쪽(빨강) 시작 자리 표시 색 — 게임 화면과 맞춘다 (renderer.ts 의 SIDE_COLORS) */
const SIDE_COLORS = ['#4aa3ff', '#ff6b5e'];

/** 박스에서 끌고 있는 자리 */
type Handle = 'move' | 'left' | 'right' | 'top' | 'bottom' | 'tl' | 'tr' | 'bl' | 'br';
/** 그려 줄 손잡이 차례 (모서리 먼저, 그다음 변) */
const HANDLES: Handle[] = ['tl', 'tr', 'bl', 'br', 'left', 'right', 'top', 'bottom'];

export interface MapPanelOptions {
  /** 맵을 고를 때 알린다 (배경 그림과 선택 화면의 표시를 바꾸는 일은 부르는 쪽이 한다) */
  onPickMap: (map: MapDef) => void;
}

/** 값을 두 값 사이로 묶는다. 자리가 뒤집힌 경우(high < low)에는 가운데로 보낸다 */
function clamp(value: number, low: number, high: number): number {
  if (high < low) return (low + high) / 2;
  return value < low ? low : value > high ? high : value;
}

export class MapPanel {
  readonly root = el('section', 'dev-map');
  /** 지금 고치고 있는 맵 */
  private selected: MapDef;
  private readonly items = new Map<string, { item: HTMLButtonElement; name: HTMLSpanElement }>();
  /** 맵 전체 보기 (박스를 끌어 이동 범위를 잡는다) */
  private readonly whole = el('canvas', 'dev-map-canvas dev-map-whole');
  /** 배틀 화면 미리보기 (실제 배틀 렌더러로 그린다) */
  private readonly screen = el('canvas', 'dev-map-canvas');
  /** 두 캔버스에 각각 그림을 그리는 렌더러 (렌더러는 캔버스 하나만 본다) */
  private readonly wholeRenderer: Renderer;
  private readonly screenRenderer: Renderer;
  private readonly zoomRange = el('input', 'dev-map-range');
  private readonly zoomNumber = el('input', 'num');
  private readonly zoomNote = el('span', 'dev-note dev-map-zoom');
  /** 게임에 보이는 이름 (그림 파일 이름과 달라도 된다) */
  private readonly nameInput = el('input', 'dev-map-name');
  /** 그 맵의 그림 파일 이름 (이름을 바꿔도 어떤 그림인지 알 수 있게) */
  private readonly nameKey = el('span', 'dev-note dev-map-name-key');
  private readonly boxNote = el('span', 'dev-note');
  private readonly status = el('p', 'dev-map-status', '바꾸면 자동으로 저장됩니다');
  private readonly boxInputs: Array<[keyof MapField, HTMLInputElement]> = [];
  private saveTimer = 0;
  /** 끌고 있는 중이면 그 자리와, 끌기 시작한 점·박스 */
  private drag: { handle: Handle; x: number; y: number; field: MapField } | null = null;

  constructor(private readonly options: MapPanelOptions) {
    this.selected = currentMap();
    this.whole.width = VIEW_W;
    this.whole.height = VIEW_H;
    this.screen.width = VIEW_W;
    this.screen.height = VIEW_H;
    this.wholeRenderer = new Renderer(this.whole, this.selected, VIEW_W, VIEW_H);
    this.screenRenderer = new Renderer(this.screen, this.selected, VIEW_W, VIEW_H);

    this.root.append(this.buildSide(), this.buildMain());
    this.watchDrag();
    this.refresh();
  }
  // ---- 화면 만들기 ----

  /** 왼쪽: 맵 고르기 */
  private buildSide(): HTMLElement {
    const side = el('div', 'dev-map-side');
    side.append(
      el(
        'p',
        'dev-hint',
        '새 맵은 그림 한 장(자료/맵/이름.png)을 넣고 npm run assets 를 돌리면 여기에 나옵니다. ' +
          '그림 파일 이름이 그대로 게임에 보이는 이름이 되고(한글도 됩니다), 아래 이름 칸에서 바꿀 수 있습니다. ' +
          '맵을 누르면 그 맵으로 배틀하게 됩니다.',
      ),
    );
    const list = el('div', 'dev-map-list');
    for (const map of mapList()) {
      const item = el('button', 'dev-map-item');
      item.type = 'button';
      item.title = `${map.ko} · ${map.key} · ${map.width}×${map.height}`;
      const art = el('img', 'dev-map-item-art');
      art.src = mapImageUrl(map);
      art.alt = '';
      const text = el('div', 'dev-map-item-text');
      const name = el('span', 'dev-map-item-name', map.ko);
      text.append(name, el('span', 'dev-map-item-key', map.key));
      item.append(art, text);
      item.addEventListener('click', () => this.select(map));
      this.items.set(map.key, { item, name });
      list.append(item);
    }
    side.append(list);
    return side;
  }

  /** 오른쪽: 미리보기 두 장과 값 조절 */
  private buildMain(): HTMLElement {
    const main = el('div', 'dev-map-main');
    const views = el('div', 'dev-map-views');
    views.append(
      this.buildView('맵 전체 · 박스를 끌어 이동 범위(벽)를 정합니다', this.whole, '테두리를 끌면 그 변만 움직이고, 모서리를 끌면 두 변이 함께 움직입니다. 안쪽을 끌면 박스가 통째로 옮겨집니다.'),
      this.buildView('배틀 화면 미리보기 · 둘이 붙어 있을 때', this.screen, '이 맵에서 배틀을 시작했을 때 카메라가 비추는 화면입니다 (배경과 시작 자리까지 실제와 같습니다).'),
    );
    main.append(views, this.buildNameBox(), this.buildFieldBox(), this.buildCameraBox(), this.status);
    return main;
  }

  private buildView(caption: string, canvas: HTMLCanvasElement, hint: string): HTMLElement {
    const box = el('div', 'dev-map-view');
    const title = el('p', 'dev-map-caption', caption);
    title.title = hint;
    box.append(title, canvas);
    return box;
  }

  /** 이동 범위(박스) 조절 */
  private buildFieldBox(): HTMLElement {
    const box = el('div', 'dev-map-box');
    const row = el('div', 'dev-map-row');
    row.append(el('span', 'dev-field-label', '이동 범위'));
    const edges: Array<[keyof MapField, string]> = [
      ['left', '왼쪽'],
      ['top', '위'],
      ['right', '오른쪽'],
      ['bottom', '아래'],
    ];
    for (const [key, label] of edges) {
      const input = el('input', 'num');
      input.type = 'number';
      input.min = '0';
      input.title = `${label} 변의 자리 (맵 왼쪽 위가 0,0)`;
      input.addEventListener('change', () => this.typeField(key, Number(input.value)));
      this.boxInputs.push([key, input]);
      row.append(el('span', 'dev-field-label', label), input);
    }

    const whole = el('button', 'btn-small', '맵 전체');
    whole.type = 'button';
    whole.title = '맵 그림 전체를 걸어 다닐 수 있게 합니다 (벽 없음)';
    whole.addEventListener('click', () =>
      this.setField({ left: 0, top: 0, right: this.selected.width, bottom: this.selected.height }),
    );
    const inset = el('button', 'btn-small', '안쪽 100px');
    inset.type = 'button';
    inset.title = '가장자리에서 100px 안쪽까지 걷게 합니다 (맵 테두리에 발이 걸치지 않게)';
    inset.addEventListener('click', () => {
      const marginX = Math.min(100, this.selected.width / 4);
      const marginY = Math.min(100, this.selected.height / 4);
      this.setField({
        left: marginX,
        top: marginY,
        right: this.selected.width - marginX,
        bottom: this.selected.height - marginY,
      });
    });
    row.append(whole, inset, this.boxNote);
    box.append(
      row,
      el(
        'p',
        'dev-note',
        '박스 밖은 벽입니다 — 포켓몬은 이 상자 안에서만 걸어 다니고, 시작 자리도 상자 한가운데입니다.',
      ),
    );
    return box;
  }

  /** 카메라 기본 배율 조절 */
  private buildCameraBox(): HTMLElement {
    const box = el('div', 'dev-map-box');
    const row = el('div', 'dev-map-row');
    row.append(el('span', 'dev-field-label', '카메라 기본 배율'));

    this.zoomRange.type = 'range';
    this.zoomRange.min = String(VIEW_FRACTION_MIN);
    this.zoomRange.max = String(VIEW_FRACTION_MAX);
    this.zoomRange.step = '0.01';
    this.zoomRange.title = '둘이 붙어 있을 때 맵 세로의 몇 할을 보여 줄지 (작을수록 더 당겨 본다)';
    this.zoomRange.addEventListener('input', () => this.setViewFraction(Number(this.zoomRange.value)));

    this.zoomNumber.type = 'number';
    this.zoomNumber.min = String(VIEW_FRACTION_MIN);
    this.zoomNumber.max = String(VIEW_FRACTION_MAX);
    this.zoomNumber.step = '0.01';
    this.zoomNumber.addEventListener('change', () => this.setViewFraction(Number(this.zoomNumber.value)));

    row.append(this.zoomRange, this.zoomNumber, this.zoomNote);
    box.append(
      row,
      el(
        'p',
        'dev-note',
        '둘이 가까우면 이만큼만 보이게 당기고, 멀어지면 둘 다 화면에 남을 때까지 스스로 물러납니다.',
      ),
    );
    return box;
  }
  /** 게임에 보이는 이름 바꾸기 (그림 파일 이름과 달라도 된다) */
  private buildNameBox(): HTMLElement {
    const box = el('div', 'dev-map-box');
    const row = el('div', 'dev-map-row');
    row.append(el('span', 'dev-field-label', '맵 이름'));
    this.nameInput.type = 'text';
    this.nameInput.maxLength = NAME_MAX;
    this.nameInput.spellcheck = false;
    this.nameInput.title = '선택 화면과 개발자 목록에 보이는 이름. 그림 파일 이름과 달라도 됩니다';
    this.nameInput.addEventListener('change', () => this.setName(this.nameInput.value));
    row.append(this.nameInput, this.nameKey);
    box.append(
      row,
      el(
        'p',
        'dev-note',
        '게임에 보이는 이름입니다. 자료/맵 에 넣은 그림 이름이 기본값이고(한글도 됩니다), ' +
          '여기 적은 이름은 scripts/map-settings.json 에 저장됩니다.',
      ),
    );
    return box;
  }

  // ---- 값 바꾸기 ----

  /** 다른 맵을 고른다: 고치는 대상을 그 맵으로 옮기고, 그 맵으로 배틀하게 한다(onPickMap). */
  private select(map: MapDef): void {
    this.selected = map;
    this.refresh();
    this.options.onPickMap(map);
  }

  /**
   * 이동 범위(박스)를 바꾼다. 게임이 쓰는 맵 객체를 그대로 고치므로, 그 맵으로 배틀 중이면
   * 다음 틱부터 이 박스가 벽이 된다 (박스 밖에 있던 포켓몬은 벽 안으로 밀려 들어온다).
   */
  private setField(field: MapField): void {
    const map = this.selected;
    const left = Math.round(clamp(field.left, 0, map.width - MIN_SIZE));
    const top = Math.round(clamp(field.top, 0, map.height - MIN_SIZE));
    map.field = {
      left,
      top,
      // 뒤집히지 않게 마지막으로 한 번 더 묶는다 (왼쪽이 오른쪽보다 클 수 없다).
      right: Math.round(clamp(field.right, left + MIN_SIZE, map.width)),
      bottom: Math.round(clamp(field.bottom, top + MIN_SIZE, map.height)),
    };
    this.refreshControls();
    this.draw();
    this.scheduleSave();
  }

  /** 입력칸에 적은 변 하나만 바꾼다 */
  private typeField(key: keyof MapField, value: number): void {
    if (!Number.isFinite(value)) return;
    this.setField({ ...this.selected.field, [key]: value });
  }

  /** 카메라 기본 배율(맵 세로의 몇 할을 보여 줄지)을 바꾼다 */
  private setViewFraction(value: number): void {
    if (!Number.isFinite(value)) return;
    this.selected.viewFraction =
      Math.round(clamp(value, VIEW_FRACTION_MIN, VIEW_FRACTION_MAX) * 100) / 100;
    this.refreshControls();
    this.draw();
    this.scheduleSave();
  }

  /**
   * 게임에 보이는 이름을 바꾼다. 빈 칸이면 그림 파일 이름으로 되돌린다
   * (이름만 바뀌므로 그림·벽은 그대로고, 선택 화면의 칩 글자만 따라 바뀐다).
   */
  private setName(value: string): void {
    const map = this.selected;
    map.ko = value.trim().slice(0, NAME_MAX) || map.key;
    this.refreshControls();
    this.scheduleSave();
    // 선택 화면 칩도 같은 이름을 쓰므로 알려 준다 (부르는 쪽이 칩 글자를 다시 적는다).
    this.options.onPickMap(map);
  }

  // ---- 그리기 ----

  /** 탭을 열 때: 다른 곳(선택 화면)에서 맵이 바뀌었을 수 있으니 표시를 다시 맞추고 새로 그린다. */
  refresh(): void {
    this.selected = currentMap();
    for (const [key, item] of this.items) item.item.classList.toggle('selected', key === this.selected.key);
    this.refreshControls();
    this.draw();
  }

  /** 입력칸·설명 글자를 지금 값에 맞춘다 */
  private refreshControls(): void {
    const map = this.selected;
    const field = map.field;
    // 목록의 이름·툴팁은 여기서 다시 적는다 (이름은 개발자 모드에서 바꿀 수 있어서).
    for (const one of mapList()) {
      const item = this.items.get(one.key);
      if (!item) continue;
      item.name.textContent = one.ko;
      item.item.title = `${one.ko} · ${one.key} · ${one.width}×${one.height}`;
    }
    this.nameInput.value = map.ko;
    this.nameKey.textContent = `그림 파일: ${map.key}.png`;
    for (const [key, input] of this.boxInputs) input.value = String(Math.round(field[key]));
    this.zoomRange.value = String(map.viewFraction);
    this.zoomNumber.value = map.viewFraction.toFixed(2);
    this.zoomNote.textContent =
      `맵 세로의 ${Math.round(map.viewFraction * 100)}% · 확대 ${(1 / map.viewFraction).toFixed(2)}배` +
      ` · 맵 ${map.width}×${map.height}`;
    const spots = this.spawns().map(([x, y]) => `(${Math.round(x)}, ${Math.round(y)})`).join(' ');
    this.boxNote.textContent =
      `이동 범위 ${Math.round(field.right - field.left)}×${Math.round(field.bottom - field.top)}` +
      ` · 시작 자리 ${spots}`;
  }

  /** 시작할 때 두 포켓몬이 서는 자리 (배틀 게임과 같은 식: 상자 가운데에서 좌우로 START_GAP) */
  private spawns(): Array<[number, number]> {
    const field = this.selected.field;
    const cx = (field.left + field.right) / 2;
    const cy = (field.top + field.bottom) / 2;
    // 상자가 좁으면 게임이 첫 틱에 벽 안으로 밀어 넣으므로, 미리보기도 상자 안 자리에 그린다.
    const half = Math.min(START_GAP / 2, (field.right - field.left) / 2);
    return [
      [cx - half, cy],
      [cx + half, cy],
    ];
  }

  /** 맵 전체 보기의 배율과 자리 (포인터 좌표를 맵 좌표로 되돌릴 때도 같은 값을 쓴다) */
  private wholeFit(): { zoom: number; ox: number; oy: number } {
    const map = this.selected;
    const zoom = Math.min(VIEW_W / map.width, VIEW_H / map.height);
    return { zoom, ox: (VIEW_W - map.width * zoom) / 2, oy: (VIEW_H - map.height * zoom) / 2 };
  }

  private draw(): void {
    this.drawWhole();
    this.drawScreen();
  }
  /** 맵 전체 보기: 맵을 다 담고, 못 가는 곳(박스 밖)·이동 범위·시작 자리·손잡이를 얹는다. */
  private drawWhole(): void {
    const map = this.selected;
    const { zoom, ox, oy } = this.wholeFit();
    // 맵 전체가 들어오는 배율로 맵 한가운데를 비추면 캔버스가 곧 맵 전체가 된다 (배틀 렌더러를 그대로 쓴다).
    this.withMap(this.wholeRenderer, map, () =>
      this.wholeRenderer.draw(null, { x: map.width / 2, y: map.height / 2, zoom }),
    );

    const ctx = this.whole.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const x0 = ox + map.field.left * zoom;
    const y0 = oy + map.field.top * zoom;
    const x1 = ox + map.field.right * zoom;
    const y1 = oy + map.field.bottom * zoom;

    // 못 가는 곳(박스 밖)을 붉게 덮는다 — 네 띠로 나눠 칠해서 박스 안은 그림 그대로 남긴다.
    ctx.fillStyle = 'rgba(255, 70, 70, 0.25)';
    ctx.fillRect(0, 0, VIEW_W, y0);
    ctx.fillRect(0, y1, VIEW_W, VIEW_H - y1);
    ctx.fillRect(0, y0, x0, y1 - y0);
    ctx.fillRect(x1, y0, VIEW_W - x1, y1 - y0);

    ctx.strokeStyle = '#ffd84a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);

    this.drawSpawns(ctx, (x) => ox + x * zoom, (y) => oy + y * zoom, 9);

    // 손잡이 (끌 수 있는 자리). 쥐었을 때의 커서는 cursorFor 가 정한다.
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(15, 30, 80, 0.9)';
    ctx.lineWidth = 2;
    const box = { x0, y0, x1, y1 };
    for (const handle of HANDLES) {
      const [hx, hy] = this.handlePoint(handle, box);
      ctx.fillRect(hx - 5, hy - 5, 10, 10);
      ctx.strokeRect(hx - 5, hy - 5, 10, 10);
    }
  }

  /** 배틀 화면 미리보기: 이 맵에서 배틀을 시작했을 때 카메라가 비추는 화면 그대로 */
  private drawScreen(): void {
    const map = this.selected;
    // 배틀 카메라와 같은 식: 맵 세로의 viewFraction 만큼만 보이게 당긴다. 배율은 캔버스 크기로
    // 나눠 세므로 미리보기 캔버스에서도 '맵 세로의 몇 할'이 그대로 같아진다.
    const zoom = VIEW_H / (map.height * map.viewFraction);
    // 창이 맵 밖으로 나가지 않게 자리를 묶는다 (배틀 카메라의 settle 과 같은 규칙).
    const visibleW = Math.min(VIEW_W / zoom, map.width);
    const visibleH = Math.min(VIEW_H / zoom, map.height);
    const field = map.field;
    const x = clamp((field.left + field.right) / 2, visibleW / 2, map.width - visibleW / 2);
    const y = clamp(
      (field.top + field.bottom) / 2 - CAMERA.lookUp,
      visibleH / 2,
      map.height - visibleH / 2,
    );

    this.withMap(this.screenRenderer, map, () => this.screenRenderer.draw(null, { x, y, zoom }));

    const ctx = this.screen.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sx = (wx: number) => VIEW_W / 2 + (wx - x) * zoom;
    const sy = (wy: number) => VIEW_H / 2 + (wy - y) * zoom;
    // 이동 범위도 옅게 얹어 둔다 (여기까지가 벽).
    ctx.strokeStyle = 'rgba(255, 216, 74, 0.6)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.strokeRect(
      sx(field.left),
      sy(field.top),
      (field.right - field.left) * zoom,
      (field.bottom - field.top) * zoom,
    );
    ctx.setLineDash([]);
    this.drawSpawns(ctx, sx, sy, 13);
  }

  /**
   * 미리보기 렌더러로 그 맵을 그린다. 끝나면 지금 배틀하는 맵으로 되돌린다 —
   * 렌더러 하나가 캔버스 하나를 보므로 어느 캔버스에 그릴지도 함께 받는다.
   */
  private withMap(renderer: Renderer, map: MapDef, draw: () => void): void {
    renderer.setMap(map);
    draw();
    renderer.setMap(currentMap());
  }

  /** 시작 자리 표시 (왼쪽 파랑·오른쪽 빨강) */
  private drawSpawns(
    ctx: CanvasRenderingContext2D,
    toX: (x: number) => number,
    toY: (y: number) => number,
    radius: number,
  ): void {
    this.spawns().forEach(([x, y], i) => {
      ctx.beginPath();
      ctx.arc(toX(x), toY(y), radius, 0, Math.PI * 2);
      ctx.fillStyle = SIDE_COLORS[i];
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    });
  }

  /** 손잡이의 캔버스 자리 (박스의 변·모서리) */
  private handlePoint(
    handle: Handle,
    box: { x0: number; y0: number; x1: number; y1: number },
  ): [number, number] {
    const { x0, y0, x1, y1 } = box;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    switch (handle) {
      case 'tl':
        return [x0, y0];
      case 'tr':
        return [x1, y0];
      case 'bl':
        return [x0, y1];
      case 'br':
        return [x1, y1];
      case 'left':
        return [x0, cy];
      case 'right':
        return [x1, cy];
      case 'top':
        return [cx, y0];
      default:
        return [cx, y1];
    }
  }
  // ---- 박스 끌기 ----

  /** 맵 전체 보기에서 박스를 끌어 이동 범위를 바꾼다 (입력칸으로 적은 값도 setField 로 모인다). */
  private watchDrag(): void {
    const canvas = this.whole;
    canvas.addEventListener('pointerdown', (event) => {
      const point = this.toMapPoint(event);
      const handle = this.hitHandle(point);
      if (!handle) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      this.drag = { handle, x: point.x, y: point.y, field: { ...this.selected.field } };
      canvas.style.cursor = this.cursorFor(handle);
    });
    canvas.addEventListener('pointermove', (event) => {
      const point = this.toMapPoint(event);
      if (!this.drag) {
        canvas.style.cursor = this.cursorFor(this.hitHandle(point));
        return;
      }
      event.preventDefault();
      this.applyDrag(this.drag, point);
    });
    const end = (event: PointerEvent): void => {
      if (!this.drag) return;
      this.drag = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      canvas.style.cursor = this.cursorFor(this.hitHandle(this.toMapPoint(event)));
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  /** 끌고 있는 자리에 맞춰 박스를 옮긴다. 끌기 시작한 박스에서 잰 거리라 떨리지 않는다. */
  private applyDrag(
    drag: { handle: Handle; x: number; y: number; field: MapField },
    point: { x: number; y: number },
  ): void {
    const start = drag.field;
    const field: MapField = { ...start };
    switch (drag.handle) {
      case 'move': {
        // 크기는 그대로 두고 통째로 옮긴다 (맵 밖으로는 못 나간다 — 아래 setField 가 묶는다).
        const w = start.right - start.left;
        const h = start.bottom - start.top;
        field.left = start.left + (point.x - drag.x);
        field.top = start.top + (point.y - drag.y);
        field.right = field.left + w;
        field.bottom = field.top + h;
        break;
      }
      case 'left':
        field.left = point.x;
        break;
      case 'right':
        field.right = point.x;
        break;
      case 'top':
        field.top = point.y;
        break;
      case 'bottom':
        field.bottom = point.y;
        break;
      case 'tl':
        field.left = point.x;
        field.top = point.y;
        break;
      case 'tr':
        field.right = point.x;
        field.top = point.y;
        break;
      case 'bl':
        field.left = point.x;
        field.bottom = point.y;
        break;
      default:
        field.right = point.x;
        field.bottom = point.y;
    }
    // 최소 크기와 맵 밖으로 나가지 않게 하는 일은 setField 한 곳에서 한다.
    this.setField(field);
  }

  /** 캔버스 위의 포인터 자리를 맵 좌표로 되돌린다 (캔버스가 css 로 줄어 있어도 맞게 센다) */
  private toMapPoint(event: PointerEvent): { x: number; y: number } {
    const rect = this.whole.getBoundingClientRect();
    const { zoom, ox, oy } = this.wholeFit();
    const px = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    const py = ((event.clientY - rect.top) / rect.height) * VIEW_H;
    return { x: (px - ox) / zoom, y: (py - oy) / zoom };
  }

  /** 그 자리에서 잡히는 손잡이 (박스 안쪽을 잡으면 통째로 옮기는 'move', 아무것도 없으면 null) */
  private hitHandle(point: { x: number; y: number }): Handle | null {
    const { zoom, ox, oy } = this.wholeFit();
    const field = this.selected.field;
    const mapX = ox + point.x * zoom;
    const mapY = oy + point.y * zoom;
    const x0 = ox + field.left * zoom;
    const y0 = oy + field.top * zoom;
    const x1 = ox + field.right * zoom;
    const y1 = oy + field.bottom * zoom;
    const nearX0 = Math.abs(mapX - x0) <= HANDLE_RADIUS;
    const nearX1 = Math.abs(mapX - x1) <= HANDLE_RADIUS;
    const nearY0 = Math.abs(mapY - y0) <= HANDLE_RADIUS;
    const nearY1 = Math.abs(mapY - y1) <= HANDLE_RADIUS;
    const inX = mapX >= x0 - EDGE_BAND && mapX <= x1 + EDGE_BAND;
    const inY = mapY >= y0 - EDGE_BAND && mapY <= y1 + EDGE_BAND;
    if (nearX0 && nearY0) return 'tl';
    if (nearX1 && nearY0) return 'tr';
    if (nearX0 && nearY1) return 'bl';
    if (nearX1 && nearY1) return 'br';
    if (inY && nearX0) return 'left';
    if (inY && nearX1) return 'right';
    if (inX && nearY0) return 'top';
    if (inX && nearY1) return 'bottom';
    return mapX > x0 && mapX < x1 && mapY > y0 && mapY < y1 ? 'move' : null;
  }

  private cursorFor(handle: Handle | null): string {
    switch (handle) {
      case 'move':
        return 'move';
      case 'left':
      case 'right':
        return 'ew-resize';
      case 'top':
      case 'bottom':
        return 'ns-resize';
      case 'tl':
      case 'br':
        return 'nwse-resize';
      case 'tr':
      case 'bl':
        return 'nesw-resize';
      default:
        return 'default';
    }
  }
  // ---- 저장 ----

  /** 잠깐 기다렸다 저장한다 (끄는 동안 매 프레임 저장하지 않도록) */
  private scheduleSave(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.save(), SAVE_DELAY_MS);
  }

  /**
   * 맵마다의 설정을 저장한다. 개발 서버(vite.config.ts 의 /__dev/map-settings)가
   * scripts/map-settings.json 과 게임이 읽는 public/assets/map/maps.json 을 고쳐 쓴다.
   */
  private async save(): Promise<void> {
    const maps: Record<string, { ko: string; field: MapField; viewFraction: number }> = {};
    for (const map of mapList()) {
      maps[map.key] = { ko: map.ko, field: { ...map.field }, viewFraction: map.viewFraction };
    }
    try {
      const response = await fetch(SAVE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maps }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error ?? `HTTP ${response.status}`);
      this.setStatus(`${this.selected.ko} 저장했습니다 · scripts/map-settings.json`, false);
    } catch (error) {
      this.setStatus(
        `저장하지 못했습니다: ${error instanceof Error ? error.message : String(error)}` +
          ' (npm run dev 로 실행했을 때만 저장됩니다)',
        true,
      );
    }
  }

  private setStatus(text: string, error: boolean): void {
    this.status.textContent = text;
    this.status.classList.toggle('error', error);
  }
}
