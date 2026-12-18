-- Rollback for 2026-12-03_camm311_quiz_focus.sql. FOR REVIEW, NOT APPLIED.
-- Restores the previous info and board functions, drops the focus RPCs, the events table and the four settings columns.
-- REFUSES to run while any focus event exists (it would destroy the focus log). To delete anyway, run first in the same session:
--     set camm311.force_rollback = 'YES_DELETE_FOCUS_LOG';
-- NOTE: points given with 'Excuse + credit' stay in the answers table after a rollback, with no trace of why. Run this only if you accept that.
-- NOTE: this file overwrites the info and board functions with the 19/11 versions, whatever is live now.
begin;

do $guard$
begin
  if to_regclass('public.cut_camm311_quiz_events') is not null
     and exists (select 1 from public.cut_camm311_quiz_events)
     and coalesce(current_setting('camm311.force_rollback', true), '') <> 'YES_DELETE_FOCUS_LOG' then
    raise exception 'Focus events exist. Rollback refused. Set camm311.force_rollback to YES_DELETE_FOCUS_LOG to delete them.';
  end if;
end $guard$;

create or replace function public.cut_camm311_quiz_info()
returns jsonb language sql security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object(
           'quiz_id', q.id, 'title', q.title, 'seconds', q.seconds,
           'n', q.n_questions,
           'open', (q.active and now() >= coalesce(q.opens_at, 'infinity') and now() <= coalesce(q.closes_at, '-infinity')),
           'closed', (now() > coalesce(q.closes_at, '-infinity') or not q.active),
           'running', (q.run_at is not null),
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
      'seen_s_ago', round(extract(epoch from now() - a.last_seen)))) as r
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
    'alerts', jsonb_build_object(
      'pool_short', qz.n_questions > (select count(*) from public.cut_camm311_quiz_questions x where x.quiz_id = qz.id),
      'room_guesses', (select count(*) from public.cut_camm311_quiz_fails f where f.quiz_id = qz.id and f.key = 'room' and f.at > now() - interval '10 minutes'),
      'unknown_emails', (select count(*) from public.cut_camm311_quiz_fails f where f.quiz_id = qz.id and f.key like 'em:%' and f.at > now() - interval '10 minutes'),
      'lecturer_code_fails', (select count(*) from public.cut_camm311_quiz_fails f where f.quiz_id = qz.id and f.key = 'lect' and f.at > now() - interval '10 minutes')));
end $$;

drop function if exists public.cut_camm311_quiz_excuse(int, text, bigint, boolean);
drop function if exists public.cut_camm311_quiz_set_focus(int, text, int, int, int, text);
drop function if exists public.cut_camm311_quiz_event(uuid, uuid, text, int, int, text);
drop function if exists public.cut_camm311_quiz_focus_finish(uuid);
drop table if exists public.cut_camm311_quiz_events;
alter table public.cut_camm311_quiz drop constraint if exists cut_camm311_quiz_require_app_chk;
alter table public.cut_camm311_quiz drop column if exists focus_warn, drop column if exists focus_flag,
  drop column if exists focus_close, drop column if exists require_app;

revoke all on function public.cut_camm311_quiz_info(), public.cut_camm311_quiz_board(int, text, boolean) from public;
grant execute on function public.cut_camm311_quiz_info(), public.cut_camm311_quiz_board(int, text, boolean) to anon, authenticated;

select count(*) as focus_objects_left from pg_proc where proname in ('cut_camm311_quiz_event','cut_camm311_quiz_set_focus','cut_camm311_quiz_focus_finish','cut_camm311_quiz_excuse');

commit;
