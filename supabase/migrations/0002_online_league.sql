-- POKEMON BRAVE LEAGUE: 온라인 리그 (2026-10-30)
-- Supabase SQL Editor 에 이 파일 전체를 붙여 넣고 한 번 실행한다 (여러 번 실행해도 된다).
--
-- 원칙
--  * 비동기 대전: 각자 등록한 로스터(6마리 사본)를 남이 AI 로 상대한다. 승패는 클라이언트가 보고한다.
--  * 표에는 직접 쓰지 못한다 (RLS + 쓰기 권한 없음). 쓰기는 아래 ol_* 함수(security definer)로만:
--    하루 도전 수 · 같은 상대 제한 · 시리즈 표(시작해야 보고, 한 번만, 60분) · 엘로 점수 계산은 서버가 한다.
--  * 시즌 = 한국 시간 ISO 주 ('2026-W45'), 월요일 0시에 바뀐다. 점수는 시즌마다 1000 에서 시작.
--  * 시즌 규정(전설 금지 등)·보상표는 게임 데이터(public/assets/data/online_league.json)에서 클라이언트가 지킨다.
--    서버는 숫자 범위(노력치·개체값·기술 수)만 검사한다.
--  * 하루 도전 수 등은 online_league_settings 한 줄에서 바꾼다:
--      update public.online_league_settings set daily_limit = 5;

-- ---------------------------------------------------------------------------
-- 설정 (한 줄)
-- ---------------------------------------------------------------------------
create table if not exists public.online_league_settings (
  id boolean primary key default true check (id),
  daily_limit integer not null default 5 check (daily_limit between 1 and 100),
  min_games_for_reward integer not null default 5 check (min_games_for_reward >= 0),
  series_minutes integer not null default 60 check (series_minutes between 5 and 1440),
  same_opponent_per_season integer not null default 3 check (same_opponent_per_season >= 1)
);
insert into public.online_league_settings (id) values (true) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 참가자: 프로필(이름·초상화) + 로스터 사본
-- ---------------------------------------------------------------------------
create table if not exists public.online_league_players (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 12),
  avatar_key text not null default '0025' check (avatar_key ~ '^[0-9]{4}(-[0-9]{4}){0,2}$'),
  avatar_emotion text not null default 'Normal' check (avatar_emotion ~ '^[A-Za-z0-9-]{1,24}$'),
  team jsonb not null,
  -- 이 로스터를 어느 시즌 규정으로 확인했는지 (이번 시즌이 아니면 후보에 안 나온다)
  team_season text not null,
  -- 로스터를 마지막으로 '바꾼' 날 (한국 날짜, 하루 1번)
  team_changed_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint online_league_team_shape check (
    jsonb_typeof(team) = 'array' and jsonb_array_length(team) = 6 and octet_length(team::text) <= 16384
  )
);

-- ---------------------------------------------------------------------------
-- 시즌 점수
-- ---------------------------------------------------------------------------
create table if not exists public.online_league_ratings (
  season text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating integer not null default 1000,
  wins integer not null default 0,
  losses integer not null default 0,
  games integer not null default 0,
  def_wins integer not null default 0,
  def_losses integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (season, user_id)
);
create index if not exists online_league_ratings_rank_idx
  on public.online_league_ratings (season, rating desc, wins desc);

-- ---------------------------------------------------------------------------
-- 시리즈(도전 한 번 = 3판 2선승) 기록
-- ---------------------------------------------------------------------------
create table if not exists public.online_league_matches (
  id uuid primary key default gen_random_uuid(),
  season text not null,
  attacker uuid not null references auth.users (id) on delete cascade,
  defender uuid references auth.users (id) on delete set null,
  cpu_id text,
  -- 같은 상대 제한용: 'u:<uuid>' 또는 'c:<cpu id>'
  opponent_key text not null,
  defender_team jsonb not null,
  defender_name text not null,
  defender_avatar_key text not null,
  defender_avatar_emotion text not null,
  defender_rating integer not null,
  started_at timestamptz not null default now(),
  started_on date not null,
  finished_at timestamptz,
  result text check (result in ('W', 'L')),
  score text,
  delta integer
);
create index if not exists online_league_matches_attacker_idx
  on public.online_league_matches (attacker, season, started_on);

