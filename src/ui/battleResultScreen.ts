// 프리배틀 결과: 승패, 획득 경험치 게이지, 레벨업·새 기술을 보여 주고 확인을 받는다.
import { portraitUrl, type RosterEntry } from '../assets/roster';
import type { BattleRewardRow, WildOpponent } from '../app/freeBattle';
import { DATA } from '../game/data';
import { EXP_LEVEL_MAX, expProgress } from '../game/exp';
import { josa } from './starterScreen';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import './battleLobby.css';

export interface BattleResultOptions {
  win: boolean;
  draw: boolean;
  wilds: WildOpponent[];
  rows: BattleRewardRow[];
  /** 상대가 준 경험치 합 (출전 수로 나누기 전) */
  totalGain: number;
  byKey: Map<string, RosterEntry>;
  saveError?: string;
  /** 타이틀 매치 결과면 (2026-10-21): 매치 이름·첫 클리어 골드·연습 경기 여부 */
  title?: { name: string; gold: number; practice: boolean };
  /** 친선전·리그 결과면 (2026-10-21): 상대 트레이너 이름·보상 (패배·무승부는 0, 결승 준우승은 상금). 경험치는 rows·totalGain (2026-10-27) */
  friendly?: { name: string; gold: number };
  /** 스토리 배틀 결과면 (2026-10-25): 상대 이름. 골드 보상 줄 없이 경험치만 보인다 */
  story?: { name: string };
  /** 온라인 리그 시리즈 결과면 (2026-10-30): 상대 이름·판 점수(2-1)·점수 변화. 경험치·골드 없음 (null 이면 서버에 못 올림) */
  online?: { name: string; score: string; delta: number | null; rating: number | null };
  onConfirm: () => Promise<void> | void;
}

export class BattleResultScreen {
  readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly options: BattleResultOptions;
  private busy = false;
  private error: string;
  private headingId = `battle-result-${Math.random().toString(36).slice(2, 8)}`;

