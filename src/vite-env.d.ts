/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  /** 새 Supabase 대시보드의 publishable key (sb_publishable_...) */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** 예전 anon key (eyJ...) — publishable key가 없을 때만 쓴다 */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

/** 빌드할 때마다 바뀌는 id (vite.config.ts define). 그림 캐시 서비스워커 버전에 쓴다 */
declare const __BUILD_ID__: string;

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
