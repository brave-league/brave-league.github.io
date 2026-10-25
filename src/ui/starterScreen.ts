// 첫 시작 화면: '어떤 파트너를 고를까?' (로그인·게스트로 처음 들어왔을 때 한 번만).
// - 로그인 배경(08_monochrome) 위에 1~9세대 스타팅 포켓몬을 세대 순서대로 한 줄에 3마리씩(풀·불꽃·물) 늘어놓는다.
//   넘치면 목록이 세로로 스크롤된다. 맨 밑에는 '운명의 포켓몬'(물음표) 칸.
// - 스타팅 포켓몬을 누르면 스카이 확인창으로 한 번 묻고, '운명의 포켓몬'은 경고창을 띄운 뒤
//   진화 전·전설/환상/울트라비스트 제외 후보(data/starters.json randomPool)에서 무작위로 한 마리를 준다.
// - 받으면 초상화를 2배로 띄우고 후광과 'ㅇㅇ을(를) 받았다!'를 보여 준다. 오른쪽 아래 '다음으로'를 누르면 onDone (전투 튜토리얼로).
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

export interface StarterScreenOptions {
  starters: StarterData;
  roster: RosterEntry[];
  /** '다음으로'를 눌렀을 때 (받은 포켓몬) */
  onDone: (partner: RosterEntry) => void | Promise<void>;
}

export class StarterScreen {
  readonly root = el('div', 'starter-screen');
  private readonly byKey: Map<string, RosterEntry>;
  private readonly pick = el('div', 'starter-pick');
  private readonly reveal = el('div', 'starter-reveal');
  private busy = false;

  constructor(private readonly options: StarterScreenOptions) {
    this.byKey = new Map(options.roster.map((entry) => [entry.key, entry]));
    this.root.style.backgroundImage = `url("${ASSET_BASE}ui/brave/login.png")`;
    useSkyArt(this.root);
    this.root.setAttribute('aria-label', '첫 파트너 고르기');

    const title = el('h1', 'starter-title', '어떤 파트너를 고를까?');
    const list = el('div', 'starter-list');
    const grid = el('div', 'starter-grid');
    options.starters.starters.forEach((row, gen) => {
      for (const key of row) {
        const entry = this.byKey.get(key);
        if (entry) grid.append(this.card(entry, gen + 1));
      }
    });
    // 맨 밑 가운데: 운명의 포켓몬 (물음표)
    const mystery = el('button', 'starter-card starter-card--mystery');
    mystery.type = 'button';
    mystery.dataset.mystery = '1';
    mystery.append(
      el('span', 'starter-portrait starter-portrait--mystery', '?'),
      el('span', 'starter-name', '운명의 포켓몬'),
    );
    mystery.addEventListener('click', () => void this.chooseMystery());
    grid.append(mystery);
    list.append(grid);
    this.pick.append(title, list);

    this.reveal.hidden = true;
    this.root.append(this.pick, this.reveal);
    document.body.append(this.root);
  }

  close(): void {
    this.root.remove();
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
