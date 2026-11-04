-- 접속자 수 (2026-11-05, Supabase egress 초과)
-- 예전에는 Realtime Presence 채널 'pbl-online' 하나에 모든 탭이 들어가, 누가 드나들 때마다 명단이 접속자 전원에게 갔다
-- (11-03 하루 Realtime egress 0.86GB, 동시 연결 한도 200 도달). 이제 탭마다 90초에 한 번 이 함수를 불러
-- 자기 표를 새로 찍고, 3분 안에 찍힌 표 수를 받는다. 응답은 숫자 하나.
-- unlogged 표: 변경 기록(WAL)을 남기지 않아 디스크 부담이 작다 (서버가 비정상 종료되면 비워지지만 접속 표라 상관없다).

create unlogged table if not exists public.pbl_online (
  key text primary key,
  seen timestamptz not null default now()
);
create index if not exists pbl_online_seen on public.pbl_online (seen);
-- 표는 함수로만 다룬다 (정책 없음 = 직접 읽기·쓰기 불가)
alter table public.pbl_online enable row level security;

create or replace function public.pbl_online_ping(p_key text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if p_key is null or length(p_key) < 8 or length(p_key) > 64 then
    return null;
  end if;
  insert into public.pbl_online (key, seen) values (p_key, now())
    on conflict (key) do update set seen = excluded.seen;
  delete from public.pbl_online where seen < now() - interval '10 minutes';
  select count(*) into n from public.pbl_online where seen > now() - interval '3 minutes';
  return n;
end;
$$;

revoke all on function public.pbl_online_ping(text) from public;
grant execute on function public.pbl_online_ping(text) to anon, authenticated;
