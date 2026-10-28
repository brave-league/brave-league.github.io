// 리그 시상식 (2026-10-24): 02_charcoal_gold 배경, 색종이, MVP/우승/준우승/승격/브레이브 연출.
import { ASSET_BASE, type RosterEntry } from '../assets/roster';
import { loadSpriteSet, type Anim } from '../assets/spriteSet';
import type { Gender } from '../game/gender';
import { el } from './dom';
import './leagueAwardScreen.css';

export interface AwardTrainer {
  name: string;
  image: string | null;
  roster: RosterEntry[];
}

export interface AwardMvp {
  trainerName: string;
  monName: string;
  entry: RosterEntry;
  koCount: number;
  shiny: boolean;
  gender: Gender;
}

export interface LeagueAwardData {
  leagueKo: string;
  champion: AwardTrainer;
  runnerUp: AwardTrainer;
  mvp: AwardMvp;
  promotions: string[];
  winPrize: number;
  runnerPrize: number;
  /** 상금과 함께 주는 도구 (2026-10-28, 예: '은색병뚜껑', '금색병뚜껑 3개') */
  winItem?: string;
  runnerItem?: string;
  championIsPlayer: boolean;
  runnerUpIsPlayer: boolean;
  brave: boolean;
}

type Scene = 'intro' | 'mvp' | 'champion' | 'runnerup' | 'promotions' | 'brave';
interface AwardLine { text: string; scene: Scene; }

interface SpriteState {
  img: HTMLImageElement;
  anim: Anim;
  scale: number;
  tick: number;
  frame: number;
}

export class LeagueAwardScreen {
  readonly root = el('div', 'league-award');
  private readonly visual = el('div', 'league-award-visual');
  private readonly text = el('p', 'league-award-text');
  private readonly hint = el('p', 'league-award-hint', '클릭 / Enter');
  private lines: AwardLine[];
  private index = 0;
  private anims: SpriteState[] = [];
  private raf = 0;
  private last = 0;

