// 첫 시작 화면: '어떤 파트너를 고를까?' (로그인·게스트로 처음 들어왔을 때 한 번만).
// - 로그인 배경(08_monochrome) 위에 1~9세대 스타팅 포켓몬을 세대 순서대로 한 줄에 3마리씩(풀·불꽃·물) 늘어놓는다.
//   넘치면 목록이 세로로 스크롤된다. 맨 밑에는 '운명의 포켓몬'(물음표) 칸.
// - 스타팅 포켓몬을 누르면 스카이 확인창으로 한 번 묻고, '운명의 포켓몬'은 경고창을 띄운 뒤
//   진화 전·전설/환상/울트라비스트 제외 후보(data/starters.json randomPool)에서 무작위로 한 마리를 준다.
// - 받으면 초상화를 2배로 띄우고 후광과 'ㅇㅇ을(를) 받았다!'를 보여 준다. 오른쪽 아래 '다음으로'를 누르면 onDone (전투 튜토리얼로).
// 2026-10-26 (사용자 지시): 먼저 탐험 화면 같은 세로 카드 3장 중 하나를 고른다 (그림 버튼, 이름은 그림 밑).
// - 브레이브 스타팅: 가라르 파오리 / 티고라스 / 멍파치 초상화 중 하나
// - 오리지널 스타팅: 1~9세대 스타팅 27마리 + 피카츄 (원래 목록)
// - 운명의 스타팅: 원래 '운명의 포켓몬' 경고창 → 무작위 한 마리
//   목록 화면에서는 왼쪽 아래 [뒤로](또는 Esc)로 카드 고르기로 돌아간다.
import { ASSET_BASE, portraitUrl, type RosterEntry } from '../assets/roster';
import type { StarterData } from '../assets/starters';
import { el } from './dom';
import { confirmSky, skyButton, useSkyArt } from './skyDialog';
import './starterScreen.css';

/** '운명의 포켓몬' 경고창 문구 */
export const MYSTERY_MESSAGE =
  '전설/환상/울트라비스트를 제외한 모든 포켓몬 중\n랜덤으로 한 마리를 받습니다.\n진행하시겠습니까?';

/** 이름 끝 글자의 받침에 맞춰 조사를 붙인다 (을/를, 이/가 …). 한글이 아니면 받침 없는 쪽. */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `${word}${hasFinal ? withFinal : withoutFinal}`;
}

/** 브레이브 스타팅: 가라르 파오리 · 티고라스 · 멍파치 (roster key) */
export const BRAVE_STARTERS = ['0083-0001', '0696', '0835'] as const;
/** 오리지널 스타팅 목록 맨 밑에 덧붙이는 포켓몬: 피카츄 */
export const ORIGINAL_EXTRA = ['0025'] as const;

type StartMode = 'brave' | 'original' | 'mystery';

const MODE_CARDS: { id: StartMode; ko: string; art: string }[] = [
  { id: 'brave', ko: '브레이브 스타팅', art: 'bravecard.webp' },
  { id: 'original', ko: '오리지널 스타팅', art: 'original.webp' },
  { id: 'mystery', ko: '운명의 스타팅', art: 'unknowncard.png' },
];

/** 카드 그림 주소 (스타팅 화면을 열기 전에 미리 받아 둘 때도 쓴다) */
export function startingCardUrls(): string[] {
  return MODE_CARDS.map((card) => `${ASSET_BASE}ui/starting/${card.art}`);
}

export interface StarterScreenOptions {
  starters: StarterData;
  roster: RosterEntry[];
  /** '다음으로'를 눌렀을 때 (받은 포켓몬) */
  onDone: (partner: RosterEntry) => void | Promise<void>;
}

export class StarterScreen {
  readonly root = el('div', 'starter-screen');
  private readonly byKey: Map<string, RosterEntry>;
  private readonly modes = el('div', 'starter-pick starter-modes');
  private readonly pick = el('div', 'starter-pick');
  private readonly reveal = el('div', 'starter-reveal');
  private busy = false;

