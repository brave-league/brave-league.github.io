// 홈 왼쪽 위 톱니바퀴 → 설정 팝업 (2026-10-23).
// 배경음·효과음·울음소리 슬라이더는 sound.ts 의 전역 볼륨에 연결한다. 울음소리는 아직 재생원이 없다.
// [타이틀로]는 세이브를 지우지 않고, [세이브 초기화]만 예/아니오 두 번 확인 후 지운다.
// [구글 계정으로 세이브 이전]은 게스트일 때만 (onTransferToGoogle 를 넘길 때만) 초기화 위에 보인다 (2026-10-29).
import { ASSET_BASE } from '../assets/roster';
import { clampVolume, loadMasterAudio, saveMasterAudio, sound, type MasterAudio } from '../app/sound';
import { setShowOnlineCount, showOnlineCount } from '../app/displayPrefs';
import { el } from './dom';
import { confirmSky, skyButton, useSkyArt } from './skyDialog';
import './settingsPopup.css';

export interface SettingsPopupOptions {
  /** 로그인 화면용: 사운드 슬라이더만 보여 준다 */
  soundOnly?: boolean;
  onTitle?: () => void | Promise<void>;
  onReset?: () => void | Promise<void>;
  /** 복구 코드를 넣었을 때 (2026-10-26). 결과 문구를 돌려준다. 없으면 입력칸을 만들지 않는다 */
  onRepairCode?: (code: string) => Promise<string>;
  /** 게스트만: 구글 계정으로 세이브 이전 (src/app/guestTransfer.ts). 없으면 버튼을 만들지 않는다 */
  onTransferToGoogle?: () => void | Promise<void>;
  /** 챔피언만 엔딩 크레딧 다시 보기 */
  canReplayEnding?: boolean;
  onReplayEnding?: () => void | Promise<void>;
}

export class SettingsPopup {
  readonly root: HTMLElement;
  private busy = false;
  private audio = loadMasterAudio();

