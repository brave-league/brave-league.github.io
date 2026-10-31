-- 온라인 리그 친선전 (2026-10-31 사용자 결정)
-- 온라인 리그(0002)와 완전히 별개의 테이블·함수. 점수·순위·전적·보상은 저장하지 않는다.
-- 친선 로스터 등록은 횟수/시간 제한 없이 자유. 매칭은 등록된 다른 친선 로스터 중 무작위.
-- 최근 상대 3명은 피하고, 상대 풀이 부족하면 1명 → 완전 랜덤 순서로 완화한다.

create or replace function public.fl_season()
returns text language sql stable as $$
  select to_char((now() at time zone 'Asia/Seoul')::date, 'IYYY-"W"IW');
$$;

create or replace function public.fl_valid_team(team jsonb, min_size integer, max_size integer)
returns boolean
language plpgsql
immutable
as $$
declare
  member jsonb;
  stat text;
  total integer;
  value integer;
begin
  if team is null or jsonb_typeof(team) <> 'array' then return false; end if;
  if jsonb_array_length(team) < min_size or jsonb_array_length(team) > max_size then return false; end if;
  if octet_length(team::text) > 16384 then return false; end if;
  for member in select * from jsonb_array_elements(team) loop
    if jsonb_typeof(member) <> 'object' then return false; end if;
    if coalesce(member ->> 'species', '') !~ '^[0-9]{4}(-[0-9]{4}){0,2}$' then return false; end if;
    if jsonb_typeof(member -> 'moves') <> 'array'
      or jsonb_array_length(member -> 'moves') < 1
      or jsonb_array_length(member -> 'moves') > 4 then
      return false;
    end if;
    if char_length(coalesce(member ->> 'item', '')) > 40
      or char_length(coalesce(member ->> 'nature', '')) > 40
      or char_length(coalesce(member ->> 'ability', '')) > 40 then
      return false;
    end if;
    if jsonb_typeof(member -> 'evs') = 'object' then
      total := 0;
      foreach stat in array array['hp', 'atk', 'def', 'spa', 'spd', 'spe'] loop
        value := coalesce((member -> 'evs' ->> stat)::integer, 0);
        if value < 0 or value > 252 then return false; end if;
        total := total + value;
      end loop;
      if total > 510 then return false; end if;
    end if;
    if jsonb_typeof(member -> 'ivs') = 'object' then
      foreach stat in array array['hp', 'atk', 'def', 'spa', 'spd', 'spe'] loop
        value := coalesce((member -> 'ivs' ->> stat)::integer, 31);
        if value < 0 or value > 31 then return false; end if;
      end loop;
    end if;
  end loop;
  return true;
exception when others then
  return false;
end;
$$;

create table if not exists public.friendly_rosters (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 12),
  avatar_key text not null default '0025'
    check (avatar_key ~ '^[0-9]{4}(-[0-9]{4}){0,2}$'),
  avatar_emotion text not null default 'Normal'
    check (avatar_emotion ~ '^[A-Za-z0-9-]{1,24}$'),
  team jsonb not null,
  -- 마지막으로 확인한 시즌 규정. 매칭 풀은 현재 시즌과 같은 행만 쓴다.
  rules_season text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendly_team_shape check (
    jsonb_typeof(team) = 'array'
    and jsonb_array_length(team) = 6
    and octet_length(team::text) <= 16384
  )
);

create table if not exists public.friendly_recent_opponents (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  opponent_id uuid not null references auth.users (id) on delete cascade,
  matched_at timestamptz not null default now()
);
create index if not exists friendly_recent_opponents_user_idx
  on public.friendly_recent_opponents (user_id, matched_at desc);

-- 친선 매칭용 CPU 풀. 정식 도전 로스터를 직접 섞지 않고, 마이그레이션 때 현재 시즌 로스터를 복사해 넣는다.
-- 친선 로스터가 등록될 때마다 그 사본을 추가/갱신하고, 100개를 넘으면 오래된 것부터 밀어낸다.
create table if not exists public.friendly_cpu_pool (
  id bigserial primary key,
  source_user_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 12),
  avatar_key text not null default '0025'
    check (avatar_key ~ '^[0-9]{4}(-[0-9]{4}){0,2}$'),
  avatar_emotion text not null default 'Normal'
    check (avatar_emotion ~ '^[A-Za-z0-9-]{1,24}$'),
  team jsonb not null,
  rules_season text not null,
  added_at timestamptz not null default now(),
  constraint friendly_cpu_team_shape check (
    jsonb_typeof(team) = 'array'
    and jsonb_array_length(team) = 6
    and octet_length(team::text) <= 16384
  )
);
create index if not exists friendly_cpu_pool_added_idx
  on public.friendly_cpu_pool (added_at, id);

alter table public.friendly_rosters enable row level security;
alter table public.friendly_recent_opponents enable row level security;
alter table public.friendly_cpu_pool enable row level security;
revoke all on public.friendly_rosters from anon, authenticated;
revoke all on public.friendly_recent_opponents from anon, authenticated;
revoke all on public.friendly_cpu_pool from anon, authenticated;

-- 현재 시즌 정식 도전 로스터를 친선 CPU 풀에 한 번 복사한다 (이후 온라인 로스터를 실시간으로 섞지 않는다).
insert into public.friendly_cpu_pool (source_user_id, name, avatar_key, avatar_emotion, team, rules_season, added_at)
select p.user_id, p.name, p.avatar_key, p.avatar_emotion, p.team, p.team_season, p.updated_at
  from public.online_league_players p
 where p.team_season = public.fl_season()
 order by p.updated_at desc
 limit 100