  constructor(
    private readonly data: LeagueAwardData,
    private readonly onClose?: () => void,
  ) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', `${data.leagueKo} 시상식`);
    this.root.style.setProperty('--award-bg', `url("${ASSET_BASE}ui/league/charcoal_gold.png")`);
    this.lines = this.buildLines(data);
    this.root.addEventListener('click', () => this.advance());
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.render();
  }

  /** probe·디버그용 */
  state(): { index: number; line: string; scene: string } {
    return { index: this.index, line: this.lineText(), scene: this.lines[this.index]?.scene ?? 'intro' };
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.root.focus();
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    window.cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.root.remove();
    this.onClose?.();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Enter' && event.code !== 'Space' && event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.advance();
  };

  private lineText(): string {
    return this.lines[this.index]?.text ?? '';
  }

  private advance(): void {
    if (this.index >= this.lines.length - 1) {
      this.close();
      return;
    }
    this.index += 1;
    const line = this.lines[this.index];
    this.text.textContent = line.text;
    this.renderVisual(line.scene);
    this.hint.textContent = this.index >= this.lines.length - 1 ? '클릭 / Enter로 닫기' : '클릭 / Enter';
  }

  private buildLines(data: LeagueAwardData): AwardLine[] {
    const lines: AwardLine[] = [
      { text: `지금부터 ${data.leagueKo} 시상식을 시작하겠습니다!`, scene: 'intro' },
      { text: `가장 먼저 이번 ${data.leagueKo}의 MVP를 발표합니다!`, scene: 'mvp' },
      {
        text: `${data.mvp.trainerName}의 ${data.mvp.monName}${subject(data.mvp.monName)} ${data.mvp.koCount}마리의 포켓몬을 쓰러뜨리며 MVP의 자리에 올랐습니다!`,
        scene: 'mvp',
      },
      { text: '상금으로 5000G를 수여합니다!', scene: 'mvp' },
      { text: `대망의 ${data.leagueKo} 우승 트레이너는...`, scene: 'intro' },
      { text: `${data.champion.name}입니다! 우승 축하합니다!`, scene: 'champion' },
      { text: prizeText(data.winPrize, data.winItem), scene: 'champion' },
      { text: `다음으로 ${data.leagueKo} 준우승 트레이너는...`, scene: 'intro' },
      { text: `${data.runnerUp.name}입니다! 준우승 축하합니다!`, scene: 'runnerup' },
      { text: prizeText(data.runnerPrize, data.runnerItem), scene: 'runnerup' },
    ];
    if (data.brave) {
      lines.push(
        { text: `브레이브 리그를 제패하고 ${data.champion.name}${subject(data.champion.name)} 챔피언에 올랐습니다!`, scene: 'brave' },
        { text: '새로운 시대의 개막입니다!', scene: 'brave' },
      );
    } else {
      const names = data.promotions.length > 0 ? joinNames(data.promotions) : '없음';
      lines.push({ text: `${nextLeagueName(data.leagueKo)}로 승격할 트레이너는 ${names}입니다! 축하합니다!`, scene: 'promotions' });
    }
    return lines;
  }

  private render(): void {
    this.root.tabIndex = 0;
    const stage = el('div', 'league-award-stage');
    const box = el('div', 'league-award-box');
    box.append(this.text, this.hint);
    const confetti = el('div', 'league-award-confetti');
    for (let i = 0; i < 70; i += 1) {
      const piece = el('span', 'league-award-confetti-piece');
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = ['#ffd25a', '#ff6f61', '#6fd3ff', '#a8e06f', '#f4a9ff'][i % 5];
      piece.style.animationDelay = `${Math.random() * 5}s`;
      piece.style.animationDuration = `${4 + Math.random() * 4}s`;
      piece.style.setProperty('--drift', `${-40 + Math.random() * 80}px`);
      confetti.append(piece);
    }
    stage.append(confetti, this.visual, box);
    this.root.replaceChildren(stage);
    this.visual.replaceChildren();
    const first = this.lines[0];
    this.text.textContent = first.text;
    this.renderVisual(first.scene);
  }

  private renderVisual(scene: Scene): void {
    window.cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.anims = [];
    this.visual.replaceChildren();
    if (scene === 'mvp') {
      const spot = el('div', 'league-award-spotlight');
      const frame = el('div', 'league-award-mvp-frame');
      this.mountSprite(frame, this.data.mvp.entry, this.data.mvp.shiny, this.data.mvp.gender, 190);
      this.visual.append(spot, frame, el('p', 'league-award-mvp-name', `${this.data.mvp.trainerName} · ${this.data.mvp.monName}`));
      return;
    }
    if (scene === 'champion' || scene === 'runnerup' || scene === 'brave') {
      const trainer = scene === 'runnerup' ? this.data.runnerUp : this.data.champion;
      const wrap = el('div', 'league-award-trainer');
      const portrait = el('div', 'league-award-portrait');
      if (trainer.image) {
        const img = document.createElement('img');
        img.src = trainer.image;
        img.alt = '';
        img.draggable = false;
        portrait.append(img);
      } else {
        portrait.append(el('span', 'league-award-portrait-empty', trainer.name.slice(0, 1)));
      }
      const roster = el('div', 'league-award-roster');
      for (const entry of trainer.roster.slice(0, 6)) {
        const frame = el('div', 'league-award-roster-frame');
        this.mountSprite(frame, entry, false, 'none', 124);
        roster.append(frame);
      }
      wrap.append(portrait, el('p', 'league-award-name', trainer.name), roster);
      this.visual.append(wrap);
      return;
    }
    if (scene === 'promotions') {
      const box = el('div', 'league-award-promotion');
      box.append(el('p', 'league-award-promotion-label', '승격 트레이너'));
      box.append(el('p', 'league-award-promotion-names', this.data.promotions.join(' · ')));
      this.visual.append(box);
    }
  }

  private mountSprite(
    container: HTMLElement,
    entry: RosterEntry,
    shiny: boolean,
    gender: Gender,
    targetHeight: number,
  ): void {
    void loadSpriteSet(entry, shiny, gender === 'female').then((set) => {
      if (!container.isConnected) return;
      const anim = set.anims.Idle;
      const art = el('div', 'league-award-art');
      const sheet = document.createElement('img');
      sheet.className = 'league-award-sheet';
      sheet.src = anim.image.src;
      sheet.alt = '';
      sheet.draggable = false;
      art.append(sheet);
      const scale = targetHeight / Math.max(1, anim.meta.frameHeight);
      const state: SpriteState = { img: sheet, anim, scale, tick: 0, frame: -1 };
      this.anims.push(state);
      this.paint(state);
      container.replaceChildren(art);
      this.startAnim();
    }).catch(() => undefined);
  }

  private paint(state: SpriteState): void {
    const art = state.img.parentElement;
    if (!art) return;
    const { frameWidth, frameHeight } = state.anim.meta;
    const width = frameWidth * state.scale;
    const height = frameHeight * state.scale;
    art.style.width = `${width}px`;
    art.style.height = `${height}px`;
    state.img.style.width = `${state.anim.image.naturalWidth * state.scale}px`;
    state.img.style.height = `${state.anim.image.naturalHeight * state.scale}px`;
    state.img.style.transform = `translate(${-state.frame * width}px, 0)`;
  }

  private startAnim(): void {
    if (this.raf) return;
    this.last = performance.now();
    const step = (now: number): void => {
      if (!this.root.isConnected || this.anims.length === 0) {
        this.raf = 0;
        return;
      }
      const dt = Math.min(80, now - this.last);
      this.last = now;
      for (const state of this.anims) {
        const total = Math.max(1, state.anim.meta.totalTicks);
        state.tick = (state.tick + dt / (1000 / 60)) % total;
        const starts = state.anim.meta.frameStarts;
        let frame = starts.length - 1;
        while (frame > 0 && starts[frame] > state.tick) frame--;
        if (frame === state.frame) continue;
        state.frame = Math.max(0, frame);
        this.paint(state);
      }
      this.raf = window.requestAnimationFrame(step);
    };
    this.raf = window.requestAnimationFrame(step);
  }
}

