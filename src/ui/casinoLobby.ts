// 외출 > 카지노 판 (2026-10-21, 규칙 src/app/casino.ts). 배틀 로비와 같은 스카이 판, 턴을 쓰지 않아 모래시계는 없다.
// 제목 위 빨간 '하루 1회 제한'. 지하 투기장(오늘 이미 했으면 막힘) / 포켓몬 레이싱(준비중). [뒤로]·Esc 로 닫는다.
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import './battleLobby.css';
import './casinoLobby.css';

export interface CasinoLobbyOptions {
  /** 오늘 지하 투기장을 할 수 있는지 */
  canPlay: boolean;
  onArena: () => void;
  onClose: () => void;
}

export class CasinoLobby {
  readonly root: HTMLElement;
  private readonly panel: HTMLElement;

  constructor(private readonly options: CasinoLobbyOptions) {
    this.root = el('div', 'sky-scene-backdrop');
    useSkyArt(this.root);
    this.root.hidden = true;
    this.panel = el('section', 'sky-scene is-casino');
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-label', '카지노');
    this.root.append(this.panel);
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => event.stopPropagation());
  }

  show(): void {
    if (this.root.isConnected) return;
    document.body.append(this.root);
    this.root.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
    this.render();
  }

  /** @param notify false 면 onClose 를 부르지 않는다 (투기장으로 넘어갈 때) */
  close(notify = true): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    if (notify) this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private render(): void {
    const head = el('header', 'sky-scene-head');
    head.append(el('p', 'casino-limit', '하루 1회 제한'), el('h2', 'sky-scene-title', '카지노'), el('p', 'sky-scene-lead', '무엇을 할까?'));
    const body = el('div', 'sky-scene-body');
    const arena = this.choice('지하 투기장', '어느 팀이 이길지 맞혀 돈을 법니다.');
    arena.dataset.casino = 'arena';
    if (this.options.canPlay) {
      arena.addEventListener('click', () => {
        this.close(false);
        this.options.onArena();
      });
    } else {
      arena.setAttribute('aria-disabled', 'true');
      arena.classList.add('is-soon');
      arena.append(el('span', 'sky-choice-tag casino-used', '오늘은 이미 참여했습니다'));
    }
    const racing = this.choice('포켓몬 레이싱', '아직 준비 중입니다.');
    racing.dataset.casino = 'racing';
    racing.setAttribute('aria-disabled', 'true');
    racing.classList.add('is-soon');
    racing.append(el('span', 'sky-choice-tag', '준비중'));
    body.append(arena, racing);
    const foot = el('footer', 'sky-scene-foot');
    const back = skyButton('뒤로');
    back.dataset.action = 'back';
    back.addEventListener('click', () => this.close());
    foot.append(back);
    this.panel.replaceChildren(head, body, foot);
  }

  private choice(title: string, desc: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sky-choice';
    button.append(el('strong', 'sky-choice-title', title), el('span', 'sky-choice-desc', desc));
    return button;
  }
}

export interface ArenaResultOptions {
  /** 이긴 팀 (무승부 null) */
  winner: 'red' | 'blue' | null;
  pick: 'red' | 'blue';
  bet: number;
  /** 받은 돈 (적중 = 판돈 × 배당, 무승부 = 판돈, 빗나감 = 0) */
  paid: number;
  saveError?: string;
  /** 판돈을 대신 내 준 사람 이름 (스토리 예외 규칙 arenaSponsor). 있으면 지거나 비겨도 잃은 돈이 없다 */
  sponsor?: string;
  onConfirm: () => Promise<void>;
}

/** 지하 투기장 결과 창 (배틀 화면 위). [확인]을 누르면 onConfirm 이 끝날 때 닫힌다. */
export function showArenaResult(options: ArenaResultOptions): HTMLElement {
  const root = el('div', 'sky-scene-backdrop');
  useSkyArt(root);
  const panel = el('section', 'sky-scene is-result is-arena-result');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  const teamKo = (team: 'red' | 'blue') => (team === 'red' ? '레드팀' : '블루팀');
  const hit = options.winner !== null && options.winner === options.pick;
  const draw = options.winner === null;
  const head = el('header', 'sky-scene-head');
  const title = el('h2', `sky-scene-title ${hit ? 'is-win' : draw ? 'is-draw' : 'is-lose'}`, hit ? '적중!' : draw ? '무승부' : '아쉽게도 빗나갔다…');
  head.append(el('p', 'sky-scene-kicker', '카지노 · 지하 투기장'), title);
  const body = el('div', 'sky-scene-body');
  body.append(
    el('p', 'sky-scene-lead', draw ? '승부가 나지 않았다.' : `${teamKo(options.winner!)} 승리!  (고른 팀: ${teamKo(options.pick)})`),
  );
  const money = el('p', `arena-result-money ${hit ? 'is-win' : draw ? 'is-draw' : 'is-lose'}`);
  money.dataset.delta = String(options.paid - options.bet);
  money.textContent = hit
    ? `+${options.paid.toLocaleString('ko-KR')} G`
    : options.sponsor
      ? // 스토리에서 판돈을 대신 내 준 판 (2026-10-25): 잃은 돈이 없다
        `잃은 돈 없음 (판돈은 ${options.sponsor}의 돈)`
      : draw
        ? `판돈 반환 ${options.bet.toLocaleString('ko-KR')} G`
        : `−${options.bet.toLocaleString('ko-KR')} G`;
  body.append(money);
  if (options.saveError) body.append(el('p', 'sky-scene-error', `저장하지 못했습니다: ${options.saveError}`));
  const foot = el('footer', 'sky-scene-foot');
  const ok = skyButton('확인', 'is-primary');
  ok.dataset.action = 'confirm';
  ok.addEventListener('click', async () => {
    ok.disabled = true;
    try {
      await options.onConfirm();
      root.remove();
    } catch (error) {
      ok.disabled = false;
      body.append(el('p', 'sky-scene-error', error instanceof Error ? error.message : String(error)));
    }
  });
  foot.append(ok);
  panel.append(head, body, foot);
  root.append(panel);
  root.addEventListener('pointerdown', (event) => event.stopPropagation());
  document.body.append(root);
  ok.focus({ preventScroll: true });
  return root;
}
