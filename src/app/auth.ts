// Google 로그인. 비밀번호는 우리 쪽에 저장하지 않고 Google이 인증한다.
// Supabase Auth가 Google OAuth 콜백을 받아 세션을 만들고, 게임은 그 세션만 쓴다.
// 아이디/비밀번호·복구 코드는 쓰지 않는다 (2026-10-18 결정).

import type { User } from '@supabase/supabase-js';
import type { AuthProfile } from '../shared/types';
import { supabase, supabaseConfigured } from './supabase';

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

export interface AuthService {
  /** Supabase 환경 변수가 있는지. false면 게스트만 쓸 수 있다. */
  readonly configured: boolean;
  /** 저장된 세션을 복원한다. 없으면 null. OAuth 콜백 직후에도 이걸 쓴다. */
  restore(): Promise<AuthProfile | null>;
  /** Google 로그인 페이지로 이동한다. 성공하면 페이지가 새로 열린다. */
  signInWithGoogle(): Promise<void>;
  signOut(): Promise<void>;
  /** 세션 변화(로그인·로그아웃·토큰 갱신)를 구독한다. 해지 함수를 돌려준다. */
  onChange(listener: (profile: AuthProfile | null) => void): () => void;
}

function firstString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

function profileOf(user: User): AuthProfile {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const email = user.email ?? '';
  const displayName = firstString(
    meta.full_name,
    meta.name,
    meta.preferred_username,
    email.includes('@') ? email.split('@')[0] : '',
    '플레이어',
  );
  const avatarUrl = firstString(meta.avatar_url, meta.picture);
  return {
    id: user.id,
    email,
    displayName,
    ...(avatarUrl ? { avatarUrl } : {}),
  };
}

/** OAuth를 마치고 돌아올 주소. 쿼리·해시(에러/토큰)는 뺀 현재 페이지다. */
export function googleRedirectUrl(): string {
  const url = new URL(window.location.href);
  url.hash = '';
  url.search = '';
  return url.toString();
}

function authErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const lower = message.toLowerCase();
  if (lower.includes('redirect_uri_mismatch') || lower.includes('redirect uri')) {
    return 'Google OAuth 리디렉션 주소가 Supabase 설정과 다릅니다.';
  }
  if (lower.includes('invalid_client')) {
    return 'Google OAuth 클라이언트 설정이 올바르지 않습니다.';
  }
  if (lower.includes('access_denied')) return 'Google 로그인을 취소했습니다.';
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return '서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
  return 'Google 로그인을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

/** Supabase Auth + Google OAuth 구현 */
class SupabaseGoogleAuthService implements AuthService {
  readonly configured = true;

  async restore(): Promise<AuthProfile | null> {
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) return null;
    return profileOf(data.session.user);
  }

  async signInWithGoogle(): Promise<void> {
    if (!supabase) throw new AuthError('서버 연결이 설정되지 않았습니다.');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: googleRedirectUrl(),
        // 계정을 고르게 해서, 공용 기기에서 다른 Google 계정으로 로그인할 수 있게 한다.
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw new AuthError(authErrorMessage(error));
  }

  async signOut(): Promise<void> {
    if (!supabase) return;
    // 이 기기만 로그아웃한다 (2026-10-29). 기본값 'global' 은 같은 계정의 다른 기기까지 모두 로그아웃시켰다.
    await supabase.auth.signOut({ scope: 'local' });
  }

  onChange(listener: (profile: AuthProfile | null) => void): () => void {
    if (!supabase) return () => undefined;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      listener(session ? profileOf(session.user) : null);
    });
    return () => data.subscription.unsubscribe();
  }
}

/** 환경 변수가 없을 때: 게스트는 그대로 되고, Google 로그인만 안내 문구를 낸다. */
class UnconfiguredAuthService implements AuthService {
  readonly configured = false;
  private readonly message =
    '서버 연결이 아직 설정되지 않았습니다. 게스트로 플레이하거나 관리자에게 문의해 주세요.';

  async restore(): Promise<AuthProfile | null> {
    return null;
  }

  async signInWithGoogle(): Promise<void> {
    throw new AuthError(this.message);
  }

  async signOut(): Promise<void> {}

  onChange(): () => void {
    return () => undefined;
  }
}

export function createAuthService(): AuthService {
  return supabaseConfigured && supabase
    ? new SupabaseGoogleAuthService()
    : new UnconfiguredAuthService();
}

/**
 * Google OAuth에서 돌아왔을 때 주소에 남은 오류를 읽는다.
 * Supabase JS가 세션을 읽은 뒤에 `clearAuthRedirectError()`로 지운다.
 */
export function readAuthRedirectError(): string | null {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(window.location.search);
  const code = hash.get('error') ?? query.get('error');
  const description = hash.get('error_description') ?? query.get('error_description');
  if (!code && !description) return null;
  if (code === 'access_denied') return 'Google 로그인을 취소했습니다.';
  if (description) return description.replace(/\+/g, ' ');
  return 'Google 로그인에 실패했습니다.';
}

/** 주소창에 남은 OAuth 파라미터를 지운다. Supabase가 세션을 읽은 뒤에 호출한다. */
export function clearAuthRedirectUrl(): void {
  const authKeys = [
    'access_token',
    'refresh_token',
    'expires_in',
    'expires_at',
    'token_type',
    'provider_token',
    'provider_refresh_token',
    'code',
    'state',
    'error',
    'error_description',
    'error_code',
    'error_uri',
  ];
  const url = new URL(window.location.href);
  for (const key of authKeys) url.searchParams.delete(key);
  if (url.hash.length > 1) {
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    for (const key of authKeys) hash.delete(key);
    const rest = hash.toString();
    url.hash = rest ? `#${rest}` : '';
  }
  window.history.replaceState({}, '', url.toString());
}
