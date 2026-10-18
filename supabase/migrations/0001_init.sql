-- POKEMON BRAVE LEAGUE: Google 로그인 + 클라우드 세이브 스키마
-- Supabase SQL Editor 또는 `supabase db push`로 적용한다.
--
-- 원칙
--  * profiles/career_saves 모두 RLS로 본인 행만 접근한다.
--  * Google 프로필은 auth.users의 raw_user_meta_data에서 복사한다.
--  * 세이브는 JSONB 하나로 두고, schema_version/revision으로 마이그레이션·충돌을 다룬다.
--  * service role key는 서버(Edge Function)에만 두고 절대 브라우저에 넣지 않는다.

-- ---------------------------------------------------------------------------
-- profiles: 화면에 보여 줄 이름·사진. Google 계정 자체는 auth.users가 들고 있다.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

revoke all on public.profiles from anon;
grant select, update on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- career_saves: 계정당 슬롯별 커리어 세이브. 게스트는 이 테이블을 쓰지 않는다.
-- ---------------------------------------------------------------------------
create table if not exists public.career_saves (
  user_id uuid not null references auth.users (id) on delete cascade,
  slot integer not null default 0 check (slot >= 0 and slot < 10),
  schema_version integer not null default 1 check (schema_version >= 1),
  revision integer not null default 0 check (revision >= 0),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, slot),
  constraint career_saves_data_size check (octet_length(data::text) <= 524288)
);

alter table public.career_saves enable row level security;

drop policy if exists "career_saves_owner_all" on public.career_saves;
create policy "career_saves_owner_all"
  on public.career_saves
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public.career_saves from anon;
grant select, insert, update, delete on public.career_saves to authenticated;

create index if not exists career_saves_user_updated_idx
  on public.career_saves (user_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- updated_at 자동 갱신
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists career_saves_touch_updated_at on public.career_saves;
create trigger career_saves_touch_updated_at
  before update on public.career_saves
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Google 가입 직후 profiles 행 만들기
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      '플레이어'
    ),
    nullif(
      coalesce(
        new.raw_user_meta_data ->> 'avatar_url',
        new.raw_user_meta_data ->> 'picture'
      ),
      ''
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