  constructor(options: BattleResultOptions) {
    this.options = options;
    this.error = options.saveError ?? '';
    this.root = el('div', 'sky-scene-backdrop');
    useSkyArt(this.root);
    this.root.hidden = true;
    this.panel = el('section', 'sky-scene is-result');
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-labelledby', this.headingId);
    this.root.append(this.panel);
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => event.stopPropagation());
  }

  show(): void {
    if (this.root.isConnected) return;
    document.body.append(this.root);
    this.root.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
    this.render(true);
  }

  close(): void {
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
  }

  private onKey = (event: KeyboardEvent): void => {
    // 결과 창은 확인을 눌러야 닫힌다. Esc 로 실수로 닫히지 않게 한다.
    if (event.code === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  private render(animate = false): void {
    const head = el('header', 'sky-scene-head');
    const titleMatch = this.options.title;
    const friendly = this.options.friendly;
    const story = this.options.story;
    const online = this.options.online;
    const kicker = el('p', 'sky-scene-kicker', online ? '온라인 리그 결과' : story ? '배틀 결과' : friendly ? '친선전 결과' : titleMatch ? '타이틀 매치 결과' : '프리배틀 결과');
    // 타이틀 매치에서 이기면 '<매치 이름> 클리어!' (2026-10-21)
    const titleText = this.options.draw
      ? '무승부'
      : this.options.win
        ? friendly
          ? '승리!'
          : titleMatch
            ? `${titleMatch.name} 클리어!`
            : '승리!'
        : '패배…';
    const title = el('h2', 'sky-scene-title', titleText);
    title.id = this.headingId;
    title.classList.add(this.options.win ? 'is-win' : this.options.draw ? 'is-draw' : 'is-lose');
    const lead = el(
      'p',
      'sky-scene-lead',
      // 친선전·리그: 보상 + 이긴 판들의 경험치 (2026-10-27). 타이틀 매치: 보상 정보만. 프리배틀·스토리: 경험치.
      online
        ? online.delta === null
          ? `시리즈 ${online.score} · 점수를 올리지 못했습니다`
          : `시리즈 ${online.score} · 점수 ${online.delta >= 0 ? '+' : ''}${online.delta} → ${online.rating ?? '?'}점`
        : story
        ? this.options.win && this.options.totalGain > 0
          ? `경험치 ${this.options.totalGain.toLocaleString()} EXP 를 얻었습니다.`
          : ''
        : friendly
        ? [
            this.options.win
              ? `승리 보상 ${friendly.gold.toLocaleString('ko-KR')} G`
              : friendly.gold > 0
                ? `보상 ${friendly.gold.toLocaleString('ko-KR')} G`
                : '보상 없음 — 이겨야 1,000 G를 받습니다.',
            this.options.totalGain > 0 ? `경험치 ${this.options.totalGain.toLocaleString()} EXP` : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : titleMatch
          ? !this.options.win
            ? '보상 없음 — 이기면 첫 클리어 보상을 받습니다.'
            : titleMatch.practice
              ? '연습 경기 — 이미 클리어한 매치라 보상이 없습니다.'
              : `보상 ${titleMatch.gold.toLocaleString('ko-KR')} G`
          : this.options.win
            ? this.options.rows.some((row) => row.gain > 0)
              ? `야생 경험치 ${this.options.totalGain.toLocaleString()} EXP 를 ${this.options.rows.length}마리로 나눠 받았습니다.`
              : '이미 최대 레벨입니다.'
            : '이기면 경험치를 얻습니다.',
    );
    lead.hidden = !lead.textContent;
    lead.dataset.reward = friendly
      ? this.options.win
        ? String(friendly.gold)
        : '0'
      : titleMatch && this.options.win && !titleMatch.practice
        ? String(titleMatch.gold)
        : '0';
    head.append(kicker, title, lead);
    if (online) {
      const names = this.options.wilds.map((wild) => `${wild.entry.ko} Lv.${wild.level}`).join(' · ');
      head.append(el('p', 'sky-scene-sub', `${josa(online.name, '과', '와')}의 온라인 리그: ${names}`));
    } else if (story) {
      const names = this.options.wilds.map((wild) => `${wild.entry.ko} Lv.${wild.level}`).join(' · ');
      head.append(el('p', 'sky-scene-sub', `${josa(story.name, '과', '와')}의 배틀: ${names}`));
    } else if (friendly) {
      const names = this.options.wilds.map((wild) => `${wild.entry.ko} Lv.${wild.level}`).join(' · ');
      head.append(el('p', 'sky-scene-sub', `${friendly.name}와의 친선전: ${names}`));
    } else if (titleMatch) {
      const names = this.options.wilds.map((wild) => `${wild.entry.ko} Lv.${wild.level}`).join(' · ');
      head.append(el('p', 'sky-scene-sub', `${titleMatch.name}: ${names}`));
    } else if (this.options.wilds.length > 0) {
      const names = this.options.wilds.map((wild) => `${wild.entry.ko} Lv.${wild.level}`).join(' · ');
      head.append(el('p', 'sky-scene-sub', `상대: 야생 ${names}`));
    }

    const body = el('div', 'sky-scene-body');
    const list = el('div', 'sky-result-list');
    for (const row of this.options.rows) {
      list.append(this.renderRow(row, animate));
    }
    body.append(list);
    if (this.error) body.append(el('p', 'sky-scene-error', this.error));

    const foot = el('footer', 'sky-scene-foot');
    const confirm = skyButton('확인', 'is-primary');
    confirm.dataset.action = 'confirm';
    confirm.disabled = this.busy;
    confirm.textContent = this.busy ? '저장하는 중…' : '확인';
    confirm.addEventListener('click', () => void this.confirm());
    foot.append(confirm);

    this.panel.replaceChildren(head, body, foot);
    this.panel.scrollTop = 0;
    if (!this.busy) confirm.focus({ preventScroll: true });
  }

  private renderRow(row: BattleRewardRow, animate: boolean): HTMLElement {
    const entry = this.options.byKey.get(row.speciesKey);
    const item = el('div', 'sky-result-row');
    const face = document.createElement('span');
    face.className = 'sky-result-face';
    if (entry) {
      const img = document.createElement('img');
      img.src = portraitUrl(entry, row.shiny, row.gender === 'female');
      img.alt = '';
      img.draggable = false;
      face.append(img);
    }
    const info = el('div', 'sky-result-info');
    const nameLine = el('div', 'sky-result-name-line');
    nameLine.append(el('strong', 'sky-result-name', row.name));
    // 등급 성장 제한에 닿았는지 (넘친 경험치는 버려진다, src/app/freeBattle.ts)
    const atCap = row.afterLevel >= Math.min(row.levelCap ?? EXP_LEVEL_MAX, EXP_LEVEL_MAX);
    const levelText =
      row.afterLevel > row.beforeLevel
        ? `Lv.${row.beforeLevel} → Lv.${row.afterLevel}`
        : atCap
          ? `Lv.${row.afterLevel} (${row.afterLevel >= EXP_LEVEL_MAX ? '최대' : '제한'})`
          : `Lv.${row.afterLevel}`;
    nameLine.append(el('span', 'sky-result-level', levelText));
    // 레벨이 올랐으면 눈에 띄게 '레벨 업!' (2026-10-26 사용자 지시)
    if (row.afterLevel > row.beforeLevel) nameLine.append(el('span', 'sky-result-levelup', '레벨 업!'));
    if (row.newMoves.length > 0) {
      const names = row.newMoves.map((id) => DATA.moves[id]?.ko ?? id).join(', ');
      nameLine.append(el('span', 'sky-result-new', `새 기술: ${names}`));
    }
    const progress = entry ? expProgress(entry.no, row.afterExp) : { ratio: 0, into: 0, need: 0 };
    const bar = el('div', 'sky-exp-bar');
    const fill = el('span', 'sky-exp-fill');
    fill.style.width = '0%';
    bar.append(fill);
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', String(Math.max(1, progress.need)));
    bar.setAttribute('aria-valuenow', String(progress.into));
    const numbers = el(
      'div',
      'sky-result-numbers',
      `${progress.into.toLocaleString()} / ${progress.need > 0 ? progress.need.toLocaleString() : '최대'}`,
    );
    const gain = el(
      'span',
      'sky-result-gain',
      row.gain > 0
        ? `+${row.gain.toLocaleString()} EXP`
        : row.afterLevel >= EXP_LEVEL_MAX
          ? '최대 레벨'
          : atCap
            ? `레벨 제한 (${row.capRank} Lv.${row.levelCap})`
            : '+0 EXP',
    );
    info.append(nameLine, bar, numbers);
    item.append(face, info, gain);
    const target = `${Math.round(progress.ratio * 1000) / 10}%`;
    if (animate) {
      requestAnimationFrame(() => {
        fill.style.width = target;
      });
    } else {
      fill.style.width = target;
    }
    return item;
  }

  private async confirm(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.render();
    try {
      await this.options.onConfirm();
      this.close();
    } catch (error) {
      console.error('배틀 결과를 저장하지 못했습니다', error);
      this.busy = false;
      this.error = error instanceof Error ? error.message : '결과를 저장하지 못했습니다.';
      this.render();
    }
  }
}
