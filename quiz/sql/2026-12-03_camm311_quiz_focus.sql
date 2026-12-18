-- CAMM 311 quiz: FOCUS RULE (web) + device + lecturer settings. FOR REVIEW, NOT APPLIED. Additive only: existing scores and answers are unchanged.
-- Needs 2026-11-19_camm311_quiz.sql (and the 2026-12-02 register file) already applied. Rollback: 2026-12-03_camm311_quiz_focus_rollback.sql
-- One transaction. Nothing here writes to existing rows except the four new columns' defaults.
begin;

-- ---------- guard: the 19/11 and 02/12 files are applied and the board function is the one this file replaces ----------
do $guard$
declare m text;
begin
  if to_regclass('public.cut_camm311_quiz') is null or to_regclass('public.cut_camm311_quiz_attempts') is null
     or to_regclass('public.cut_camm311_quiz_answers') is null
     or to_regprocedure('public.cut_camm311_quiz_auth(uuid,uuid)') is null
     or to_regprocedure('public.cut_camm311_quiz_sweep(uuid)') is null then
    raise exception 'STOP: apply 2026-11-19_camm311_quiz.sql first';
  end if;
  if not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cut_camm311_quiz_register_start') then
    raise exception 'STOP: apply 2026-12-02_camm311_quiz_register.sql first';
  end if;
  -- body fingerprint: the 19/11 board, or this file's board (re-run)
  select md5(replace(prosrc, chr(13), '')) into m from pg_proc where oid = to_regprocedure('public.cut_camm311_quiz_board(int,text,boolean)');
  if m is null or m not in ('0f1f9a7928e3c52e7c7567b304c3826a', '69b2746cea28cc6dc07d1b155ce344ce', 'd97837c4e4409b7b9073b6d04ca741c2') then
    raise exception 'STOP: cut_camm311_quiz_board is not the expected version (md5 %)', coalesce(m, 'missing');
  end if;
end $guard$;

-- ---------- 4 settings on the quiz row ----------
alter table public.cut_camm311_quiz add column if not exists focus_warn  int  not null default 1;
alter table public.cut_camm311_quiz add column if not exists focus_flag  int  not null default 2;
alter table public.cut_camm311_quiz add column if not exists focus_close int;                      -- null = the 3rd-loss close is OFF
alter table public.cut_camm311_quiz add column if not exists require_app text not null default 'none';
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'cut_camm311_quiz_require_app_chk') then
    alter table public.cut_camm311_quiz add constraint cut_camm311_quiz_require_app_chk check (require_app in ('none','android'));
  end if;
end $c$;

-- ---------- events (RLS on, no policy = no anon access) ----------
create table if not exists public.cut_camm311_quiz_events (
  id         bigserial primary key,
  attempt_id uuid not null references public.cut_camm311_quiz_attempts(id) on delete cascade,
  at         timestamptz not null default now(),
  kind       text not null check (kind in ('blur','focus_lost','hidden','resize','unpinned','pinned','app_start','secure')),
  idx        int,
  dur_ms     int,
  client     text check (client in ('web_android','web_ios','web_other','app_android','app_ios'))
);
alter table public.cut_camm311_quiz_events add column if not exists excused_at timestamptz;  -- lecturer undo: an excused event no longer counts
create index if not exists cut_camm311_quiz_events_att on public.cut_camm311_quiz_events(attempt_id, at);
alter table public.cut_camm311_quiz_events enable row level security;
revoke all on public.cut_camm311_quiz_events from anon, authenticated;
revoke all on sequence public.cut_camm311_quiz_events_id_seq from anon, authenticated;

