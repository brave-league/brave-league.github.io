/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  /** 새 Supabase 대시보드의 publishable key (sb_publishable_...) */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** 예전 anon key (eyJ...) — publishable key가 없을 때만 쓴다 */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
