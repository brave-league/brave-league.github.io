import { ASSET_BASE } from '../assets/roster';
import type { AuthProfile } from '../shared/types';
import {
  AuthError,
  clearAuthRedirectUrl,
  readAuthRedirectError,
  type AuthService,
} from '../app/auth';
import './loginScreen.css';

export interface LoginScreenOptions {
  auth: AuthService;
  /** '게스트로 플레이'를 골랐을 때 */
  onGuest?: () => void;
  /** 로그인된 프로필로 게임에 들어갈 때 */
  onSignedIn?: (profile: AuthProfile) => void;
}

/**
 * 사이트에 들어오면 가장 먼저 덮는 로그인 화면.
 * Google 로그인 또는 게스트로 들어가며, 로그인된 세션이 있으면 '이어하기'를 보여 준다.
 * 세이브 연동은 다음 단계에서 onSignedIn 안에서 처리한다.
 */
export class LoginScreen {
  private readonly root: HTMLElement;
  private readonly status: HTMLElement;
  private readonly lead: HTMLElement;
  private readonly googleButton: HTMLButtonElement;
  private readonly guestButton: HTMLButtonElement;
  private readonly continueButton: HTMLButtonElement;
  private readonly switchButton: HTMLButtonElement;
  private readonly auth: AuthService;
  private readonly options: LoginScreenOptions;
  private profile: AuthProfile | null = null;
  private ready = false;
  private pending: 'guest' | 'continue' | null = null;
  private busy = false;
  private closed = false;