-- ---------- helper: finish an attempt (focus_close reached): open -> 'timeout', unserved -> 'timeout' rows with opt_order '{}'. Same pattern as sweep. ----------
create or replace function public.cut_camm311_quiz_focus_finish(p_attempt uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.cut_camm311_quiz_attempts; total int;
begin
  select * into a from public.cut_camm311_quiz_attempts where id = p_attempt;
  if not found then return; end if;
  total := array_length(a.q_order, 1);
  update public.cut_camm311_quiz_answers set state = 'timeout', closed_at = now() where attempt_id = a.id and state = 'open';
  insert into public.cut_camm311_quiz_answers(attempt_id, idx, question_id, opt_order, state, closed_at)
  select a.id, g - 1, a.q_order[g], '{}', 'timeout', now()
    from generate_series(1, total) g
   where not exists (select 1 from public.cut_camm311_quiz_answers w where w.attempt_id = a.id and w.idx = g - 1);
end $$;

-- ---------- student RPC: record one event ----------
-- kind 'focus_lost' also locks the open question (like leave) and, if focus_close is set and reached, finishes the attempt.
-- kind 'focus_back' only lengthens the last focus_lost of that question (real time away). A finished attempt answers reason 'finished'.
create or replace function public.cut_camm311_quiz_event(p_attempt uuid, p_token uuid, p_kind text, p_idx int default null, p_dur_ms int default null, p_client text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare a public.cut_camm311_quiz_attempts; qz public.cut_camm311_quiz; lost int; fin boolean := false; n int; locked_idx int := null; open_n int; done_n int;
begin
  a := public.cut_camm311_quiz_auth(p_attempt, p_token);
  if p_kind is null or p_kind not in ('blur','focus_lost','focus_back','hidden','resize','unpinned','pinned','app_start','secure') then
    return jsonb_build_object('error', 'bad_kind');
  end if;
  if p_client is not null and p_client not in ('web_android','web_ios','web_other','app_android','app_ios') then p_client := null; end if;
  select * into qz from public.cut_camm311_quiz where id = a.quiz_id;
  -- same checks as next/submit
  if not qz.active then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if not a.approved then return jsonb_build_object('ok', false, 'reason', 'pending'); end if;
  if qz.run_at is null then return jsonb_build_object('ok', false, 'reason', 'lobby'); end if;
  if public.cut_camm311_quiz_sweep(a.id) then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  -- 'focus_back': the page reports the real time away once focus returns. It only lengthens the duration of that question's focus_lost; it is not a new event and never counts.
  if p_kind = 'focus_back' then
    update public.cut_camm311_quiz_events set dur_ms = least(greatest(coalesce(p_dur_ms, 0), dur_ms), 3600000)
     where id = (select e.id from public.cut_camm311_quiz_events e where e.attempt_id = a.id and e.kind = 'focus_lost' and e.idx is not distinct from p_idx order by e.at desc limit 1);
    return jsonb_build_object('ok', true);
  end if;
  -- an attempt that is already finished (every question closed, or closed by focus_close) takes no more events
  select count(*) filter (where state = 'open'), count(*) into open_n, done_n from public.cut_camm311_quiz_answers where attempt_id = a.id;
  if open_n = 0 and done_n > 0 and done_n >= coalesce(array_length(a.q_order, 1), 0) then return jsonb_build_object('ok', false, 'reason', 'finished'); end if;
  -- a focus loss locks the open question first; only the question this call really locked is stored on the event (and can be credited later)
  if p_kind = 'focus_lost' and p_idx is not null then
    update public.cut_camm311_quiz_answers set state = 'left', closed_at = now()
     where attempt_id = a.id and idx = p_idx and state = 'open';
    if found then locked_idx := p_idx; end if;
  end if;
  select count(*) into n from public.cut_camm311_quiz_events where attempt_id = a.id;
  if n < 300 or (p_kind = 'focus_lost' and n < 1000) then   -- the 300 cap does not drop a focus loss; a hard cap of 1000 stops a script flooding the table
    insert into public.cut_camm311_quiz_events(attempt_id, kind, idx, dur_ms, client)
    values (a.id, p_kind, case when p_kind = 'focus_lost' then locked_idx else p_idx end, least(greatest(coalesce(p_dur_ms, 0), 0), 3600000), p_client);
  end if;
  select count(*) into lost from public.cut_camm311_quiz_events where attempt_id = a.id and kind = 'focus_lost' and excused_at is null;
  if p_kind = 'focus_lost' and qz.focus_close is not null and lost >= qz.focus_close then
    perform public.cut_camm311_quiz_focus_finish(a.id);
    fin := true;
  end if;
  return jsonb_build_object('ok', true, 'focus_lost', lost, 'warn', qz.focus_warn, 'flag', qz.focus_flag, 'close', qz.focus_close, 'finished', fin);
end $$;

-- NOTE require_app: the 'android' setting is ADVISORY. Only the page checks it (the app flag can be faked); nothing server-side blocks a student. Default 'none'.
-- NOTE excuse: an excuse lowers the loss count but does NOT reopen an attempt that focus_close already finished.
-- ---------- lecturer RPC: the four settings. close = null switches the close rule off ----------
create or replace function public.cut_camm311_quiz_set_focus(p_quiz int, p_code text, p_warn int, p_flag int, p_close int, p_require_app text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare chk text;
begin
  chk := public.cut_camm311_quiz_lect_ok(p_quiz, p_code);
  if chk <> 'ok' then return jsonb_build_object('error', chk); end if;
  if p_warn is null or p_warn not between 1 and 10 or p_flag is null or p_flag not between 1 and 20
     or (p_close is not null and p_close not between 1 and 30) or p_require_app is null or p_require_app not in ('none','android') then
    return jsonb_build_object('error', 'bad_value');
  end if;
  update public.cut_camm311_quiz set focus_warn = p_warn, focus_flag = p_flag, focus_close = p_close, require_app = p_require_app where id = p_quiz;
  return jsonb_build_object('ok', true, 'warn', p_warn, 'flag', p_flag, 'close', p_close, 'require_app', p_require_app);
end $$;

-- ---------- extended: info (adds require_app) and board (adds focus_lost, focus_secs, client, pinned, avg_s, events, focus settings) ----------
create or replace function public.cut_camm311_quiz_info()
returns jsonb language sql security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object(
           'quiz_id', q.id, 'title', q.title, 'seconds', q.seconds,
           'n', q.n_questions,
           'open', (q.active and now() >= coalesce(q.opens_at, 'infinity') and now() <= coalesce(q.closes_at, '-infinity')),
           'closed', (now() > coalesce(q.closes_at, '-infinity') or not q.active),
           'running', (q.run_at is not null),
           'require_app', q.require_app,
           'started', (select count(*) from public.cut_camm311_quiz_attempts a where a.quiz_id = q.id),
           'opens_at', q.opens_at, 'closes_at', q.closes_at)
         from public.cut_camm311_quiz q where q.active order by q.id desc limit 1), jsonb_build_object('quiz_id', null));
$$;

create or replace function public.cut_camm311_quiz_board(p_quiz int, p_code text, p_scores boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare qz public.cut_camm311_quiz; res jsonb; chk text; closed boolean;
begin
  chk := public.cut_camm311_quiz_lect_ok(p_quiz, p_code);
  if chk <> 'ok' then return jsonb_build_object('error', chk); end if;
  select * into qz from public.cut_camm311_quiz where id = p_quiz;
  closed := now() > coalesce(qz.closes_at, '-infinity') or not qz.active;
  perform public.cut_camm311_quiz_sweep(a.id) from public.cut_camm311_quiz_attempts a where a.quiz_id = qz.id;
  select coalesce(jsonb_agg(r order by r ->> 'name'), '[]'::jsonb) into res from (
    select jsonb_strip_nulls(jsonb_build_object(
      'attempt', a.id,
      'name', s.first_name || ' ' || s.surname, 'section', s.section,
      'answered', count(w.*) filter (where w.state in ('answered','timeout','left')),
      'served', count(w.*),
      'n', array_length(a.q_order, 1),
      'correct', case when p_scores or closed then count(w.*) filter (where w.is_correct) end,
      'left', count(w.*) filter (where w.state = 'left'),
      'timeouts', count(w.*) filter (where w.state = 'timeout'),
      'dup', a.dup_count,
      'pending', not a.approved,
      'reset_pending', a.reset_pending,
      'finished', count(w.*) filter (where w.state <> 'open') = array_length(a.q_order, 1),
      'seen_s_ago', round(extract(epoch from now() - a.last_seen)),
      'focus_lost', (select count(*) from public.cut_camm311_quiz_events e where e.attempt_id = a.id and e.kind = 'focus_lost' and e.excused_at is null),
      'focus_secs', (select round(coalesce(sum(e.dur_ms), 0) / 1000.0, 1) from public.cut_camm311_quiz_events e where e.attempt_id = a.id and e.kind = 'focus_lost' and e.excused_at is null),
      'client', (select e.client from public.cut_camm311_quiz_events e where e.attempt_id = a.id and e.client is not null order by (e.kind = 'app_start') desc, e.at desc limit 1),
      'pinned', exists (select 1 from public.cut_camm311_quiz_events e where e.attempt_id = a.id and e.kind = 'pinned'),
      'avg_s', round((avg(extract(epoch from w.closed_at - w.served_at)) filter (where w.state = 'answered'))::numeric, 1),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'at', x.at, 'kind', x.kind, 'idx', x.idx, 'dur_ms', x.dur_ms, 'excused', x.excused_at is not null) order by x.at), '[]'::jsonb)
                   from (select e.id, e.at, e.kind, e.idx, e.dur_ms, e.excused_at from public.cut_camm311_quiz_events e where e.attempt_id = a.id order by e.at desc limit 60) x))) as r
    from public.cut_camm311_quiz_attempts a
    join public.cut_camm311_signups s on s.id = a.signup_id
    left join public.cut_camm311_quiz_answers w on w.attempt_id = a.id
    where a.quiz_id = qz.id group by a.id, s.id) t;
  return jsonb_build_object('title', qz.title, 'n', qz.n_questions, 'room_set', qz.room_hash is not null,
    'run_at', qz.run_at, 'running', qz.run_at is not null,
    'signed_up', (select count(distinct lower(e.email)) from public.cut_camm311_signups e),
    'missing', (select coalesce(jsonb_agg(jsonb_build_object('name', m.first_name || ' ' || m.surname, 'section', m.section) order by m.first_name, m.surname), '[]'::jsonb)
                  from (select distinct on (lower(e.email)) e.id, e.first_name, e.surname, e.section from public.cut_camm311_signups e order by lower(e.email), e.id) m
                 where not exists (select 1 from public.cut_camm311_quiz_attempts a where a.quiz_id = qz.id and a.signup_id = m.id)),
    'closed', closed, 'scores_visible', (p_scores or closed), 'students', res,
    'focus', jsonb_build_object('warn', qz.focus_warn, 'flag', qz.focus_flag, 'close', qz.focus_close, 'require_app', qz.require_app),
    'alerts', jsonb_build_object(
      'pool_short', qz.n_questions > (select count(*) from public.cut_camm311_quiz_questions x where x.quiz_id = qz.id),
      'room_guesses', (select count(*) from public.cut_camm311_quiz_fails f where f.quiz_id = qz.id and f.key = 'room' and f.at > now() - interval '10 minutes'),
      'unknown_emails', (select count(*) from public.cut_camm311_quiz_fails f where f.quiz_id = qz.id and f.key like 'em:%' and f.at > now() - interval '10 minutes'),
      'lecturer_code_fails', (select count(*) from public.cut_camm311_quiz_fails f where f.quiz_id = qz.id and f.key = 'lect' and f.at > now() - interval '10 minutes')));