-- ---------------------------------------------------------------------------
-- 시즌 보상 받은 기록 (한 번만)
-- ---------------------------------------------------------------------------
create table if not exists public.online_league_claims (
  season text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  rank integer,
  rating integer,
  games integer not null default 0,
  claimed_at timestamptz not null default now(),
  primary key (season, user_id)
);

-- ---------------------------------------------------------------------------
-- 권한: 읽기만 (쓰기는 함수로)
-- ---------------------------------------------------------------------------
alter table public.online_league_settings enable row level security;
alter table public.online_league_players enable row level security;
alter table public.online_league_ratings enable row level security;
alter table public.online_league_matches enable row level security;
alter table public.online_league_claims enable row level security;

drop policy if exists "online_league_settings_read" on public.online_league_settings;
create policy "online_league_settings_read" on public.online_league_settings
  for select to authenticated using (true);
drop policy if exists "online_league_players_read" on public.online_league_players;
create policy "online_league_players_read" on public.online_league_players
  for select to authenticated using (true);
drop policy if exists "online_league_ratings_read" on public.online_league_ratings;
create policy "online_league_ratings_read" on public.online_league_ratings
  for select to authenticated using (true);
drop policy if exists "online_league_matches_own" on public.online_league_matches;
create policy "online_league_matches_own" on public.online_league_matches
  for select to authenticated using (auth.uid() = attacker or auth.uid() = defender);
drop policy if exists "online_league_claims_own" on public.online_league_claims;
create policy "online_league_claims_own" on public.online_league_claims
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.online_league_settings, public.online_league_players, public.online_league_ratings,
  public.online_league_matches, public.online_league_claims from anon, authenticated;
grant select on public.online_league_settings, public.online_league_players, public.online_league_ratings,
  public.online_league_matches, public.online_league_claims to authenticated;

-- ---------------------------------------------------------------------------
-- 시간: 한국 시간 기준 날짜·시즌
-- ---------------------------------------------------------------------------
create or replace function public.ol_today()
returns date language sql stable as $$
  select (now() at time zone 'Asia/Seoul')::date;
$$;

create or replace function public.ol_season_of(d date)
returns text language sql stable as $$
  select to_char(d, 'IYYY-"W"IW');
$$;

create or replace function public.ol_season()
returns text language sql stable as $$
  select public.ol_season_of(public.ol_today());
$$;

-- 이번 시즌이 끝나는 때 (다음 월요일 0시, 한국 시간)
create or replace function public.ol_season_end()
returns timestamptz language sql stable as $$
  select (date_trunc('week', (now() at time zone 'Asia/Seoul')) + interval '7 days') at time zone 'Asia/Seoul';
$$;

-- ---------------------------------------------------------------------------
-- 로스터 숫자 범위 검사 (규정은 클라이언트가 본다)
-- ---------------------------------------------------------------------------
create or replace function public.ol_valid_team(team jsonb, min_size integer, max_size integer)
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