  constructor(options: LoginScreenOptions) {
    this.options = options;
    this.auth = options.auth;
    this.root = document.createElement('div');
    this.root.id = 'login-screen';
    this.root.className = 'login-screen';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '로그인');
    this.root.dataset.authConfigured = String(this.auth.configured);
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
        <div class="login-panel">
          <span class="login-pixel login-pixel-tl" aria-hidden="true"></span>
          <span class="login-pixel login-pixel-tr" aria-hidden="true"></span>
          <span class="login-pixel login-pixel-bl" aria-hidden="true"></span>
          <span class="login-pixel login-pixel-br" aria-hidden="true"></span>
          <p class="login-lead"><span data-lead-main>Google 계정으로 시작합니다.</span><span data-lead-sub>별도 비밀번호는 없습니다.</span></p>
          <button class="login-button login-button-primary" type="button" data-action="continue" hidden>
            이어하기
          </button>
          <button class="login-button login-button-google" type="button" data-action="google">
            <svg class="login-google-logo" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
            </svg>
            <span>Google로 로그인</span>
          </button>
          <button class="login-button login-button-guest" type="button" data-action="guest">
            게스트로 플레이
          </button>
          <button class="login-link" type="button" data-action="switch" hidden>
            다른 계정으로 로그인
          </button>
          <p class="login-status" role="status" aria-live="polite"></p>
          <p class="login-note">
            게스트는 이 브라우저에만 저장됩니다.<br />
            로그인하면 다른 기기에서 이어할 수 있어요.
          </p>
          <p class="login-legal">
            <a href="./privacy.html" target="_blank" rel="noreferrer">개인정보 처리방침</a>
            <span aria-hidden="true">·</span>
            <a href="./terms.html" target="_blank" rel="noreferrer">이용약관</a>
          </p>
        </div>
      </div>
    `;
    document.body.append(this.root);
    document.body.classList.add('login-open');

    const status = this.root.querySelector<HTMLElement>('.login-status');
    const lead = this.root.querySelector<HTMLElement>('.login-lead');
    const google = this.root.querySelector<HTMLButtonElement>('[data-action="google"]');
    const guest = this.root.querySelector<HTMLButtonElement>('[data-action="guest"]');
    const continueButton = this.root.querySelector<HTMLButtonElement>('[data-action="continue"]');
    const switchButton = this.root.querySelector<HTMLButtonElement>('[data-action="switch"]');
    if (!status || !lead || !google || !guest || !continueButton || !switchButton) {
      throw new Error('로그인 화면 DOM 을 만들지 못했습니다');
    }
    this.status = status;
    this.lead = lead;
    this.googleButton = google;
    this.guestButton = guest;
    this.continueButton = continueButton;
    this.switchButton = switchButton;

    // 입력 중에 뒤쪽 선택 화면의 키보드 단축키가 같이 반응하지 않게 막는다.
    this.root.addEventListener('keydown', (event) => event.stopPropagation());
    google.addEventListener('click', () => void this.startGoogle());
    guest.addEventListener('click', () => this.playAsGuest());
    continueButton.addEventListener('click', () => this.continueGame());
    switchButton.addEventListener('click', () => void this.switchAccount());

    requestAnimationFrame(() => this.googleButton.focus());
    void this.restoreSession();
  }

  /** 게임 쪽 준비가 끝났다는 신호. 미리 고른 동작이 있으면 그때 화면을 닫는다. */
  markReady(): void {
    if (this.closed) return;
    this.ready = true;
    if (this.pending) this.close();
  }

  private async restoreSession(): Promise<void> {
    const redirectError = readAuthRedirectError();
    try {
      const profile = await this.auth.restore();
      clearAuthRedirectUrl();
      if (this.closed) return;
      if (profile) this.showSignedIn(profile);
      if (redirectError) this.setStatus(redirectError, true);
      else if (!profile && !this.auth.configured) {
        this.setStatus('로그인 준비 중입니다. 지금은 게스트로 플레이할 수 있어요.');
      }
    } catch {
      clearAuthRedirectUrl();
      if (!this.closed) {
        this.setStatus('로그인 상태를 확인하지 못했습니다. 게스트로 플레이할 수 있습니다.', true);
      }
    }
  }

  private showSignedIn(profile: AuthProfile): void {
    // 게스트로 먼저 들어가기로 했으면, 늦게 도착한 세션이 화면을 바꾸지 않게 한다.
    if (this.pending === 'guest' || this.closed) return;
    this.profile = profile;
    this.setLead(`${profile.displayName}님, 다시 오셨네요.`, 'Google 계정으로 로그인되어 있습니다.');
    this.googleButton.hidden = true;
    this.continueButton.hidden = false;
    this.switchButton.hidden = false;
    this.continueButton.focus();
    if (this.pending === 'continue') this.close();
  }

  private resetSignedOut(): void {
    this.profile = null;
    this.setLead('Google 계정으로 시작합니다.', '별도 비밀번호는 없습니다.');
    this.googleButton.hidden = false;
    this.continueButton.hidden = true;
    this.switchButton.hidden = true;
    this.googleButton.focus();
  }

  private async startGoogle(): Promise<void> {
    if (this.busy) return;
    if (isElectronApp()) {
      this.setStatus(
        'Electron 앱에서는 Google 로그인을 지원하지 않습니다. 웹에서 로그인하거나 게스트로 플레이해 주세요.',
        true,
      );
      return;
    }
    if (!this.auth.configured) {
      this.setStatus(
        '서버 연결이 아직 설정되지 않았습니다. 게스트로 플레이하거나 관리자에게 문의해 주세요.',
        true,
      );
      return;
    }
    this.setBusy(true, 'Google 로그인 페이지로 이동 중...');
    try {
      await this.auth.signInWithGoogle();
      // 성공하면 Google 페이지로 이동하므로 보통 여기까지 오지 않는다.
    } catch (error) {
      this.setBusy(false);
      this.setStatus(error instanceof AuthError ? error.message : 'Google 로그인을 시작하지 못했습니다.', true);
    }
  }

  private playAsGuest(): void {
    if (this.busy) return;
    // 준비가 끝나기 전에 눌러도 게스트 저장소/빈 지도 화면은 바로 준비한다.
    this.options.onGuest?.();
    if (!this.ready) {
      this.pending = 'guest';
      this.setBusy(true, '게임을 불러오는 중입니다...');
      return;
    }
    this.close();
  }

  private continueGame(): void {
    if (this.busy || !this.profile) return;
    this.options.onSignedIn?.(this.profile);
    if (!this.ready) {
      this.pending = 'continue';
      this.setBusy(true, '게임을 불러오는 중입니다...');
      return;
    }
    this.close();
  }

  private async switchAccount(): Promise<void> {
    if (this.busy) return;
    this.setBusy(true, '로그아웃 중...');
    try {
      await this.auth.signOut();
      this.resetSignedOut();
      this.setStatus('로그아웃했습니다.');
    } catch {
      this.setStatus('로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.', true);
    } finally {
      this.setBusy(false);
    }
  }

  private setBusy(busy: boolean, text?: string): void {
    this.busy = busy;
    for (const button of [
      this.googleButton,
      this.guestButton,
      this.continueButton,
      this.switchButton,
    ]) {
      button.disabled = busy;
    }
    if (text) this.setStatus(text);
  }

  private setLead(main: string, sub: string): void {
    const mainEl = this.lead.querySelector<HTMLElement>('[data-lead-main]');
    const subEl = this.lead.querySelector<HTMLElement>('[data-lead-sub]');
    if (mainEl) mainEl.textContent = main;
    if (subEl) subEl.textContent = sub;
  }

  private setStatus(text: string, isError = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('is-error', isError);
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
 * Electron 은 Google OAuth 임베디드 웹뷰를 Google이 막는다. 웹이 본체이므로
 * 데스크톱 앱에서는 Google 로그인을 안내 문구로 막고 게스트만 허용한다.
 */
function isElectronApp(): boolean {
  return window.location.protocol === 'app:' || navigator.userAgent.includes('Electron');
}

/**
 * 검증용 캡처(개발 서버)만 `?skipLogin=1` 로 로그인 화면을 건너뛴다.
 * 빌드본에서는 주소와 상관없이 항상 로그인 화면을 보여 준다.
 */
export function shouldShowLogin(): boolean {
  if (!import.meta.env.DEV) return true;
  return new URLSearchParams(window.location.search).get('skipLogin') !== '1';
}