function subject(name: string): string {
  const code = name.charCodeAt(name.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return '이';
  return (code - 0xac00) % 28 > 0 ? '이' : '가';
}

function joinNames(names: string[]): string {
  if (names.length === 0) return '없음';
  if (names.length === 1) return names[0];
  let out = names[0];
  for (let index = 1; index < names.length; index += 1) {
    const prev = names[index - 1];
    const code = prev.charCodeAt(prev.length - 1);
    const batchim = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 > 0;
    out += `${batchim ? '과' : '와'} ${names[index]}`;
  }
  return out;
}

function nextLeagueName(leagueKo: string): string {
  if (leagueKo.includes('주니어')) return '슈퍼 리그';
  if (leagueKo.includes('슈퍼')) return '하이퍼 리그';
  if (leagueKo.includes('하이퍼')) return '마스터 리그';
  if (leagueKo.includes('마스터')) return '브레이브 리그';
  return '상위 리그';
}

/** '상금으로 10,000G와 은색병뚜껑을 수여합니다!' (도구가 없으면 상금만) */
function prizeText(money: number, item?: string): string {
  const gold = `${money.toLocaleString('ko-KR')}G`;
  if (!item) return `상금으로 ${gold}를 수여합니다!`;
  const last = item.charCodeAt(item.length - 1);
  const object = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 > 0 ? '을' : '를';
  return `상금으로 ${gold}와 ${item}${object} 수여합니다!`;
}
