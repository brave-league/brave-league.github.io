-- 배틀팩토리 (2026-10-31). 온라인 리그(0002)와 완전히 별개인 테이블·함수.
-- 기록은 최고 연승 하나만 남긴다. 같은 연승은 dense rank(1,1,2), 먼저 달성한 best_at이 위.
create table if not exists public.factory_records (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 12),
  best_streak integer not null default 0 check (best_streak between 0 and 9999),
  best_at timestamptz not null default now(),
  best_team jsonb not null default '[]'::jsonb,
  runs integer not null default 0,
  wins integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.factory_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  streak integer not null default 0 check (streak >= 0),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text check (end_reason in ('loss', 'retire', 'timeout', 'draw'))
);

alter table public.factory_records add column if not exists best_team jsonb not null default '[]'::jsonb;

create unique index if not exists factory_runs_one_active
  on public.factory_runs (user_id) where ended_at is null;

alter table public.factory_records enable row level security;
alter table public.factory_runs enable row level security;
revoke all on public.factory_records from anon, authenticated;
revoke all on public.factory_runs from anon, authenticated;

create or replace function public.bf_status()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  rec public.factory_records%rowtype;
  run public.factory_runs%rowtype;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into rec from public.factory_records where user_id = me;
  select * into run
    from public.factory_runs
   where user_id = me and ended_at is null
   order by started_at desc
   limit 1;
  return jsonb_build_object(
    'record', case when rec.user_id is null then null else jsonb_build_object(
      'name', rec.name, 'best_streak', rec.best_streak, 'best_at', rec.best_at, 'best_team', rec.best_team
    ) end,
    'active', case when run.id is null then null else jsonb_build_object(
      'run_id', run.id, 'streak', run.streak
    ) end
  );
end;
$$;

