-- Omni OS AVA: tabelas novas (aditivo e idempotente)
-- Nao altera nem apaga nenhuma tabela existente (hunter_profiles, subjects, study_evidences, flashcards_fsrs).
-- Cole e execute este arquivo em: Supabase -> SQL Editor.

create table if not exists public.ava_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  order_index integer not null default 1 check (order_index >= 1),
  title text not null,
  status text not null default 'pendente' check (status in ('pendente', 'concluido')),
  duration_minutes integer not null default 15 check (duration_minutes > 0),
  time_spent_seconds integer not null default 0 check (time_spent_seconds >= 0),
  video_source text check (video_source in ('youtube_api', 'manual')),
  video_id text,
  video_url text,
  video_title text,
  summary_md text,
  dynamic_activity jsonb,
  last_accessed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ava_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  lesson_id uuid references public.ava_lessons(id) on delete set null,
  format text not null check (format in ('objetiva', 'aberta', 'redacao', 'codigo')),
  difficulty text not null default 'media' check (difficulty in ('facil', 'media', 'dificil')),
  statement text not null,
  options jsonb,
  correct_option text check (correct_option is null or correct_option in ('A', 'B', 'C', 'D', 'E')),
  rubric jsonb,
  explanation text,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'discarded')),
  created_at timestamptz not null default now()
);

create table if not exists public.ava_assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  lesson_id uuid references public.ava_lessons(id) on delete set null,
  kind text not null check (kind in ('exercicio_aula', 'simulado', 'prova_avs')),
  title text not null,
  status text not null default 'em_andamento' check (status in ('em_andamento', 'concluido')),
  score_achieved numeric(5,2),
  max_score numeric(5,2),
  evidence_id uuid references public.study_evidences(id) on delete set null,
  scheduled_for date,
  printed_at timestamptz,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ava_assessment_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  assessment_id uuid not null references public.ava_assessments(id) on delete cascade,
  question_id uuid not null references public.ava_questions(id) on delete cascade,
  position integer not null check (position >= 1),
  is_review_topic boolean not null default false,
  user_answer text,
  confidence text check (confidence is null or confidence in ('certeza', 'duvida', 'chute')),
  is_correct boolean,
  score numeric(5,2),
  ai_feedback text,
  answered_at timestamptz,
  unique (assessment_id, position)
);

-- Indices para consultas rapidas por usuario, disciplina, aula e status de verificacao
create index if not exists idx_ava_lessons_user_subject
  on public.ava_lessons (user_id, subject_id, order_index);

create index if not exists idx_ava_lessons_last_accessed
  on public.ava_lessons (user_id, last_accessed_at desc);

create index if not exists idx_ava_questions_user_subject_status
  on public.ava_questions (user_id, subject_id, verification_status);

create index if not exists idx_ava_assessments_user_subject
  on public.ava_assessments (user_id, subject_id, kind);

create index if not exists idx_ava_assessment_items_assessment
  on public.ava_assessment_items (assessment_id, position);

-- Permissoes para o role authenticated
grant select, insert, update, delete on
  public.ava_lessons,
  public.ava_questions,
  public.ava_assessments,
  public.ava_assessment_items
to authenticated;

-- Row Level Security (RLS): cada usuario acessa apenas as proprias linhas
alter table public.ava_lessons enable row level security;
alter table public.ava_questions enable row level security;
alter table public.ava_assessments enable row level security;
alter table public.ava_assessment_items enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ava_lessons' and policyname = 'ava_lessons_own_rows'
  ) then
    create policy ava_lessons_own_rows on public.ava_lessons
      for all to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ava_questions' and policyname = 'ava_questions_own_rows'
  ) then
    create policy ava_questions_own_rows on public.ava_questions
      for all to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ava_assessments' and policyname = 'ava_assessments_own_rows'
  ) then
    create policy ava_assessments_own_rows on public.ava_assessments
      for all to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ava_assessment_items' and policyname = 'ava_assessment_items_own_rows'
  ) then
    create policy ava_assessment_items_own_rows on public.ava_assessment_items
      for all to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end
$$;
