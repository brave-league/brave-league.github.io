// Supabase 클라이언트. 환경 변수가 없으면 null 이고, 로그인 화면은 '서버 설정 필요'로 안내한다.
// anon key 는 브라우저에 공개되는 키다. 실제 보호는 Postgres RLS가 한다.
// service role key 는 절대 VITE_ 환경 변수에 넣지 않는다 (Edge Function 서버에만).

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
// Supabase 새 대시보드는 publishable key(sb_publishable_...)를 준다. 예전 anon key도 받는다.
const clientKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  '';

export const supabaseConfigured = url.length > 0 && clientKey.length > 0;

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url, clientKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