  constructor(private readonly options: SettingsPopupOptions) {
    this.root = el('div', 'settings-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '설정');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.root.querySelector<HTMLButtonElement>('[data-action="settings-close"]')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private render(): void {
    const soundOnly = this.options.soundOnly === true;
    const panel = el('section', `settings-panel${soundOnly ? ' is-sound-only' : ''}`);
    const head = el('header', 'settings-head');
    const title = el('div', 'settings-title-wrap');
    const gear = document.createElement('img');
    gear.className = 'settings-gear';
    gear.src = `${ASSET_BASE}ui/home/gear.png`;
    gear.alt = '';
    gear.draggable = false;
    title.append(gear, el('h2', 'settings-title', '설정'));
    const close = skyButton('닫기', 'settings-close-button');
    close.dataset.action = 'settings-close';
    close.addEventListener('click', () => this.close());
    head.append(title, close);

    const body = el('div', 'settings-body');
    body.append(
      this.slider('bgm', '배경음'),
      this.slider('sfx', '효과음'),
      this.slider('cry', '울음소리'),
      // '음원이 없으면 조용히 넘어갑니다…' 안내는 사용자 요청으로 뺐다 (2026-10-28)
      this.onlineToggle(),
    );

    const actions = el('div', 'settings-actions');
    const titleButton = skyButton('타이틀로', 'is-title');
    titleButton.dataset.action = 'settings-title';
    titleButton.addEventListener('click', () => {
      if (this.busy) return;
      this.close();
      void this.options.onTitle?.();
    });
    actions.append(titleButton);
    const reset = el('button', 'settings-reset', '세이브 초기화');
    reset.type = 'button';
    reset.dataset.action = 'settings-reset';
    reset.addEventListener('click', () => void this.confirmReset());

    panel.append(head, body);
    if (!soundOnly && this.options.onRepairCode) panel.append(this.repairRow());
    if (!soundOnly) panel.append(actions);
    if (!soundOnly && this.options.onReplayEnding) {
      const ending = el('button', `settings-ending${this.options.canReplayEnding ? '' : ' is-locked'}`, this.options.canReplayEnding ? '엔딩 크레딧 다시 보기' : '엔딩 크레딧 (챔피언 전용)');
      ending.type = 'button';
      ending.dataset.action = 'settings-ending';
      ending.disabled = !this.options.canReplayEnding;
      ending.setAttribute('aria-disabled', String(!this.options.canReplayEnding));
      ending.addEventListener('click', () => {
        if (!this.options.canReplayEnding || this.busy) return;
        this.close();
        void this.options.onReplayEnding?.();
      });
      panel.append(ending);
    }
    if (!soundOnly && this.options.onTransferToGoogle) {
      const transfer = el('button', 'settings-transfer', '구글 계정으로 세이브 이전');
      transfer.type = 'button';
      transfer.dataset.action = 'settings-transfer';
      transfer.addEventListener('click', () => {
        if (this.busy) return;
        this.close();
        void this.options.onTransferToGoogle?.();
      });
      panel.append(transfer);
    }
    if (!soundOnly) panel.append(reset);
    this.root.replaceChildren(panel);
  }

  /** 복구 코드 입력칸 (안내받은 유저만 쓴다) */
  private repairRow(): HTMLElement {
    const wrap = el('div', 'settings-repair');
    const row = el('div', 'settings-repair-row');
    const label = el('label', 'settings-repair-label', '복구 코드');
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'settings-repair-input';
    input.id = 'settings-repair-code';
    input.dataset.setting = 'repair-code';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.maxLength = 32;
    input.placeholder = '안내받은 코드를 입력하세요';
    label.setAttribute('for', input.id);
    const apply = el('button', 'settings-repair-apply', '적용');
    apply.type = 'button';
    apply.dataset.action = 'settings-repair';
    const message = el('p', 'settings-repair-message');
    message.setAttribute('role', 'status');
    const submit = async (): Promise<void> => {
      const code = input.value.trim();
      if (!code || this.busy) return;
      this.busy = true;
      apply.disabled = true;
      try {
        message.textContent = await this.options.onRepairCode!(code);
      } catch (error) {
        message.textContent = `복구하지 못했습니다: ${(error as Error).message}`;
      } finally {
        this.busy = false;
        apply.disabled = false;
      }
    };
    apply.addEventListener('click', () => void submit());
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void submit();
      }
      // 입력 중 키가 목장(이동 키 등)으로 번지지 않게
      event.stopPropagation();
    });
    row.append(label, input, apply);
    wrap.append(row, message);
    return wrap;
  }

  /** 접속자 수 표시 켜기/끄기 (2026-10-29 사용자): 끄면 이 기기의 로그인 화면에서 'N명 접속 중'을 숨긴다 */
  private onlineToggle(): HTMLElement {
    const row = el('div', 'settings-slider-row settings-toggle-row');
    const toggle = el('button', 'settings-toggle');
    toggle.type = 'button';
    toggle.dataset.setting = 'show-online';
    toggle.setAttribute('role', 'switch');
    const paint = (on: boolean): void => {
      toggle.classList.toggle('is-on', on);
      toggle.setAttribute('aria-checked', String(on));
      toggle.textContent = on ? 'ON' : 'OFF';
    };
    paint(showOnlineCount());
    toggle.addEventListener('click', () => {
      const next = !showOnlineCount();
      setShowOnlineCount(next);
      paint(next);
    });
    row.append(el('span', 'settings-slider-label', '접속자 수'), el('span', 'settings-toggle-note', '로그인 화면에 “N명 접속 중” 표시'), toggle);
    return row;
  }

  private slider(key: keyof MasterAudio, label: string): HTMLElement {
    const row = el('label', 'settings-slider-row');
    const value = this.audio[key];
    const text = el('span', 'settings-slider-label', label);
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '1';
    input.value = String(value);
    input.className = 'settings-range';
    input.dataset.setting = key;
    input.setAttribute('aria-label', label);
    const out = el('output', 'settings-value', String(value));
    out.setAttribute('for', `settings-${key}`);
    out.dataset.value = key;
    input.id = `settings-${key}`;
    input.addEventListener('input', () => {
      const next = clampVolume(input.value);
      out.textContent = String(next);
      this.audio = { ...this.audio, [key]: next };
      sound.setMaster(key, next);
      saveMasterAudio(this.audio);
    });
    row.append(text, input, out);
    return row;
  }

  private async confirmReset(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const first = await confirmSky(
        '세이브를 초기화하면 다시 되돌릴 수 없습니다. 정말로 하시겠습니까?',
        document.body,
        { yes: '예', no: '아니오' },
      );
      if (!first) return;
      const second = await confirmSky('세이브 초기화에 동의하십니까?', document.body, {
        yes: '예',
        no: '아니오',
      });
      if (!second) return;
      this.close();
      await this.options.onReset?.();
    } finally {
      this.busy = false;
    }
  }
}



