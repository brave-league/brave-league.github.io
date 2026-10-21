// 배틀 배속 버튼: hud07 타이머 그림을 박스로 쓰고, 아래 중앙(양옆 교체 쿨타임과 같은 세로값)에 둔다.
// 누를 때마다 1 → 1.5 → 2 → 2.5 → 1배. 값은 커리어 세이브(player.battleSpeed)에 남는다.
import { ASSET_BASE } from '../assets/roster';
import type { Game } from '../game/game';
import { el } from './dom';
import './battleSpeedBox.css';

export const BATTLE_SPEEDS = [1, 1.5, 2, 2.5] as const;
export type BattleSpeed = (typeof BATTLE_SPEEDS)[number];

/** 세이브에 들어 있는 값을 허용된 배속으로 맞춘다 (없거나 이상하면 1배) */
export function normalizeBattleSpeed(value: unknown): BattleSpeed {
  const number = typeof value === 'number' ? value : Number(value);
  return BATTLE_SPEEDS.find((speed) => speed === number) ?? 1;
}

export function nextBattleSpeed(speed: BattleSpeed): BattleSpeed {
  const index = BATTLE_SPEEDS.indexOf(speed);
  return BATTLE_SPEEDS[(index + 1) % BATTLE_SPEEDS.length];
}

export function battleSpeedLabel(speed: BattleSpeed): string {
  return `${speed}배`;
}

export interface BattleSpeedBoxOptions {
  /** 지금 적용 중인 배속 (세이브에서 읽은 값) */
  getSpeed: () => BattleSpeed;
  /** 눌러서 배속이 바뀌었을 때 (세이브에 저장) */
  onChange: (speed: BattleSpeed) => void;
}

export class BattleSpeedBox {
  readonly root = el('button', 'battle-speed');
  private readonly value = el('strong', 'battle-speed-value');
  private readonly options: BattleSpeedBoxOptions;
  private speed: BattleSpeed;

  /** @param field 버튼을 얹을 필드 칸 (#field) */
  constructor(field: HTMLElement, options: BattleSpeedBoxOptions) {
    this.options = options;
    this.speed = normalizeBattleSpeed(options.getSpeed());
    this.root.type = 'button';
    this.root.hidden = true;
    this.root.addEventListener('click', () => this.cycle());

    const bg = el('img', 'battle-speed-bg');
    bg.src = `${ASSET_BASE}ui/hud07/timer.png`;
    bg.alt = '';
    bg.draggable = false;
    this.root.append(bg, el('span', 'battle-speed-caption', '속도'), this.value);
    this.setSpeed(this.speed);
    field.append(this.root);
  }

  /** 매 프레임: 배틀이 없거나 기술 시연이면 숨긴다. */
  update(game: Game | null): void {
    const live = game !== null && !game.demo;
    this.root.hidden = !live;
    if (live) this.setSpeed(normalizeBattleSpeed(this.options.getSpeed()));
  }

  private cycle(): void {
    const next = nextBattleSpeed(this.speed);
    this.setSpeed(next);
    this.options.onChange(next);
  }

  private setSpeed(speed: BattleSpeed): void {
    this.speed = speed;
    const label = battleSpeedLabel(speed);
    if (this.value.textContent !== label) this.value.textContent = label;
    const description = `배틀 속도 ${label}. 누르면 ${battleSpeedLabel(nextBattleSpeed(speed))}로 바뀝니다.`;
    if (this.root.getAttribute('aria-label') !== description) this.root.setAttribute('aria-label', description);
    this.root.classList.toggle('is-fast', speed !== 1);
  }
}