-- ---------------------------------------------------------------------------
-- 시리즈 결과 반영 (엘로: 도전한 쪽만 점수가 바뀐다. 상대는 방어 전적만)
-- ---------------------------------------------------------------------------
create or replace function public.ol_apply_result(match_id uuid, outcome text, final_score text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.online_league_matches%rowtype;
  mine integer;
  k numeric;
  expected numeric;
  change integer;
begin
  select * into m from public.online_league_matches where id = match_id and finished_at is null for update;
  if not found then return null; end if;
  insert into public.online_league_ratings (season, user_id) values (m.season, m.attacker)
    on conflict (season, user_id) do nothing;
  select rating into mine from public.online_league_ratings
    where season = m.season and user_id = m.attacker for update;
  k := case when m.cpu_id is not null then 16 else 32 end;
  expected := 1 / (1 + power(10::numeric, (m.defender_rating - mine)::numeric / 400));
  change := round(k * ((case when outcome = 'W' then 1 else 0 end) - expected));
  update public.online_league_ratings
    set rating = greatest(0, rating + change),
        wins = wins + (case when outcome = 'W' then 1 else 0 end),
        losses = losses + (case when outcome = 'W' then 0 else 1 end),
        games = games + 1,
        updated_at = now()
    where season = m.season and user_id = m.attacker;
  if m.defender is not null then
    insert into public.online_league_ratings (season, user_id) values (m.season, m.defender)
      on conflict (season, user_id) do nothing;
    update public.online_league_ratings
      set def_wins = def_wins + (case when outcome = 'W' then 0 else 1 end),
          def_losses = def_losses + (case when outcome = 'W' then 1 else 0 end)
      where season = m.season and user_id = m.defender;
  end if;
  update public.online_league_matches
    set finished_at = now(), result = outcome, score = final_score, delta = change
    where id = m.id;
  return change;
end;
$$;

-- 60분이 지난 내 시리즈는 패배로 마감한다 (앱을 꺼서 패배를 피하지 못하게)
create or replace function public.ol_close_stale(me uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  stale uuid;
  minutes integer;
begin
  select series_minutes into minutes from public.online_league_settings where id;
  for stale in
    select id from public.online_league_matches
    where attacker = me and finished_at is null
      and started_at < now() - make_interval(mins => coalesce(minutes, 60))
  loop
    perform public.ol_apply_result(stale, 'L', '0-2');
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 로스터·프로필 등록 (로스터 바꾸기는 하루 1번)
-- ---------------------------------------------------------------------------
create or replace function public.ol_register(p_name text, p_avatar_key text, p_avatar_emotion text, p_team jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s text := public.ol_season();
  today date := public.ol_today();
  old public.online_league_players%rowtype;
  counted boolean := false;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.ol_valid_team(p_team, 6, 6) then raise exception 'invalid_team'; end if;
  select * into old from public.online_league_players where user_id = me for update;
  if found and old.team_season = s and old.team is distinct from p_team then
    if old.team_changed_on = today then raise exception 'roster_locked_today'; end if;
    counted := true;
  end if;
  insert into public.online_league_players as p
    (user_id, name, avatar_key, avatar_emotion, team, team_season, team_changed_on)
  values (me, left(btrim(p_name), 12), p_avatar_key, p_avatar_emotion, p_team, s, case when counted then today else null end)
  on conflict (user_id) do update set
    name = excluded.name,
    avatar_key = excluded.avatar_key,
    avatar_emotion = excluded.avatar_emotion,
    team = excluded.team,
    team_season = excluded.team_season,
    team_changed_on = case when counted then today else p.team_changed_on end,
    updated_at = now();
  insert into public.online_league_ratings (season, user_id) values (s, me)
    on conflict (season, user_id) do nothing;
  return jsonb_build_object('season', s, 'counted', counted);
end;
$$;

-- ---------------------------------------------------------------------------
-- 내 상태
-- ---------------------------------------------------------------------------
create or replace function public.ol_status()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s text := public.ol_season();
  today date := public.ol_today();
  cfg public.online_league_settings%rowtype;
  p public.online_league_players%rowtype;
  r public.online_league_ratings%rowtype;
  my_rank integer;
  player_count integer;
  used integer;
  open_match jsonb;
  blocked jsonb;
  unclaimed jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  perform public.ol_close_stale(me);
  select * into cfg from public.online_league_settings where id;
  select * into p from public.online_league_players where user_id = me;
  select * into r from public.online_league_ratings where season = s and user_id = me;
  select count(*) into player_count from public.online_league_ratings where season = s and games > 0;
  if r.games > 0 then
    select count(*) + 1 into my_rank from public.online_league_ratings x
      where x.season = s and x.games > 0 and x.rating > r.rating;
  end if;
  select count(*) into used from public.online_league_matches where attacker = me and started_on = today;
  select to_jsonb(m) - 'attacker' into open_match from public.online_league_matches m
    where m.attacker = me and m.finished_at is null order by m.started_at desc limit 1;
  -- 오늘 싸웠거나 이번 시즌 n번 만난 상대 (CPU 포함, 후보에서 뺀다)
  select coalesce(jsonb_agg(k), '[]'::jsonb) into blocked from (
    select opponent_key as k from public.online_league_matches
    where attacker = me and season = s
    group by opponent_key
    having bool_or(started_on = today) or count(*) >= cfg.same_opponent_per_season
  ) b;
  select coalesce(jsonb_agg(x.season order by x.season), '[]'::jsonb) into unclaimed from (
    select rr.season from public.online_league_ratings rr
    where rr.user_id = me and rr.season < s and rr.games > 0
      and not exists (select 1 from public.online_league_claims c where c.season = rr.season and c.user_id = me)
    order by rr.season desc limit 4
  ) x;
  return jsonb_build_object(
    'season', s,
    'season_ends_at', public.ol_season_end(),
    'today', today,
    'daily_limit', cfg.daily_limit,
    'used_today', used,
    'min_games_for_reward', cfg.min_games_for_reward,
    'same_opponent_per_season', cfg.same_opponent_per_season,
    'registered', p.user_id is not null,
    'name', p.name,
    'avatar_key', p.avatar_key,
    'avatar_emotion', p.avatar_emotion,
    'team', p.team,
    'team_season', p.team_season,
    'team_changed_today', coalesce(p.team_changed_on = today and p.team_season = s, false),
    'rating', coalesce(r.rating, 1000),
    'wins', coalesce(r.wins, 0),
    'losses', coalesce(r.losses, 0),
    'games', coalesce(r.games, 0),
    'def_wins', coalesce(r.def_wins, 0),
    'def_losses', coalesce(r.def_losses, 0),
    'rank', my_rank,
    'players', player_count,
    'open_match', open_match,
    'blocked', blocked,
    'unclaimed', unclaimed
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 매칭 후보 (2026-10-30 사용자: 상대 목록·새로고침 없이 [매칭] 한 번에 한 명).
--  players: 이번 시즌 로스터를 등록한 실제 플레이어 (1순위)
--  ghosts : 예전에 등록했지만 이번 시즌엔 아직 안 온 플레이어의 마지막 로스터 = 플레이어 CPU (2순위).
--           이름·프로필은 클라이언트가 무작위로 붙인다. 점수는 그 사람의 마지막 시즌 점수.
--  둘 다 나는 빼고, 오늘 만났거나 이번 시즌 n번 만난 사람('u:<id>', 같은 사람의 플레이어 CPU 도 같은 상대로 센다)은 뺀다.
--  점수가 가까운 순 (±100 안은 무작위), 각 20명까지. 규정 검사와 미리 넣은 CPU(3순위)는 클라이언트가 한다.
-- ---------------------------------------------------------------------------
drop function if exists public.ol_candidates();
create or replace function public.ol_match_pool()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s text := public.ol_season();
  today date := public.ol_today();
  cfg public.online_league_settings%rowtype;
  mine integer;
  real_players jsonb;
  ghost_players jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into cfg from public.online_league_settings where id;
  select coalesce((select rating from public.online_league_ratings where season = s and user_id = me), 1000) into mine;
  with blocked as (
    select m.opponent_key as k from public.online_league_matches m
    where m.attacker = me and m.season = s
    group by m.opponent_key
    having bool_or(m.started_on = today) or count(*) >= cfg.same_opponent_per_season
  ), pool as (
    select p.user_id, p.team, p.team_season = s as current_season,
           coalesce(
             case when p.team_season = s
               then (select r.rating from public.online_league_ratings r where r.season = s and r.user_id = p.user_id)
               else (select r.rating from public.online_league_ratings r where r.user_id = p.user_id order by r.season desc limit 1)
             end, 1000) as rating
    from public.online_league_players p
    where p.user_id <> me
      and not exists (select 1 from blocked b where b.k = 'u:' || p.user_id::text)
  )
  select
    coalesce((select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'team', x.team, 'rating', x.rating))
      from (select * from pool where current_season order by greatest(abs(rating - mine), 100), random() limit 20) x), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'team', x.team, 'rating', x.rating))
      from (select * from pool where not current_season order by greatest(abs(rating - mine), 100), random() limit 20) x), '[]'::jsonb)
  into real_players, ghost_players;
  return jsonb_build_object('rating', mine, 'players', real_players, 'ghosts', ghost_players);
