import { ASSET_BASE } from '../assets/roster';
import type { AuthProfile } from '../shared/types';
import {
  AuthError,
  clearAuthRedirectUrl,
  readAuthRedirectError,
  type AuthService,
} from '../app/auth';
import { createBraveMotion, type BraveMotion } from './braveMotion';
import { canFullscreen, isStandalone, toggleFullscreen } from './fullscreen';
import { sound } from '../app/sound';
import { SettingsPopup } from './settingsPopup';
import { startPresence, watchOnlineCount } from '../app/presence';
import { SHOW_ONLINE_EVENT, showOnlineCount } from '../app/displayPrefs';
import { DEFAULT_SLOT, LocalCareerStore, SaveFormatError, downloadSaveFile, guestDbName, readSaveFile } from '../app/save';
import { rankLabel } from '../app/ranks';
import { confirmSky } from './skyDialog';
import { clearGuestTransfer, isMovedGuest, readGuestTransfer, takeLoginNotice, withoutMoved } from '../app/guestTransfer';
import './loginScreen.css';

/** 개발 서버에서만 보이는 DEV 메뉴. 로그인/세이브 흐름과 무관하게 화면만 고른다. */
export interface LoginDevOptions {
  /** 기존 배틀 시뮬레이터(선택 화면)로 들어간다. */
  onBattle: () => void;
  /** 홈 UI 개발용 지도 편집 화면으로 들어간다. */
  onHome: () => void;
  /** 스토리 생성기 (2026-10-25). 로그인 화면 위에 편집기를 띄운다 */
  onStory?: () => void;
}

export interface LoginScreenOptions {
  auth: AuthService;
  /** '게스트로 플레이'를 골랐을 때 */
  onGuest?: () => void;
  /** 로그인된 프로필로 게임에 들어갈 때 */
  onSignedIn?: (profile: AuthProfile) => void;
  /** 개발 서버에서만 넘긴다. 없으면 DEV 버튼도 만들지 않는다. */
  dev?: LoginDevOptions;
}

/**
 * 사이트에 들어오면 가장 먼저 덮는 로그인 화면.
 * Google 로그인 또는 게스트로 들어가며, 로그인된 세션이 있으면 '이어하기'를 보여 준다.
 * 세이브 연동은 다음 단계에서 onSignedIn 안에서 처리한다.
 */
