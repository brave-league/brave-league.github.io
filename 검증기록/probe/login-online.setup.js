// 로그인 화면 [전체화면] 왼쪽 '지금 접속자 수' (2026-10-28 사용자): 초록 원 + 'N명 접속 중'.
// Supabase Realtime Presence 채널 'pbl-online'. ① 표시가 뜨고 1명 이상 ② 같은 채널에 다른 접속(표 이름 다름)을 하나 더 붙이면 +1,
// 떼면 다시 -1 ③ [전체화면] 바로 왼쪽, 같은 높이 ④ 초록 원
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/login-online.png 1280 720 검증기록/probe/login-online.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  const countNow = () => { const n = document.querySelector('.login-online:not([hidden]) .login-online-text')?.textContent ?? ''; const m = n.match(/^([\d,]+)명 접속 중$/); return m ? Number(m[1].replace(/,/g, '')) : null; };
  try {
    const first = await until(() => countNow(), 20000);
    info.first = first;
    info.text = document.querySelector('.login-online-text')?.textContent;
    checks.shown = first !== null && first >= 1;
    // 다른 접속 하나 더 (같은 프로젝트에 두 번째 클라이언트)
    const { createClient } = await import('/node_modules/.vite/deps/@supabase_supabase-js.js').catch(() => ({}));
    const env = await import('/src/app/supabase.ts');
    info.configured = env.supabaseConfigured;
    if (createClient && env.supabase) {
      const other = createClient(env.supabase.supabaseUrl, env.supabase.supabaseKey, { auth: { persistSession: false } });
      const ch = other.channel('pbl-online', { config: { presence: { key: 'probe-second' } } });
      await new Promise((resolve) => ch.subscribe((status) => { if (status === 'SUBSCRIBED') { void ch.track({ at: 'probe' }).then(resolve); } }));
      const plus = await until(() => (countNow() === first + 1 ? countNow() : null), 15000);
      info.plus = plus ?? countNow();
      checks.secondJoinCounts = plus === first + 1;
      await ch.untrack();
      await other.removeChannel(ch);
      const back = await until(() => (countNow() === first ? countNow() : null), 15000);
      info.back = back ?? countNow();
      checks.leaveCounts = back === first;
    } else {
      info.second = 'supabase-js 를 page 에서 못 불러옴';
    }
    const badge = document.querySelector('.login-online')?.getBoundingClientRect();
    const full = document.querySelector('.login-fullscreen')?.getBoundingClientRect();
    info.badge = badge && { l: Math.round(badge.left), r: Math.round(badge.right), t: Math.round(badge.top), b: Math.round(badge.bottom) };
    info.full = full && { l: Math.round(full.left), r: Math.round(full.right), t: Math.round(full.top), b: Math.round(full.bottom) };
    checks.leftOfFullscreen = Boolean(badge && full) && badge.right <= full.left && full.left - badge.right <= 16 && Math.abs((badge.top + badge.bottom) / 2 - (full.top + full.bottom) / 2) <= 3;
    const dot = document.querySelector('.login-online-dot');
    info.dot = dot && getComputedStyle(dot).backgroundColor;
    checks.greenDot = info.dot === 'rgb(52, 208, 88)' && getComputedStyle(dot).borderRadius === '50%';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
