-- CAMM 311 quiz 02/12/2026: students register at the quiz login (name, surname, class, email).
-- Adds ONE new function. The old 3-argument start is left as it is. Nothing is deleted or changed in existing rows.
-- Known email: uses the existing sign-up row (name kept). Unknown email: a new sign-up row is created, then the normal start runs.
-- Protection stays the same: the room code on the projector is checked FIRST, and the lecturer approves each phone.

create or replace function public.cut_camm311_quiz_register_start(
  p_email text, p_quiz int, p_room text, p_first text, p_surname text, p_section text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare qz public.cut_camm311_quiz;
        em text := lower(trim(coalesce(p_email, '')));
        fn text := btrim(coalesce(p_first, '')); sn text := btrim(coalesce(p_surname, ''));
begin
  select * into qz from public.cut_camm311_quiz
   where id = p_quiz and active and room_hash is not null
     and now() >= coalesce(opens_at, 'infinity') and now() <= coalesce(closes_at, '-infinity');
  if not found then return jsonb_build_object('error', 'cannot_start'); end if;

  -- wrong room code: no sign-up row is ever written; the old start counts the fail and answers cannot_start
  if crypt(upper(trim(coalesce(p_room, ''))), qz.room_hash) <> qz.room_hash then
    return public.cut_camm311_quiz_start(p_email, p_quiz, p_room);
  end if;

  if not exists (select 1 from public.cut_camm311_signups where lower(email) = em) then
    if char_length(fn) not between 1 and 80 or char_length(sn) not between 1 and 80
       or coalesce(p_section, '') not in ('CAMM 311.1 (GR)', 'CAMM 311.2 (EN)')
       or char_length(em) > 200 or em !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      return jsonb_build_object('error', 'bad_details');
    end if;
    insert into public.cut_camm311_signups(first_name, surname, email, section, consent)
      values (fn, sn, em, p_section, true);
  end if;

  return public.cut_camm311_quiz_start(em, p_quiz, p_room);
end $$;

revoke all on function public.cut_camm311_quiz_register_start(text, int, text, text, text, text) from public;
grant execute on function public.cut_camm311_quiz_register_start(text, int, text, text, text, text) to anon, authenticated;