end;
$$;

-- ---------------------------------------------------------------------------
-- 시리즈 시작. 상대는 셋 중 하나:
--  p_defender: 실제 플레이어 (이름·프로필·점수는 서버 것, 상대에게 방어 전적이 쌓인다)
--  p_ghost   : 플레이어 CPU (그 사람의 저장된 로스터 + 클라이언트가 붙인 무작위 이름·프로필, 점수는 마지막 시즌 점수)
--  p_cpu_id  : 미리 넣은 가상 플레이어 CPU (data/online_cpu.json, 로스터·점수를 클라이언트가 보낸다)
-- 플레이어 CPU·CPU 는 cpu_id 가 있어 K=16 이고, 방어 전적은 없다.
-- ---------------------------------------------------------------------------
drop function if exists public.ol_start(uuid, text, text, jsonb);
create or replace function public.ol_start(
  p_defender uuid default null,
  p_ghost uuid default null,
  p_cpu_id text default null,
  p_cpu_name text default null,
  p_cpu_team jsonb default null,
  p_avatar_key text default null,
  p_avatar_emotion text default null,
  p_cpu_rating integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s text := public.ol_season();
  today date := public.ol_today();
  cfg public.online_league_settings%rowtype;
  mine public.online_league_players%rowtype;
  opp public.online_league_players%rowtype;
  key text;
  used integer;
  met integer;
  met_today boolean;
  face text := case when coalesce(p_avatar_key, '') ~ '^[0-9]{4}(-[0-9]{4}){0,2}$' then p_avatar_key else '0025' end;
  mood text := case when coalesce(p_avatar_emotion, '') ~ '^[A-Za-z0-9-]{1,24}$' then p_avatar_emotion else 'Normal' end;
  label text := left(coalesce(nullif(btrim(p_cpu_name), ''), 'CPU'), 12);
  existing public.online_league_matches%rowtype;
  created public.online_league_matches%rowtype;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if (p_defender is not null)::int + (p_ghost is not null)::int + (p_cpu_id is not null)::int <> 1 then raise exception 'bad_opponent'; end if;
  select * into mine from public.online_league_players where user_id = me for update;
  if not found or mine.team_season <> s then raise exception 'no_roster'; end if;
  perform public.ol_close_stale(me);
  select * into cfg from public.online_league_settings where id;
  -- 끝나지 않은 시리즈가 있으면 그것을 이어한다
  select * into existing from public.online_league_matches
    where attacker = me and finished_at is null order by started_at desc limit 1;
  if found then
    return jsonb_build_object('resumed', true, 'match', to_jsonb(existing) - 'attacker');
  end if;
  select count(*) into used from public.online_league_matches where attacker = me and started_on = today;
  if used >= cfg.daily_limit then raise exception 'daily_limit'; end if;
  key := case
    when p_defender is not null then 'u:' || p_defender::text
    when p_ghost is not null then 'u:' || p_ghost::text
    else 'c:' || p_cpu_id end;
  select count(*), coalesce(bool_or(started_on = today), false) into met, met_today
    from public.online_league_matches where attacker = me and season = s and opponent_key = key;
  if met_today or met >= cfg.same_opponent_per_season then raise exception 'opponent_blocked'; end if;
  if p_defender is not null then
    if p_defender = me then raise exception 'bad_opponent'; end if;
    select * into opp from public.online_league_players where user_id = p_defender and team_season = s;
    if not found then raise exception 'opponent_gone'; end if;
    insert into public.online_league_matches
      (season, attacker, defender, opponent_key, defender_team, defender_name, defender_avatar_key,
       defender_avatar_emotion, defender_rating, started_on)
    values (s, me, p_defender, key, opp.team, opp.name, opp.avatar_key, opp.avatar_emotion,
      coalesce((select rating from public.online_league_ratings where season = s and user_id = p_defender), 1000), today)
    returning * into created;
  elsif p_ghost is not null then
    if p_ghost = me then raise exception 'bad_opponent'; end if;
    select * into opp from public.online_league_players where user_id = p_ghost;
    if not found then raise exception 'opponent_gone'; end if;
    insert into public.online_league_matches
      (season, attacker, cpu_id, opponent_key, defender_team, defender_name, defender_avatar_key,
       defender_avatar_emotion, defender_rating, started_on)
    values (s, me, 'ghost', key, opp.team, label, face, mood,
      coalesce((select rating from public.online_league_ratings where user_id = p_ghost order by season desc limit 1), 1000), today)
    returning * into created;
  else
    if char_length(p_cpu_id) > 40 or not public.ol_valid_team(p_cpu_team, 1, 6) then raise exception 'bad_opponent'; end if;
    insert into public.online_league_matches
      (season, attacker, cpu_id, opponent_key, defender_team, defender_name, defender_avatar_key,
       defender_avatar_emotion, defender_rating, started_on)
    values (s, me, p_cpu_id, key, p_cpu_team, label, face, mood,
      least(greatest(coalesce(p_cpu_rating, 1000), 500), 2000), today)
    returning * into created;
  end if;
  insert into public.online_league_ratings (season, user_id) values (s, me)
    on conflict (season, user_id) do nothing;
  return jsonb_build_object('resumed', false, 'match', to_jsonb(created) - 'attacker');
end;
$$;

-- ---------------------------------------------------------------------------
-- 시리즈 결과 보고 (본인 · 한 번 · 시작 뒤 60분 안)
-- ---------------------------------------------------------------------------
create or replace function public.ol_finish(p_match uuid, p_result text, p_score text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  m public.online_league_matches%rowtype;
  minutes integer;
  change integer;
  r public.online_league_ratings%rowtype;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_result not in ('W', 'L') or coalesce(p_score, '') !~ '^[0-2]-[0-2]$' then raise exception 'bad_result'; end if;
  perform 1 from public.online_league_players where user_id = me for update;
  select series_minutes into minutes from public.online_league_settings where id;
  select * into m from public.online_league_matches
    where id = p_match and attacker = me and finished_at is null
      and started_at >= now() - make_interval(mins => coalesce(minutes, 60));
  if not found then raise exception 'match_closed'; end if;
  change := public.ol_apply_result(m.id, p_result, p_score);
  select * into r from public.online_league_ratings where season = m.season and user_id = me;
  return jsonb_build_object('delta', change, 'rating', r.rating, 'wins', r.wins, 'losses', r.losses, 'games', r.games);
end;
$$;

-- ---------------------------------------------------------------------------
-- 순위표 (도전을 한 번이라도 한 사람만)
-- ---------------------------------------------------------------------------
create or replace function public.ol_leaderboard(p_season text default null, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  s text := coalesce(p_season, public.ol_season());
  top jsonb;
  mine jsonb;
  total integer;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select count(*) into total from public.online_league_ratings where season = s and games > 0;
  with ranked as (
    select r.user_id, r.rating, r.wins, r.losses, r.games, r.def_wins, r.def_losses,
           p.name, p.avatar_key, p.avatar_emotion,
           -- 점수가 같으면 공동 순위 (승수는 같은 순위 안의 표시 순서만)
           rank() over (order by r.rating desc) as rank
    from public.online_league_ratings r
    join public.online_league_players p on p.user_id = r.user_id
    where r.season = s and r.games > 0
  )
  select
    coalesce((select jsonb_agg(to_jsonb(x) order by x.rank, x.wins desc) from (select * from ranked order by rank, wins desc limit least(greatest(p_limit, 1), 100)) x), '[]'::jsonb),
    (select to_jsonb(y) from ranked y where y.user_id = me)
  into top, mine;
  return jsonb_build_object('season', s, 'players', total, 'top', top, 'me', mine);
end;
$$;

-- ---------------------------------------------------------------------------
-- 지난 시즌 보상 받기 (한 번만). 보상 내용은 클라이언트가 시즌 보상표로 정한다
-- ---------------------------------------------------------------------------
create or replace function public.ol_claim(p_season text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  cfg public.online_league_settings%rowtype;
  r public.online_league_ratings%rowtype;
  my_rank integer;
  total integer;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if p_season is null or p_season >= public.ol_season() then raise exception 'season_not_over'; end if;
  perform 1 from public.online_league_players where user_id = me for update;
  if exists (select 1 from public.online_league_claims where season = p_season and user_id = me) then
    return jsonb_build_object('season', p_season, 'already', true);
  end if;
  select * into cfg from public.online_league_settings where id;
  select * into r from public.online_league_ratings where season = p_season and user_id = me;
  select count(*) into total from public.online_league_ratings where season = p_season and games > 0;
  if r.games > 0 then
    select count(*) + 1 into my_rank from public.online_league_ratings x
      where x.season = p_season and x.games > 0 and x.rating > r.rating;
  end if;
  insert into public.online_league_claims (season, user_id, rank, rating, games)
    values (p_season, me, my_rank, r.rating, coalesce(r.games, 0));
  return jsonb_build_object(
    'season', p_season,
    'already', false,
    'eligible', coalesce(r.games, 0) >= cfg.min_games_for_reward,
    'rank', my_rank,
    'rating', r.rating,
    'games', coalesce(r.games, 0),
    'players', total
  );
end;
$$;

-- 함수는 로그인한 사람만 (내부용 ol_apply_result · ol_close_stale 은 아무도 직접 못 부른다)
revoke all on function public.ol_apply_result(uuid, text, text) from public, anon, authenticated;
revoke all on function public.ol_close_stale(uuid) from public, anon, authenticated;
revoke all on function public.ol_register(text, text, text, jsonb) from public, anon;
revoke all on function public.ol_status() from public, anon;
revoke all on function public.ol_match_pool() from public, anon;
revoke all on function public.ol_start(uuid, uuid, text, text, jsonb, text, text, integer) from public, anon;
revoke all on function public.ol_finish(uuid, text, text) from public, anon;
revoke all on function public.ol_leaderboard(text, integer) from public, anon;
revoke all on function public.ol_claim(text) from public, anon;
grant execute on function public.ol_register(text, text, text, jsonb) to authenticated;
grant execute on function public.ol_status() to authenticated;
grant execute on function public.ol_match_pool() to authenticated;
grant execute on function public.ol_start(uuid, uuid, text, text, jsonb, text, text, integer) to authenticated;
grant execute on function public.ol_finish(uuid, text, text) to authenticated;
grant execute on function public.ol_leaderboard(text, integer) to authenticated;
grant execute on function public.ol_claim(text) to authenticated;
grant execute on function public.ol_season() to authenticated;
