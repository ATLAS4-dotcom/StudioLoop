-- v0.5: "Ask a question" reaches the seller. Until now the item page's Ask sheet sent nothing: its
-- toast said the question was sent, and no seller ever saw it. From here on:
--   * public.questions is one thread per listing and asker (a second question joins the first);
--   * public.question_messages holds what both sides write, under the same rules as deal messages:
--     only the asker and the seller read them, and a message Safety holds reaches only its sender;
--   * a question whose first message Safety held stays invisible to the seller (questions.held);
--   * the browser writes nothing: /api/questions stores every message after Safety (server only).

-- ---------- tables ----------
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  listing_id text not null references public.listings (id) on delete cascade,
  asker_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  -- The first message was held by Safety: the seller never sees this thread.
  held boolean not null default false,
  -- Set when the seller's first reply that Safety let through is stored (the "Answered" pill).
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint questions_not_your_own check (asker_id <> seller_id),
  constraint questions_one_thread unique (listing_id, asker_id)
);
create index questions_asker_idx on public.questions (asker_id);
create index questions_seller_idx on public.questions (seller_id);

create table public.question_messages (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  verdict text not null check (verdict in ('allow', 'review', 'block')),
  category text,
  source text not null check (source in ('regex', 'claude', 'fallback')),
  held boolean not null default false,
  created_at timestamptz not null default now()
);
create index question_messages_thread_idx on public.question_messages (question_id, created_at);
create index question_messages_sender_idx on public.question_messages (sender_id);

-- ---------- RLS: read your own threads; no API writes ----------
alter table public.questions enable row level security;
alter table public.question_messages enable row level security;
revoke all on public.questions, public.question_messages from anon, authenticated;
grant all on public.questions, public.question_messages to service_role;
grant select on public.questions, public.question_messages to authenticated;

create policy "questions: the asker reads theirs; the seller unless Safety held it" on public.questions
  for select to authenticated using (
    asker_id = (select p.id from public.profiles p where p.user_id = (select auth.uid()))
    or (held = false and seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid()))));

-- The subquery runs under the questions policy above, so a held thread is out of the seller's reach here too.
create policy "question_messages: thread members read; held ones only by their sender" on public.question_messages
  for select to authenticated using (
    question_id in (select q.id from public.questions q)
    and (held = false or sender_id = (select p.id from public.profiles p where p.user_id = (select auth.uid()))));

-- ---------- rate limits: questions get their own budget ----------
alter table public.ai_usage drop constraint ai_usage_route_check;
alter table public.ai_usage add constraint ai_usage_route_check
  check (route in ('draft', 'safety', 'loopy', 'deals', 'listings', 'questions'));