end $$;

-- ---------- grants: same pattern as the rest ----------
-- ---------- lecturer RPC: excuse one focus_lost event (undo of a harmless one: rotation, keyboard, notification) ----------
-- The event stays in the log, marked excused, and stops counting toward warn / flag / close. p_credit = true also marks the locked question correct.
create or replace function public.cut_camm311_quiz_excuse(p_quiz int, p_code text, p_event bigint, p_credit boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare chk text; ev public.cut_camm311_quiz_events; n int := 0;
begin
  chk := public.cut_camm311_quiz_lect_ok(p_quiz, p_code);
  if chk <> 'ok' then return jsonb_build_object('error', chk); end if;
  select e.* into ev from public.cut_camm311_quiz_events e
    join public.cut_camm311_quiz_attempts a on a.id = e.attempt_id
   where e.id = p_event and a.quiz_id = p_quiz and e.kind = 'focus_lost';
  if not found then return jsonb_build_object('error', 'no_event'); end if;
  update public.cut_camm311_quiz_events set excused_at = coalesce(excused_at, now()) where id = ev.id;
  if coalesce(p_credit, false) and ev.idx is not null then
    update public.cut_camm311_quiz_answers set is_correct = true
     where attempt_id = ev.attempt_id and idx = ev.idx and state = 'left';
    get diagnostics n = row_count;
  end if;
  return jsonb_build_object('ok', true, 'credited', n > 0);
end $$;

revoke all on function public.cut_camm311_quiz_focus_finish(uuid) from public, anon, authenticated;
revoke all on function public.cut_camm311_quiz_event(uuid, uuid, text, int, int, text),
  public.cut_camm311_quiz_set_focus(int, text, int, int, int, text), public.cut_camm311_quiz_excuse(int, text, bigint, boolean) from public;
grant execute on function public.cut_camm311_quiz_event(uuid, uuid, text, int, int, text),
  public.cut_camm311_quiz_set_focus(int, text, int, int, int, text), public.cut_camm311_quiz_excuse(int, text, bigint, boolean) to anon, authenticated;
revoke all on function public.cut_camm311_quiz_info(), public.cut_camm311_quiz_board(int, text, boolean) from public;
grant execute on function public.cut_camm311_quiz_info(), public.cut_camm311_quiz_board(int, text, boolean) to anon, authenticated;

commit;

-- ---------- VERIFY (read-only; the last row must say 99 ALL YES) ----------
with c(n, check_name, ok) as (values
  (1, '4 settings columns', (select count(*) = 4 from information_schema.columns where table_schema = 'public' and table_name = 'cut_camm311_quiz' and column_name in ('focus_warn','focus_flag','focus_close','require_app'))),
  (2, 'events table with RLS', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.cut_camm311_quiz_events')), false)),
  (3, 'anon cannot read events', not has_table_privilege('anon', 'public.cut_camm311_quiz_events', 'select')),
  (4, '4 new functions', (select count(*) = 4 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cut_camm311_quiz_event','cut_camm311_quiz_set_focus','cut_camm311_quiz_focus_finish','cut_camm311_quiz_excuse'))),
  (5, 'anon cannot run focus_finish', not has_function_privilege('anon', 'public.cut_camm311_quiz_focus_finish(uuid)', 'execute')),
  (6, 'new board function', (select md5(replace(prosrc, chr(13), '')) = 'd97837c4e4409b7b9073b6d04ca741c2' from pg_proc where oid = to_regprocedure('public.cut_camm311_quiz_board(int,text,boolean)'))),
  (7, 'no quiz requires the app', not exists (select 1 from public.cut_camm311_quiz where require_app <> 'none')),
  (8, 'event function is this version', (select md5(replace(prosrc, chr(13), '')) = '174fff5ae82058c9961b8e97103f8a86' from pg_proc where oid = to_regprocedure('public.cut_camm311_quiz_event(uuid,uuid,text,int,int,text)'))))
select n, check_name, case when ok then 'YES' else 'NO' end as result from c
union all
select 99, 'ALL', case when bool_and(coalesce(ok, false)) then 'ALL YES' else 'NOT OK' end from c
order by n;
