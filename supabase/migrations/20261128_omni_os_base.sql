-- Omni OS: estrutura base (aditiva e idempotente)
-- Seguro para rodar em um Supabase compartilhado: nao altera nem remove tabelas existentes.

create table if not exists public.hunter_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  hunter_name text not null check (char_length(trim(hunter_name)) between 2 and 20),
  weekly_goal_hours integer not null default 14 check (weekly_goal_hours in (10, 14, 20)),
  starting_class text not null check (starting_class in ('estudioso', 'praticante', 'resiliente')),
  global_level integer not null default 1 check (global_level >= 1),
  global_xp integer not null default 0 check (global_xp >= 0),
  rank text not null default 'E' check (rank in ('E', 'D', 'C', 'B', 'A', 'S')),
  "int" integer not null default 10,
  agi integer not null default 10,
  vit integer not null default 10,
  per integer not null default 10,
  dis integer not null default 10,
  ret integer not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  name text not null,
  active boolean not null default true,
  level integer not null default 1 check (level >= 1),
  xp integer not null default 0 check (xp >= 0),
  rank text not null default 'E' check (rank in ('E', 'D', 'C', 'B', 'A', 'S')),
  created_at timestamptz not null default now(),
  unique (user_id, slug)
);

create table if not exists public.evidences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  note text not null,
  xp_gained integer not null default 20 check (xp_gained >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_omni_subjects_user_id on public.subjects (user_id);
create index if not exists idx_omni_evidences_user_id_created_at on public.evidences (user_id, created_at desc);
create index if not exists idx_omni_evidences_subject_id on public.evidences (subject_id);

-- Atualiza updated_at automaticamente em hunter_profiles (nome isolado com prefixo omni_os_)
create or replace function public.omni_os_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgname = 'omni_os_hunter_profiles_updated_at'
  ) then
    create trigger omni_os_hunter_profiles_updated_at
      before update on public.hunter_profiles
      for each row
      execute function public.omni_os_set_updated_at();
  end if;
end
$$;

-- Row Level Security (RLS): cada usuario acessa apenas as proprias linhas
alter table public.hunter_profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.evidences enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'hunter_profiles'
      and policyname = 'omni_os_hunter_profiles_own_rows'
  ) then
    create policy omni_os_hunter_profiles_own_rows
      on public.hunter_profiles
      for all
      to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'subjects'
      and policyname = 'omni_os_subjects_own_rows'
  ) then
    create policy omni_os_subjects_own_rows
      on public.subjects
      for all
      to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'evidences'
      and policyname = 'omni_os_evidences_own_rows'
  ) then
    create policy omni_os_evidences_own_rows
      on public.evidences
      for all
      to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end
$$;
