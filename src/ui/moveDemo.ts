import { loadSpriteSet } from '../assets/spriteSet';
import { TICK_MS } from '../config';
import { Game } from '../game/game';
import { currentMap, ensureMapImage, type MapDef } from '../game/maps';
import type { MoveDef } from '../game/moveParser';
import { moveDescription } from '../game/moveText';
import { Renderer } from '../render/renderer';
import { el } from './dom';
import { typeBadge, type Pick } from './selectScreen';

const DEMO_W = 720;
const DEMO_H = 400;
const DEMO_ZOOM = 1.35;
/** 머리 위로 떠오르는 글자가 잘리지 않도록 포켓몬보다 조금 위를 비춘다. */
const DEMO_CAMERA_LIFT = 62;
const MAX_STEPS_PER_FRAME = 5;

/**
 * [기술시연] 창: 고른 포켓몬이 기술 하나를 상대편 포켓몬(가만히 선 표적)에게 반복해서 쓴다.
 * 실제 배틀과 같은 Game 을 시연 모드로 돌리므로 모션과 이펙트가 실전과 같다.
 */
export class MoveDemo {
  private readonly root = el('div', 'demo');
  private readonly title = el('div', 'demo-title');
  private readonly desc = el('p', 'demo-desc');
  private readonly status = el('p', 'demo-status');
  private readonly canvas = el('canvas', 'demo-canvas');
  private readonly renderer: Renderer;
  private game: Game | null = null;
  /** 여는 도중에 다른 기술을 누르거나 닫았을 때, 먼저 시작한 로딩을 무시하기 위한 번호 */
  private request = 0;
  private last = 0;
  private accumulator = 0;

  /**
   * @param map 처음 깔아 둘 맵. 창을 열 때마다 그때 고른 맵으로 다시 깔기 때문에(open),
   *   인자는 맵을 아직 못 읽었을 때(그림 없이) 쓰이는 값이다.
   */
  constructor(map: MapDef) {
    this.renderer = new Renderer(this.canvas, map, DEMO_W, DEMO_H);

    const close = el('button', 'btn-small', '닫기');
    close.type = 'button';
    close.addEventListener('click', () => this.close());
    const header = el('div', 'demo-header');
    header.append(this.title, close);

    const box = el('div', 'demo-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', '기술시연');
    box.append(header, this.canvas, this.status, this.desc);
    this.root.append(box);
    this.root.hidden = true;
    // 창 바깥을 누르면 닫힌다.
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && !this.root.hidden) this.close();
    });
    document.body.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  async open(user: Pick, target: Pick, move: MoveDef): Promise<void> {
    const request = ++this.request;
    this.game = null;
    // 지금 고른 맵에서 시연한다 (배경·스폰 자리·카메라가 모두 그 맵 기준이다).
    this.renderer.setMap(currentMap());
    this.title.replaceChildren(
      typeBadge(move.type),
      el('span', 'demo-name', `${user.shiny ? '★ ' : ''}${user.entry.ko}의 ${move.ko}`),
    );
    this.desc.textContent = moveDescription(move);
    this.status.textContent = '불러오는 중…';
    this.root.hidden = false;
    this.renderer.draw(null, this.camera());

    try {
      const [userSprites, targetSprites] = await Promise.all([
        loadSpriteSet(user.entry, user.shiny, user.gender === 'female'),
        loadSpriteSet(target.entry, target.shiny, target.gender === 'female'),
        // 지금 맵 그림도 함께 받는다 (부팅 때는 지금 맵 하나만 받고, 나머지는 고를 때 받는다).
        ensureMapImage(currentMap()),
      ]);
      if (request !== this.request) return;
      this.game = new Game(
        [
          {
            entry: user.entry,
            sprites: userSprites,
            shiny: user.shiny,
            gender: user.gender,
            build: { ...user.build, moves: [move.id] },
            // 기술시연은 메가진화를 보여 주는 자리가 아니다 (스톤을 지녀도 모습은 그대로다).
            mega: null,
          },
          {
            entry: target.entry,
            sprites: targetSprites,
            shiny: target.shiny,
            gender: target.gender,
            build: target.build,
            mega: null,
          },
        ],
        () => {},
        true,
      );
      this.status.textContent = `표적: ${target.entry.ko} (반대편에서 고른 포켓몬)`;
      this.last = performance.now();
      this.accumulator = 0;
      requestAnimationFrame((now) => this.frame(now, request));
    } catch (error) {
      console.error(error);
      if (request === this.request) this.status.textContent = '불러오지 못했습니다.';
    }
  }

  close(): void {
    this.request++;
    this.game = null;
    this.root.hidden = true;
  }

  /** 시연 창의 카메라: 지금 맵의 이동 범위 가운데를 조금 위에서 내려다본다. */
  private camera() {
    const field = currentMap().field;
    return {
      x: (field.left + field.right) / 2,
      y: (field.top + field.bottom) / 2 - DEMO_CAMERA_LIFT,
      zoom: DEMO_ZOOM,
    };
  }

  private frame(now: number, request: number): void {
    const game = this.game;
    if (request !== this.request || !game) return;
    this.accumulator += now - this.last;
    this.last = now;
    let steps = 0;
    while (this.accumulator >= TICK_MS && steps < MAX_STEPS_PER_FRAME) {
      game.step();
      this.accumulator -= TICK_MS;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0;
    this.renderer.draw(game, this.camera());
    requestAnimationFrame((next) => this.frame(next, request));
  }
}