export class LoginScreen {
  private readonly root: HTMLElement;
  /** 접속자 수 듣기를 그만둔다 (채널은 게임 안에서도 계속 접속으로 남는다) */
  private stopOnline: (() => void) | null = null;
  private readonly status: HTMLElement;
  private readonly lead: HTMLElement;
  private readonly googleButton: HTMLButtonElement;
  private readonly guestButton: HTMLButtonElement;
  private readonly logoutButton: HTMLButtonElement;
  private readonly continueButton: HTMLButtonElement;
  private readonly switchButton: HTMLButtonElement;
  private readonly auth: AuthService;
  private readonly options: LoginScreenOptions;
  private devMenu: HTMLElement | null = null;
  private devToggle: HTMLButtonElement | null = null;
  private profile: AuthProfile | null = null;
  private busy = false;
  private closed = false;
  /** 움직이는 배경 장면 (닫을 때 푼다) */
  motion: BraveMotion | null = null;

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
    // 브레이브 UI 팩의 08 흑백 배경 (자료/ui/brave_ui_assets → scripts/brave-ui.mjs).
    // 위 그림은 움직이는 배경(아래 startMotion)이 준비되기 전·실패했을 때 보이는 정지 그림이다.
    this.root.style.backgroundImage = `url("${ASSET_BASE}ui/brave/login.png")`;
    this.root.innerHTML = `
      <canvas class="login-motion" aria-hidden="true"></canvas>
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
          <button class="login-button login-button-guest" type="button" data-action="logout" hidden>
            로그아웃
          </button>
          <button class="login-link" type="button" data-action="switch" hidden>
            다른 계정으로 로그인
          </button>
          <div class="login-guest-save">
            <button class="login-link" type="button" data-action="guest-export">게스트 세이브 내보내기</button>
            <span aria-hidden="true">·</span>
            <button class="login-link" type="button" data-action="guest-import">게스트 세이브 불러오기</button>
            <input type="file" accept=".json,application/json" data-guest-file hidden />
          </div>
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
    // 오른쪽 위 줄: [접속자 수] [전체화면]. 둘을 한 줄에 두어 전체화면 단추가 없을 때(아이폰 등)도 접속자 수가 오른쪽 끝에 붙는다.
    const topbar = document.createElement('div');
    topbar.className = 'login-topbar';
    this.root.append(topbar);
    // 지금 접속자 수 (2026-10-28 사용자): 초록 원 + 'N명 접속 중'. Supabase 접속 채널(src/app/presence.ts) — 모르면 숨긴다
    const online = document.createElement('p');
    online.className = 'login-online';
    online.hidden = true;
    online.setAttribute('aria-live', 'polite');
    const dot = document.createElement('span');
    dot.className = 'login-online-dot';
    dot.setAttribute('aria-hidden', 'true');
    const onlineText = document.createElement('span');
    onlineText.className = 'login-online-text';
    online.append(dot, onlineText);
    topbar.append(online);
    startPresence();
    // 설정 > 접속자 수 표시를 끄면 숨긴다 (2026-10-29, 접속 채널에는 그대로 들어가 남의 숫자에는 센다)
    let lastCount: number | null = null;
    const applyOnline = (): void => {
      online.hidden = lastCount === null || !showOnlineCount();
    };
    window.addEventListener(SHOW_ONLINE_EVENT, applyOnline);
    this.stopOnline = watchOnlineCount((count) => {
      lastCount = count;
      applyOnline();
      if (count !== null) {
        onlineText.textContent = `${count.toLocaleString('ko-KR')}명 접속 중`;
        online.title = `지금 게임을 열어 둔 사람 ${count.toLocaleString('ko-KR')}명`;
      }
    });
    // 오른쪽 위 끝 [전체화면] (2026-10-21, 사용자 지시): PC 웹·모바일 모두 전체화면 ↔ 원래대로.
    // 전체화면 API 가 없는 브라우저(아이폰)나 이미 홈 화면 앱(전체화면)으로 열렸으면 보이지 않는다.
    if (canFullscreen() && !isStandalone()) {
      const fullscreen = document.createElement('button');
      fullscreen.type = 'button';
      fullscreen.className = 'login-fullscreen';
      fullscreen.dataset.action = 'fullscreen';
      const label = (): void => {
        fullscreen.textContent = document.fullscreenElement ? '창 모드' : '전체화면';
      };
      label();
      fullscreen.addEventListener('click', () => void toggleFullscreen());
      document.addEventListener('fullscreenchange', label);
      topbar.append(fullscreen);
    }
    // 왼쪽 위 사운드 설정 톱니 (2026-10-23): 로그인에서는 사운드만 조절한다.
    const settings = document.createElement('button');
    settings.type = 'button';
    settings.className = 'login-settings';
    settings.dataset.action = 'settings';
    settings.setAttribute('aria-label', '사운드 설정');
    const gear = document.createElement('img');
    gear.src = `${ASSET_BASE}ui/home/gear.png`;
    gear.alt = '';
    gear.draggable = false;
    settings.append(gear);
    settings.addEventListener('click', () => {
      const popup = new SettingsPopup({ soundOnly: true });
      popup.show();
    });
    this.root.append(settings);

    // 오른쪽 아래 바로가기 아이콘 (2026-10-28 사용자): 디스코드 초대 · 운빨더전 갤러리 글. 새 탭으로 연다.
    // 그림은 scripts/login-link-icons.cjs 로 줄인 것. 개발 서버의 DEV 버튼과 겹치지 않게 그때만 왼쪽으로 민다(.has-dev).
    const devOptions = import.meta.env.DEV ? options.dev : undefined;
    const links = document.createElement('nav');
    links.className = `login-links${devOptions ? ' has-dev' : ''}`;
    links.setAttribute('aria-label', '바로가기');
    for (const link of [
      { href: 'https://discord.gg/vKxQPScEBj', image: 'discord.webp', label: '디스코드 참여하기', key: 'discord' },
      { href: 'https://gall.dcinside.com/mgallery/board/view/?id=rayquaza&no=236366', image: 'luckytitle.webp', label: '포켓몬 운빨더전 (디시 갤러리)', key: 'lucky' },
    ]) {
      const anchor = document.createElement('a');
      anchor.className = 'login-shortcut';
      anchor.dataset.link = link.key;
      anchor.href = link.href;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.title = link.label;
      anchor.setAttribute('aria-label', link.label);
      const icon = document.createElement('img');
      icon.src = `${ASSET_BASE}ui/links/${link.image}`;
      icon.alt = '';
      icon.draggable = false;
      anchor.append(icon);
      links.append(anchor);
    }
    this.root.append(links);
    // 왼쪽 아래 고지 문구 (2026-10-28 사용자: 로그인 화면에만, 하얀 작은 글씨)
    const notice = document.createElement('p');
    notice.className = 'login-fan-notice';
    notice.textContent = '비상업적 팬 게임 · 스프라이트: PMD SpriteCollab (CC BY-NC 4.0)';
    this.root.append(notice);

    // DEV 메뉴는 개발 서버에서만 만든다. 빌드본에는 버튼도, 콜백도 넘어오지 않는다.
    if (devOptions) this.buildDevMenu(devOptions);
    document.body.append(this.root);
    document.body.classList.add('login-open');
    void this.startMotion();
    // 로그인 BGM: 자동재생이 막히면 첫 클릭에서 시작한다.
    void sound.playBgm('login');
    this.root.addEventListener('pointerdown', () => void sound.playBgm('login'), { once: true });

    const status = this.root.querySelector<HTMLElement>('.login-status');
    const lead = this.root.querySelector<HTMLElement>('.login-lead');
    const google = this.root.querySelector<HTMLButtonElement>('[data-action="google"]');
    const guest = this.root.querySelector<HTMLButtonElement>('[data-action="guest"]');
    const logout = this.root.querySelector<HTMLButtonElement>('[data-action="logout"]');
    const continueButton = this.root.querySelector<HTMLButtonElement>('[data-action="continue"]');
    const switchButton = this.root.querySelector<HTMLButtonElement>('[data-action="switch"]');
    if (!status || !lead || !google || !guest || !logout || !continueButton || !switchButton) {
      throw new Error('로그인 화면 DOM 을 만들지 못했습니다');
    }
    this.status = status;
    this.lead = lead;
    this.googleButton = google;
    this.guestButton = guest;
    this.logoutButton = logout;
    this.continueButton = continueButton;
    this.switchButton = switchButton;

    // 입력 중에 뒤쪽 선택 화면의 키보드 단축키가 같이 반응하지 않게 막는다.
    this.root.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.code === 'Escape') this.closeDevMenu();
    });
    // DEV 메뉴 바깥을 누르면 접는다 (로그인 판을 가리지 않게).
    this.root.addEventListener('pointerdown', (event) => {
      if (!this.devMenu || this.devMenu.hidden) return;
      const target = event.target as Node;
      if (this.devMenu.contains(target) || this.devToggle?.contains(target)) return;
      this.closeDevMenu();
    });
    google.addEventListener('click', () => void this.startGoogle());
    guest.addEventListener('click', () => void this.playAsGuest());
    logout.addEventListener('click', () => void this.switchAccount());
    continueButton.addEventListener('click', () => this.continueGame());
    switchButton.addEventListener('click', () => void this.switchAccount());
    // 게스트 세이브 내보내기·불러오기 (2026-10-28 사용자): 게스트는 이 브라우저에만 저장되므로 파일로 옮긴다
    const exportButton = this.root.querySelector<HTMLButtonElement>('[data-action="guest-export"]');
    const importButton = this.root.querySelector<HTMLButtonElement>('[data-action="guest-import"]');
    const fileInput = this.root.querySelector<HTMLInputElement>('[data-guest-file]');
    exportButton?.addEventListener('click', () => void this.exportGuestSave(exportButton));
    importButton?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      fileInput.value = ''; // 같은 파일을 다시 골라도 change 가 오게
      if (file && importButton) void this.importGuestSave(file, importButton);
    });

    requestAnimationFrame(() => this.googleButton.focus());
    void this.restoreSession();
  }

  /** 개발 서버에서만 쓰는 우측 하단 DEV 버튼과 두 갈래 메뉴. */
  private buildDevMenu(dev: LoginDevOptions): void {
    this.root.insertAdjacentHTML(
      'beforeend',
      `
      <div class="login-dev">
        <div class="login-dev-menu" hidden>
          <p class="login-dev-title">개발자 모드</p>
          <button class="login-dev-option" type="button" data-dev="battle">
            <span class="login-dev-option-name">배틀 시뮬레이터</span>
            <span class="login-dev-option-desc">기존 배틀 화면으로 들어갑니다</span>
          </button>
          <button class="login-dev-option" type="button" data-dev="home">
            <span class="login-dev-option-name">홈 UI 개발중</span>
            <span class="login-dev-option-desc">지도에 포켓몬을 풀어 놓는 편집 화면</span>
          </button>
          <button class="login-dev-option" type="button" data-dev="story">
            <span class="login-dev-option-name">스토리 생성기</span>
            <span class="login-dev-option-desc">대사·이벤트·튜토리얼을 만들고 미리 봅니다</span>
          </button>
        </div>
        <button class="login-dev-toggle" type="button" data-dev-toggle aria-expanded="false" aria-haspopup="true">DEV</button>
      </div>
    `,
    );
    const menu = this.root.querySelector<HTMLElement>('.login-dev-menu');
    const toggle = this.root.querySelector<HTMLButtonElement>('[data-dev-toggle]');
    const battle = this.root.querySelector<HTMLButtonElement>('[data-dev="battle"]');
    const home = this.root.querySelector<HTMLButtonElement>('[data-dev="home"]');
    if (!menu || !toggle || !battle || !home) {
      throw new Error('DEV 메뉴 DOM 을 만들지 못했습니다');
    }
    this.devMenu = menu;
    this.devToggle = toggle;

    toggle.addEventListener('click', () => {
      const open = menu.hidden;
      menu.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) battle.focus();
    });
    const choose = (action: 'battle' | 'home'): void => {
      this.closeDevMenu();
      this.dismiss();
      if (action === 'battle') dev.onBattle();
      else dev.onHome();
    };
    battle.addEventListener('click', () => choose('battle'));
    home.addEventListener('click', () => choose('home'));
    // 스토리 생성기는 로그인 화면을 걷지 않고 그 위에 편집기를 띄운다 (닫으면 새로고침)
    this.root.querySelector<HTMLButtonElement>('[data-dev="story"]')?.addEventListener('click', () => {
      this.closeDevMenu();
      dev.onStory?.();
    });
  }

  private closeDevMenu(): void {
    if (!this.devMenu || this.devMenu.hidden) return;
    this.devMenu.hidden = true;
    this.devToggle?.setAttribute('aria-expanded', 'false');
  }

  /** 로그인/게스트 흐름을 거치지 않고 화면을 걷는다 (DEV 메뉴 전용). */
  dismiss(): void {
    this.close();
  }

  /** 게임 쪽 준비가 끝났다는 신호. 로그인 후 화면 전환은 홈 UI 이식 전까지 하지 않는다. */
  markReady(): void {
    // 로그인/게스트를 골라도 로그인 화면을 유지한다. DEV 메뉴만 dismiss() 로 닫는다.
  }

  private async restoreSession(): Promise<void> {
    const redirectError = readAuthRedirectError();
    try {
      const profile = await this.auth.restore();
      clearAuthRedirectUrl();
      if (this.closed) return;
      if (profile) this.showSignedIn(profile);
      // 설정 > [구글 계정으로 세이브 이전] 에서 로그인하고 돌아왔으면 바로 이어 간다 (2026-10-29, main.ts onSignedIn)
      if (readGuestTransfer()) {
        if (profile && !redirectError) {
          // 이전하는 동안 [이어하기] 등을 잠근다 — 눌러서 평소 입장이 같이 돌면, 켜진 계정 게임이 옛 세이브로
          // 자동 저장해 방금 옮긴 세이브를 덮어쓸 수 있다. 끝나면 게임으로 들어가거나 새로고침한다.
          this.profile = profile;
          this.setBusy(true, '게스트 세이브 이전을 이어 갑니다...');
          this.options.onSignedIn?.(profile);
          return;
        }
        clearGuestTransfer();
        this.setStatus('구글 로그인을 하지 않아 세이브 이전을 멈췄어요. 게스트 세이브는 그대로예요.', true);
        return;
      }
      const notice = takeLoginNotice();
      if (notice) {
        this.setStatus(notice);
        return;
      }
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
    if (this.closed) return;
    this.profile = profile;
    this.setLead(`${profile.displayName}님, 다시 오셨네요.`, 'Google 계정으로 로그인되어 있습니다.');
    this.googleButton.hidden = true;
    // 구글 로그인 상태에서도 게스트 세이브로 돌아갈 길을 남긴다 (2026-10-31 복구).
    this.guestButton.hidden = false;
    this.logoutButton.hidden = false;
    this.continueButton.hidden = false;
    this.switchButton.hidden = true;
    this.continueButton.focus();
  }

  private resetSignedOut(): void {
    this.profile = null;
    this.setLead('Google 계정으로 시작합니다.', '별도 비밀번호는 없습니다.');
    this.googleButton.hidden = false;
    this.guestButton.hidden = false;
    this.logoutButton.hidden = true;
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

  /** 들어가기를 취소했을 때(다른 기기·창에서 실행 중 → [취소]) 버튼을 다시 쓸 수 있게 한다 (2026-10-29) */
  release(): void {
    this.setBusy(false);
  }

  private async playAsGuest(): Promise<void> {
    if (this.busy) return;
    // 구글 계정으로 옮긴 게스트 세이브는 게스트로 이어 하지 않는다 — 두 갈래로 따로 진행되지 않게 (2026-10-29)
    const guestStore = new LocalCareerStore(guestDbName());
    const guest = await guestStore.load(DEFAULT_SLOT).catch(() => null);
    if (guest && isMovedGuest(guest)) {
      // 막기만 하면 빠져나갈 길이 없어(내보낸 파일에도 표시가 같이 간다) 확인받고 게스트로도 이어 하게 한다 (2026-10-29)
      // 확인창은 body 에 띄운다 — 로그인 판 안에 두면 다른 막에 가려질 수 있다.
      const asGuest = await confirmSky(
        '이 세이브는 구글 계정으로 옮겨졌어요.\n[Google로 로그인]으로 이어 하는 걸 추천해요.\n\n게스트로 계속하면 구글 계정의 세이브와 따로 진행돼요.',
        document.body,
        { yes: '게스트로 이어하기', no: '닫기' },
      );
      if (!asGuest) {
        this.googleButton.focus();
        return;
      }
      const sure = await confirmSky(
        '게스트로 이어 하면 구글 계정의 세이브와 서로 다른 세이브가 돼요.\n(구글 계정의 세이브는 그대로 남아요.)\n정말 게스트로 할까요?',
        document.body,
        { yes: '게스트로 이어하기', no: '취소' },
      );
      if (!sure) {
        this.googleButton.focus();
        return;
      }
      try {
        await guestStore.save(withoutMoved(guest));
      } catch (error) {
        this.setStatus(error instanceof Error ? error.message : '게스트 세이브를 바꾸지 못했습니다.', true);
        return;
      }
    }
    // 게스트로 가기로 했으면 남아 있던 '세이브 이전 대기'를 버린다 (다음 구글 로그인에 자동 이전되지 않게).
    clearGuestTransfer();
    if (this.profile) {
      await this.auth.signOut().catch(() => undefined);
      this.profile = null;
    }
    // 화면 전환은 main.ts 가 맡는다 (처음이면 파트너 고르기, 아니면 목장).
    this.options.onGuest?.();
  }

  private continueGame(): void {
    if (this.busy || !this.profile) return;
    // 화면 전환은 main.ts 가 맡는다 (처음이면 파트너 고르기, 아니면 목장).
    this.options.onSignedIn?.(this.profile);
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
      this.logoutButton,
      this.continueButton,
      this.switchButton,
    ]) {
      button.disabled = busy;
    }
    if (this.devToggle) this.devToggle.disabled = busy;
    if (text) this.setStatus(text);
  }

  private setLead(main: string, sub: string): void {
    const mainEl = this.lead.querySelector<HTMLElement>('[data-lead-main]');
    const subEl = this.lead.querySelector<HTMLElement>('[data-lead-sub]');
    if (mainEl) mainEl.textContent = main;
    if (subEl) subEl.textContent = sub;
  }

  /** 게스트 세이브를 JSON 파일로 내려받는다 (save.ts 의 export · downloadSaveFile) */
  private async exportGuestSave(button: HTMLButtonElement): Promise<void> {
    button.disabled = true;
    try {
      const store = new LocalCareerStore(guestDbName());
      const career = await store.load(DEFAULT_SLOT);
      if (!career) {
        this.setStatus('내보낼 게스트 세이브가 없습니다.', true);
        return;
      }
      const file = await store.export(DEFAULT_SLOT);
      const day = file.exportedAt.slice(0, 10);
      const name = career.player.name.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 20) || 'guest';
      downloadSaveFile(file, `브레이브리그-게스트-${name}-${day}.json`);
      this.setStatus(`게스트 세이브를 내보냈습니다 (${career.player.name} · ${rankLabel(career.player.rank)}).`);
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : '세이브를 내보내지 못했습니다.', true);
    } finally {
      button.disabled = false;
    }
  }

  /**
   * 고른 파일로 게스트 세이브를 바꾼다. 형식·내용을 먼저 확인하고(readSaveFile → validateCareer),
   * 이 브라우저에 게스트 세이브가 이미 있으면 덮어쓸지 묻는다. 불러온 뒤엔 [게스트로 플레이]로 이어 한다.
   */
  private async importGuestSave(file: File, button: HTMLButtonElement): Promise<void> {
    button.disabled = true;
    try {
      const saveFile = await readSaveFile(file);
      const store = new LocalCareerStore(guestDbName());
      const current = await store.load(DEFAULT_SLOT).catch(() => null);
      const incoming = saveFile.career;
      const describe = (career: typeof incoming): string =>
        `${career.player.name} · ${rankLabel(career.player.rank)} · 포켓몬 ${career.owned.length}마리 · ${new Date(career.updatedAt).toLocaleString('ko-KR')}`;
      const ok = await confirmSky(
        current
          ? `이 브라우저의 게스트 세이브를 바꿉니다.

지금: ${describe(current)}
불러올 파일: ${describe(incoming)}

지금 세이브는 사라집니다. 먼저 내보내 두었는지 확인하세요.`
          : `이 세이브를 게스트로 불러옵니다.

${describe(incoming)}`,
        this.root,
        { yes: '불러오기', no: '취소' },
      );
      if (!ok) {
        this.setStatus('불러오기를 취소했습니다.');
        return;
      }
      await store.import(saveFile, DEFAULT_SLOT);
      this.setStatus(`게스트 세이브를 불러왔습니다 (${incoming.player.name}). [게스트로 플레이]를 누르면 이어서 합니다.`);
      this.guestButton.focus();
    } catch (error) {
      this.setStatus(error instanceof SaveFormatError || error instanceof Error ? error.message : '세이브를 불러오지 못했습니다.', true);
    } finally {
      button.disabled = false;
    }
  }

  private setStatus(text: string, isError = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('is-error', isError);
  }

  /**
   * 움직이는 배경 (자료/ui/web_motion_asset): 파랑·보라 줄·입자가 대각선으로 흐른다.
   * 로그인 화면에서는 가운데 돌아가는 몬스터볼을 그리지 않는다 (사용자 지시 2026-10-20 — 볼은 화면 전환 로딩 막에만, src/ui/loadingCurtain.ts).
   * OS '동작 줄이기'면 첫 장면만 그리고 멈춘다. 준비되면 캔버스가 정지 그림 위로 서서히 나타난다.
   */
  private async startMotion(): Promise<void> {
    const canvas = this.root.querySelector<HTMLCanvasElement>('.login-motion');
    if (!canvas) return;
    try {
      const scene = await createBraveMotion({
        canvas,
        backgroundUrl: `${ASSET_BASE}ui/brave/motion/background.png`,
        ballUrl: `${ASSET_BASE}ui/brave/motion/pokeball.png`,
        options: { ballOpacity: 0 },
        autoplay: !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
      });
      if (this.closed) {
        scene.destroy();
        return;
      }
      this.motion = scene;
      canvas.classList.add('is-ready');
    } catch (error) {
      // 정지 그림이 그대로 남는다
      console.warn('로그인 배경 모션을 시작하지 못했습니다', error);
    }
  }

  private close(): void {
    if (this.closed) return;
    this.closed = true;
    this.motion?.destroy();
    this.motion = null;
    this.stopOnline?.();
    this.stopOnline = null;
    this.root.classList.add('is-closing');
    document.body.classList.remove('login-open');
    window.setTimeout(() => this.root.remove(), 190);
  }
}

/**
 * Electron 은 Google OAuth 임베디드 웹뷰를 Google이 막는다. 웹이 본체이므로
 * 데스크톱 앱에서는 Google 로그인을 안내 문구로 막고 게스트만 허용한다.
 */
export function isElectronApp(): boolean {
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

