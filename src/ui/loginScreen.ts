import { ASSET_BASE } from '../assets/roster';
import './loginScreen.css';

export interface LoginScreenOptions {
  /** '게스트로 플레이'를 골랐을 때 (지금은 화면을 닫는 것 말고 하는 일이 없다) */
  onGuest?: () => void;
}

/**
 * 사이트에 들어오면 가장 먼저 덮는 로그인 화면.
 * 지금은 비주얼만 있고, '게스트로 플레이'를 누르면 게임 화면이 드러난다.
 * 로그인·등록은 아직 기능이 없어서 준비 중 안내만 보여 준다.
 */
export class LoginScreen {
  private readonly root: HTMLElement;
  private readonly status: HTMLElement;
  private readonly guestButton: HTMLButtonElement;
  private readonly options: LoginScreenOptions;
  private ready = false;
  private pendingGuest = false;
  private closed = false;

  constructor(options: LoginScreenOptions = {}) {
    this.options = options;
    this.root = document.createElement('div');
    this.root.id = 'login-screen';
    this.root.className = 'login-screen';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '로그인');
    // 배경 그림은 BASE_URL 을 타는 ASSET_BASE 로 넣는다 (GitHub Pages 하위 경로·Electron 모두 같은 규칙).
    this.root.style.backgroundImage = `url("${ASSET_BASE}ui/title-screen.png")`;
    this.root.innerHTML = `
      <div class="login-content">
        <div class="login-logo-wrap">
          <img
            class="login-logo"
            src="${ASSET_BASE}ui/title-logo.png"
            alt="포켓몬 브레이브 리그"
            draggable="false"
          />
        </div>
        <form class="login-panel" novalidate>
          <span class="login-pixel login-pixel-tl" aria-hidden="true"></span>
          <span class="login-pixel login-pixel-tr" aria-hidden="true"></span>
          <span class="login-pixel login-pixel-bl" aria-hidden="true"></span>
          <span class="login-pixel login-pixel-br" aria-hidden="true"></span>
          <label class="login-field">
            <svg class="login-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="8" r="3.5" stroke="currentColor" stroke-width="1.8" />
              <path
                d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
              />
            </svg>
            <input
              class="login-input"
              id="login-id"
              name="username"
              type="text"
              placeholder="아이디"
              aria-label="아이디"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              maxlength="32"
            />
          </label>
          <label class="login-field">
            <svg class="login-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect
                x="5"
                y="10"
                width="14"
                height="10"
                rx="2"
                stroke="currentColor"
                stroke-width="1.8"
              />
              <path
                d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
              />
              <circle cx="12" cy="15" r="1" fill="currentColor" />
            </svg>
            <input
              class="login-input"
              id="login-password"
              name="password"
              type="password"
              placeholder="비밀번호"
              aria-label="비밀번호"
              autocomplete="current-password"
              maxlength="64"
            />
          </label>
          <button class="login-button login-button-primary" type="submit">로그인</button>
          <button class="login-button login-button-secondary" type="button" data-action="register">
            등록
          </button>
          <button class="login-button login-button-guest" type="button" data-action="guest">
            게스트로 플레이
          </button>
          <p class="login-status" role="status" aria-live="polite"></p>
        </form>
      </div>
    `;
    document.body.append(this.root);
    document.body.classList.add('login-open');

    const status = this.root.querySelector<HTMLElement>('.login-status');
    const guest = this.root.querySelector<HTMLButtonElement>('[data-action="guest"]');
    const form = this.root.querySelector<HTMLFormElement>('.login-panel');
    if (!status || !guest || !form) throw new Error('로그인 화면 DOM 을 만들지 못했습니다');
    this.status = status;
    this.guestButton = guest;

    // 입력 중에 뒤쪽 선택 화면의 키보드 단축키가 같이 반응하지 않게 막는다.
    this.root.addEventListener('keydown', (event) => event.stopPropagation());
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.setStatus('로그인 기능은 준비 중입니다.');
    });
    this.root
      .querySelector<HTMLButtonElement>('[data-action="register"]')
      ?.addEventListener('click', () => this.setStatus('회원가입 기능은 준비 중입니다.'));
    guest.addEventListener('click', () => this.playAsGuest());

    requestAnimationFrame(() => {
      this.root.querySelector<HTMLInputElement>('#login-id')?.focus();
    });
  }

  /** 게임 쪽 준비가 끝났다는 신호. 게스트를 먼저 눌렀으면 그때 화면을 닫는다. */
  markReady(): void {
    if (this.closed) return;
    this.ready = true;
    if (this.pendingGuest) this.close();
  }

  private playAsGuest(): void {
    if (!this.ready) {
      this.pendingGuest = true;
      this.guestButton.disabled = true;
      this.guestButton.textContent = '불러오는 중…';
      this.setStatus('게임을 불러오는 중입니다...');
      return;
    }
    this.options.onGuest?.();
    this.close();
  }

  private setStatus(text: string): void {
    this.status.textContent = text;
  }

  private close(): void {
    if (this.closed) return;
    this.closed = true;
    this.root.classList.add('is-closing');
    document.body.classList.remove('login-open');
    window.setTimeout(() => this.root.remove(), 190);
  }
}

/**
 * 검증용 캡처(개발 서버)만 `?skipLogin=1` 로 로그인 화면을 건너뛴다.
 * 빌드본에서는 주소와 상관없이 항상 로그인 화면을 보여 준다.
 */
export function shouldShowLogin(): boolean {
  if (!import.meta.env.DEV) return true;
  return new URLSearchParams(window.location.search).get('skipLogin') !== '1';
}