create or replace function public.bf_start(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  clean text := left(trim(coalesce(p_name, '')), 12);
  run public.factory_runs%rowtype;
begin
  if me is null then raise exception 'not signed in'; end if;
  if clean = '' then clean := '트레이너'; end if;
  insert into public.factory_records (user_id, name)
  values (me, clean)
  on conflict (user_id) do update set name = excluded.name, updated_at = now();

  update public.factory_runs
     set ended_at = now(), end_reason = 'timeout', updated_at = now()
   where user_id = me and ended_at is null and updated_at < now() - interval '6 hours';

  select * into run
    from public.factory_runs
   where user_id = me and ended_at is null
   order by started_at desc
   limit 1;
  if run.id is null then
    insert into public.factory_runs (user_id) values (me) returning * into run;
  end if;
  return jsonb_build_object('run_id', run.id, 'streak', run.streak);
end;
$$;

-- 예전 3인자 함수가 있으면 지운다 (2026-10-31 팀 기록 추가).
drop function if exists public.bf_win(uuid, text);

create or replace function public.bf_win(p_run uuid, p_name text, p_team jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  clean text := left(trim(coalesce(p_name, '')), 12);
  team jsonb := coalesce(p_team, '[]'::jsonb);
  run public.factory_runs%rowtype;
  rec public.factory_records%rowtype;
  new_streak integer;
begin
  if me is null then raise exception 'not signed in'; end if;
  if clean = '' then clean := '트레이너'; end if;
  select * into run from public.factory_runs
   where id = p_run and user_id = me and ended_at is null
   for update;
  if run.id is null then raise exception 'active run not found'; end if;
  new_streak := run.streak + 1;
  update public.factory_runs
     set streak = new_streak, updated_at = now()
   where id = run.id;

  insert into public.factory_records (user_id, name, best_streak, best_at, best_team, wins)
  values (me, clean, new_streak, now(), team, 1)
  on conflict (user_id) do update set
    name = excluded.name,
    best_streak = greatest(public.factory_records.best_streak, excluded.best_streak),
    best_at = case when excluded.best_streak > public.factory_records.best_streak then now() else public.factory_records.best_at end,
    best_team = case when excluded.best_streak > public.factory_records.best_streak then excluded.best_team else public.factory_records.best_team end,
    wins = public.factory_records.wins + 1,
    updated_at = now()
  returning * into rec;

  return jsonb_build_object('streak', new_streak, 'best_streak', rec.best_streak, 'best_at', rec.best_at);
end;
$$;

create or replace function public.bf_end(p_run uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  reason text := case when p_reason in ('loss', 'retire', 'timeout', 'draw') then p_reason else 'loss' end;
  run public.factory_runs%rowtype;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into run from public.factory_runs
   where id = p_run and user_id = me and ended_at is null
   for update;
  if run.id is null then return jsonb_build_object('ok', true); end if;
  update public.factory_runs
     set ended_at = now(), end_reason = reason, updated_at = now()
   where id = run.id;
  update public.factory_records
     set runs = runs + 1, updated_at = now()
   where user_id = me;
  return jsonb_build_object('ok', true);
end;
$$;

drop function if exists public.bf_import_best(text, integer, timestamptz);

create or replace function public.bf_import_best(p_name text, p_best integer, p_best_at timestamptz, p_team jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  clean text := left(trim(coalesce(p_name, '')), 12);
  safe_best integer := greatest(0, least(9999, coalesce(p_best, 0)));
  safe_at timestamptz := least(coalesce(p_best_at, now()), now());
  team jsonb := coalesce(p_team, '[]'::jsonb);
  rec public.factory_records%rowtype;
begin
  if me is null then raise exception 'not signed in'; end if;
  if clean = '' then clean := '트레이너'; end if;
  insert into public.factory_records (user_id, name, best_streak, best_at, best_team)
  values (me, clean, safe_best, safe_at, team)
  on conflict (user_id) do update set
    name = excluded.name,
    best_streak = greatest(public.factory_records.best_streak, excluded.best_streak),
    best_at = case when excluded.best_streak > public.factory_records.best_streak then excluded.best_at else public.factory_records.best_at end,
    best_team = case when excluded.best_streak > public.factory_records.best_streak then excluded.best_team else public.factory_records.best_team end,
    updated_at = now()
  returning * into rec;
  return jsonb_build_object('name', rec.name, 'best_streak', rec.best_streak, 'best_at', rec.best_at, 'best_team', rec.best_team);
end;
$$;

create or replace function public.bf_leaderboard(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  lim integer := greatest(1, least(100, coalesce(p_limit, 50)));
  top_rows jsonb;
  my_row jsonb;
begin
  with ranked as (
    select user_id, name, best_streak, best_at, best_team,
           dense_rank() over (order by best_streak desc) as rank
      from (
        select user_id, name, best_streak, best_at, best_team
          from public.factory_records
         where best_streak > 0
        union all
        -- 순위표가 비어 보이지 않게 두는 가상 기록 (2026-10-31 사용자)
        select null::uuid, '오로라'::text, 5, '2026-01-01T00:00:00Z'::timestamptz, '["0130","0237","0272"]'::jsonb
      ) all_records
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank', rank, 'name', name, 'best_streak', best_streak, 'best_team', best_team) order by best_streak desc, best_at asc, name asc), '[]'::jsonb)
    into top_rows
    from (select * from ranked order by best_streak desc, best_at asc, name asc limit lim) ranked;

  if me is not null then
    with ranked as (
      select user_id, name, best_streak, best_at, best_team,
             dense_rank() over (order by best_streak desc) as rank
        from (
          select user_id, name, best_streak, best_at, best_team
            from public.factory_records
           where best_streak > 0
          union all
          select null::uuid, '오로라'::text, 5, '2026-01-01T00:00:00Z'::timestamptz, '["0130","0237","0272"]'::jsonb
        ) all_records
    )
    select jsonb_build_object('rank', rank, 'name', name, 'best_streak', best_streak, 'best_team', best_team)
      into my_row
      from ranked where user_id = me;
  end if;
  return jsonb_build_object('rows', top_rows, 'me', my_row);
end;
$$;

grant execute on function public.bf_leaderboard(integer) to anon, authenticated;
grant execute on function public.bf_status() to authenticated;
grant execute on function public.bf_start(text) to authenticated;
grant execute on function public.bf_win(uuid, text, jsonb) to authenticated;
grant execute on function public.bf_end(uuid, text) to authenticated;
grant execute on function public.bf_import_best(text, integer, timestamptz, jsonb) to authenticated;