on conflict (source_user_id) do nothing;

delete from public.friendly_cpu_pool
 where id in (
   select id from public.friendly_cpu_pool
    order by added_at asc, id asc
    limit greatest((select count(*) from public.friendly_cpu_pool) - 100, 0)
 );

create or replace function public.fl_status()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  p public.friendly_rosters%rowtype;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into p from public.friendly_rosters where user_id = me;
  return jsonb_build_object(
    'season', public.fl_season(),
    'registered', p.user_id is not null,
    'name', p.name,
    'avatar_key', p.avatar_key,
    'avatar_emotion', p.avatar_emotion,
    'team', p.team,
    'rules_season', p.rules_season
  );
end;
$$;

create or replace function public.fl_register(
  p_name text,
  p_avatar_key text,
  p_avatar_emotion text,
  p_team jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  clean text := left(btrim(coalesce(p_name, '')), 12);
  face text := case when coalesce(p_avatar_key, '') ~ '^[0-9]{4}(-[0-9]{4}){0,2}$' then p_avatar_key else '0025' end;
  mood text := case when coalesce(p_avatar_emotion, '') ~ '^[A-Za-z0-9-]{1,24}$' then p_avatar_emotion else 'Normal' end;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if clean = '' then clean := '트레이너'; end if;
  if not public.fl_valid_team(p_team, 6, 6) then raise exception 'invalid_team'; end if;
  insert into public.friendly_rosters as f
    (user_id, name, avatar_key, avatar_emotion, team, rules_season)
  values (me, clean, face, mood, p_team, public.fl_season())
  on conflict (user_id) do update set
    name = excluded.name,
    avatar_key = excluded.avatar_key,
    avatar_emotion = excluded.avatar_emotion,
    team = excluded.team,
    rules_season = excluded.rules_season,
    updated_at = now();
  -- 친선 매칭용 CPU 풀에도 사본을 갱신한다. 같은 사람은 한 칸만 차지하고, 새 등록은 최신으로 밀어 준다.
  insert into public.friendly_cpu_pool as c
    (source_user_id, name, avatar_key, avatar_emotion, team, rules_season, added_at)
  values (me, clean, face, mood, p_team, public.fl_season(), now())
  on conflict (source_user_id) do update set
    name = excluded.name,
    avatar_key = excluded.avatar_key,
    avatar_emotion = excluded.avatar_emotion,
    team = excluded.team,
    rules_season = excluded.rules_season,
    added_at = now();
  delete from public.friendly_cpu_pool
   where id in (
     select id from public.friendly_cpu_pool
      order by added_at asc, id asc
      limit greatest((select count(*) from public.friendly_cpu_pool) - 100, 0)
   );
  return jsonb_build_object('season', public.fl_season());
end;
$$;

create or replace function public.fl_random_opponent()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  season text := public.fl_season();
  chosen_source uuid;
  chosen_name text;
  chosen_avatar_key text;
  chosen_avatar_emotion text;
  chosen_team jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;

  -- 매칭은 오직 friendly_cpu_pool(친선 로스터 사본 + 마이그레이션 때 복사한 정식 로스터)만 쓴다.
  -- 1) 최근에 만난 서로 다른 3명 제외
  with recent3 as (
    select opponent_id
      from public.friendly_recent_opponents
     where user_id = me
     group by opponent_id
     order by max(matched_at) desc
     limit 3
  )
  select p.source_user_id, p.name, p.avatar_key, p.avatar_emotion, p.team
    into chosen_source, chosen_name, chosen_avatar_key, chosen_avatar_emotion, chosen_team
    from public.friendly_cpu_pool p
   where p.source_user_id <> me
     and p.rules_season = season
     and not exists (select 1 from recent3 r where r.opponent_id = p.source_user_id)
   order by random()
   limit 1;

  -- 2) 후보가 부족하면 최근 1명만 제외
  if chosen_source is null then
    with recent1 as (
      select opponent_id
        from public.friendly_recent_opponents
       where user_id = me
       group by opponent_id
       order by max(matched_at) desc
       limit 1
    )
    select p.source_user_id, p.name, p.avatar_key, p.avatar_emotion, p.team
      into chosen_source, chosen_name, chosen_avatar_key, chosen_avatar_emotion, chosen_team
      from public.friendly_cpu_pool p
     where p.source_user_id <> me
       and p.rules_season = season
       and not exists (select 1 from recent1 r where r.opponent_id = p.source_user_id)
     order by random()
     limit 1;
  end if;

  -- 3) 그래도 없으면 중복 허용
  if chosen_source is null then
    select p.source_user_id, p.name, p.avatar_key, p.avatar_emotion, p.team
      into chosen_source, chosen_name, chosen_avatar_key, chosen_avatar_emotion, chosen_team
      from public.friendly_cpu_pool p
     where p.source_user_id <> me
       and p.rules_season = season
     order by random()
     limit 1;
  end if;

  if chosen_source is null then return null; end if;

  insert into public.friendly_recent_opponents (user_id, opponent_id)
  values (me, chosen_source);
  delete from public.friendly_recent_opponents
   where user_id = me
     and id not in (
       select id from public.friendly_recent_opponents
        where user_id = me
        order by matched_at desc
        limit 20
     );

  return jsonb_build_object(
    'name', chosen_name,
    'avatar_key', chosen_avatar_key,
    'avatar_emotion', chosen_avatar_emotion,
    'team', chosen_team
  );
end;
$$;
grant execute on function public.fl_status() to authenticated;
grant execute on function public.fl_register(text, text, text, jsonb) to authenticated;
grant execute on function public.fl_random_opponent() to authenticated;