  constructor(private readonly options: StarterScreenOptions) {
    this.byKey = new Map(options.roster.map((entry) => [entry.key, entry]));
    this.root.style.backgroundImage = `url("${ASSET_BASE}ui/brave/login.png")`;
    useSkyArt(this.root);
    this.root.setAttribute('aria-label', '첫 파트너 고르기');

    // 1단계: 스타팅 종류 카드 3장
    const modeTitle = el('h1', 'starter-title', '어떤 스타팅으로 시작할까?');
    const cards = el('div', 'starter-mode-cards');
    for (const mode of MODE_CARDS) {
      const card = el('button', `starter-mode-card is-${mode.id}`);
      card.type = 'button';
      card.dataset.startMode = mode.id;
      const art = el('span', 'starter-mode-art');
      const img = document.createElement('img');
      img.src = `${ASSET_BASE}ui/starting/${mode.art}`;
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      art.append(img);
      card.append(art, el('span', 'starter-mode-name', mode.ko));
      card.addEventListener('click', () => void this.chooseMode(mode.id));
      cards.append(card);
    }
    this.modes.append(modeTitle, cards);

    // 2단계: 고른 종류의 포켓몬 목록 (브레이브 3마리 / 오리지널 28마리)
    this.pick.hidden = true;
    this.root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !this.pick.hidden && !this.busy) {
        event.preventDefault();
        this.showModes();
      }
    });

    this.reveal.hidden = true;
    this.root.append(this.modes, this.pick, this.reveal);
    document.body.append(this.root);
  }

  close(): void {
    this.root.remove();
  }

  private async chooseMode(mode: StartMode): Promise<void> {
    if (this.busy) return;
    if (mode === 'mystery') {
      await this.chooseMystery();
      return;
    }
    const keys =
      mode === 'brave'
        ? [...BRAVE_STARTERS]
        : [...this.options.starters.starters.flat(), ...ORIGINAL_EXTRA];
    const title = el('h1', 'starter-title', mode === 'brave' ? '브레이브 스타팅' : '어떤 파트너를 고를까?');
    const list = el('div', 'starter-list');
    const grid = el('div', `starter-grid is-${mode}`);
    // 오리지널은 세대 순서대로 한 줄에 3마리(풀·불꽃·물), 맨 밑 가운데에 피카츄
    keys.forEach((key, index) => {
      const entry = this.byKey.get(key);
      if (!entry) return;
      const card = this.card(entry, mode === 'original' ? Math.floor(index / 3) + 1 : 0);
      if (mode === 'original' && (ORIGINAL_EXTRA as readonly string[]).includes(key)) card.classList.add('starter-card--extra');
      grid.append(card);
    });
    list.append(grid);
    const back = skyButton('뒤로', 'starter-back');
    back.dataset.action = 'starter-back';
    back.addEventListener('click', () => {
      if (!this.busy) this.showModes();
    });
    this.pick.dataset.mode = mode;
    this.pick.replaceChildren(title, list, back);
    this.modes.hidden = true;
    this.pick.hidden = false;
    back.focus({ preventScroll: true });
  }

  private showModes(): void {
    this.pick.hidden = true;
    this.pick.replaceChildren();
    this.modes.hidden = false;
  }

  private card(entry: RosterEntry, gen: number): HTMLButtonElement {
    const card = el('button', 'starter-card');
    card.type = 'button';
    card.dataset.key = entry.key;
    card.dataset.gen = String(gen);
    const portrait = el('img', 'starter-portrait');
    portrait.src = portraitUrl(entry);
    portrait.alt = '';
    portrait.draggable = false;
    portrait.decoding = 'async';
    card.append(portrait, el('span', 'starter-name', entry.ko));
    card.addEventListener('click', () => void this.chooseStarter(entry));
    return card;
  }

  private async chooseStarter(entry: RosterEntry): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const ok = await confirmSky(`${josa(entry.ko, '을', '를')} 파트너로 고를까요?`, this.root);
    this.busy = false;
    if (ok) this.showReveal(entry);
  }

  private async chooseMystery(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const ok = await confirmSky(MYSTERY_MESSAGE, this.root);
    this.busy = false;
    if (!ok) return;
    const pool = this.options.starters.randomPool.filter((key) => this.byKey.has(key));
    const entry = this.byKey.get(pool[Math.floor(Math.random() * pool.length)]);
    if (entry) this.showReveal(entry);
  }

  /** 받기 연출: 목록을 걷고 초상화 2배 + 후광 + 'ㅇㅇ을(를) 받았다!' + '다음으로' */
  private showReveal(entry: RosterEntry): void {
    this.pick.hidden = true;
    this.modes.hidden = true;
    this.reveal.dataset.key = entry.key;
    const stage = el('div', 'starter-reveal-stage');
    const halo = el('div', 'starter-halo');
    halo.append(el('div', 'starter-halo-rays'), el('div', 'starter-halo-glow'));
    const portrait = el('img', 'starter-reveal-portrait');
    portrait.src = portraitUrl(entry);
    portrait.alt = entry.ko;
    portrait.draggable = false;
    portrait.decoding = 'async';
    stage.append(halo, portrait);
    const message = el('p', 'starter-reveal-message', `${josa(entry.ko, '을', '를')} 받았다!`);
    const go = skyButton('다음으로', 'starter-go');
    go.addEventListener('click', async () => {
      if (this.busy) return;
      this.busy = true;
      go.disabled = true;
      try {
        await this.options.onDone(entry);
      } finally {
        this.busy = false;
        go.disabled = false;
      }
    });
    this.reveal.replaceChildren(stage, message, go);
    this.reveal.hidden = false;
    go.focus({ preventScroll: true });
  }
}
