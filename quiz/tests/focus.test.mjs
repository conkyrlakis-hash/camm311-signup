// PGlite tests for quiz/sql/2026-12-03_camm311_quiz_focus.sql (runs the SQL in an in-memory Postgres, no Supabase involved).
// Run: npm i @electric-sql/pglite && node quiz/tests/focus.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const rd = (f) => fs.readFileSync(path.join(dir, '../sql/' + f), 'utf8');
const BASE = rd('2026-11-19_camm311_quiz.sql'), FOCUS = rd('2026-12-03_camm311_quiz_focus.sql'), FRB = rd('2026-12-03_camm311_quiz_focus_rollback.sql');

const db = new PGlite({ extensions: { pgcrypto } });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
const q = async (sql, params) => (await db.query(sql, params)).rows;
const j = async (sql, params) => (await q(sql, params))[0].r;
const su = async (sql, params) => { await db.exec('reset role'); const r = await q(sql, params); await db.exec('set role anon'); return r; };
const sux = async (sql) => { await db.exec('reset role'); await db.exec(sql); await db.exec('set role anon'); };
const throws = async (sql, params) => { try { await q(sql, params); return false; } catch (e) { return true; } };

await db.exec(`create role anon nologin; create role authenticated nologin; create schema extensions;
  create extension pgcrypto with schema extensions;
  create table public.cut_camm311_signups (id uuid primary key default gen_random_uuid(), first_name text, surname text, email text, section text);
  insert into public.cut_camm311_signups(first_name,surname,email,section) values
   ('Anna','Demo','anna@test.example','CAMM 311.2 (EN)'),('Nikos','Demo','nikos@test.example','CAMM 311.1 (GR)'),
   ('Vera','Demo','vera@test.example','CAMM 311.2 (EN)');
  grant usage on schema public, extensions to anon;`);
await db.exec(BASE);
const LECT = 'lecturer-secret-9';
await db.exec(`update cut_camm311_quiz set active=true, opens_at=now()-interval '1 hour', closes_at=now()+interval '1 hour', approve_devices=false, run_at=now()-interval '1 hour'`);
await q(`select public.cut_camm311_quiz_admin_set_lecturer(1,$1)`, [LECT]);

// students first, BEFORE the focus SQL: scores must not change when it is applied
await db.exec('set role anon');
const ROOM = (await j(`select public.cut_camm311_quiz_room_regen(1,$1) r`, [LECT])).room;
const start = (em) => j(`select public.cut_camm311_quiz_start($1,1,$2) r`, [em, ROOM]);
const anna = await start('anna@test.example'), nik = await start('nikos@test.example'), vera = await start('vera@test.example');
const nx = (s) => j(`select public.cut_camm311_quiz_next($1,$2) r`, [s.attempt, s.token]);
const sub = (s, idx, pos) => j(`select public.cut_camm311_quiz_submit($1,$2,$3,$4) r`, [s.attempt, s.token, idx, pos]);
const a0 = await nx(anna); await sub(anna, a0.idx, 0);
const before = await q(`select public.cut_camm311_quiz_board(1,$1,true) r`, [LECT]);
const sc = (b) => JSON.stringify(b[0].r.students.map((s) => [s.name, s.answered, s.correct, s.left, s.timeouts]));
const scoresBefore = sc(before);

// ---- guard: refuses without the 02/12 file
await db.exec('reset role');
ok(await db.exec(FOCUS).then(() => false, (e) => /2026-12-02_camm311_quiz_register/.test(e.message)), 'guard: refused without the 02/12 file');
await db.exec('rollback');
await db.exec(rd('2026-12-02_camm311_quiz_register.sql'));

// ---- apply the focus SQL (twice: idempotent), as the owner would
await db.exec('reset role');
await db.exec(FOCUS); ok(true, 'focus SQL loads (one transaction)');
const ver = await db.exec(FOCUS); ok(true, 'focus SQL applied twice: idempotent');
const last = ver[ver.length - 1].rows.at(-1);
ok(last.n === 99 && last.result === 'ALL YES', 'VERIFY ends with 99 ALL YES');
await db.exec('set role anon');
ok(sc(await q(`select public.cut_camm311_quiz_board(1,$1,true) r`, [LECT])) === scoresBefore, 'existing scores, answered, left, timeouts unchanged after applying');
const cols = (await su(`select focus_warn, focus_flag, focus_close, require_app from cut_camm311_quiz`))[0];
ok(cols.focus_warn === 1 && cols.focus_flag === 2 && cols.focus_close === null && cols.require_app === 'none', 'defaults: warn 1, flag 2, close OFF, require_app none');
ok((await j(`select public.cut_camm311_quiz_info() r`)).require_app === 'none', 'info carries require_app');

// ---- RLS and grants
ok(await throws(`select * from public.cut_camm311_quiz_events`), 'anon cannot read events');
ok(await throws(`insert into public.cut_camm311_quiz_events(attempt_id, kind) values (gen_random_uuid(), 'blur')`), 'anon cannot write events directly');
ok(await throws(`select public.cut_camm311_quiz_focus_finish('${anna.attempt}')`), 'focus_finish helper not callable by anon');
ok(await throws(`select * from public.cut_camm311_quiz_events_id_seq`), 'anon cannot read the events sequence');

// ---- event RPC
const ev = (s, kind, idx = null, dur = null, client = null) => j(`select public.cut_camm311_quiz_event($1,$2,$3,$4,$5,$6) r`, [s.attempt, s.token, kind, idx, dur, client]);
ok(await throws(`select public.cut_camm311_quiz_event($1,gen_random_uuid(),'blur')`, [anna.attempt]), 'wrong token: bad_session');
ok((await ev(anna, 'sneeze')).error === 'bad_kind', 'unknown kind refused');
const r0 = await ev(anna, 'app_start', null, null, 'web_android');
ok(r0.ok === true && r0.focus_lost === 0 && r0.warn === 1 && r0.flag === 2 && r0.close === null, 'app_start recorded, returns count 0 and thresholds');
const rb = await ev(anna, 'blur', 1, 800, 'web_android');
ok(rb.focus_lost === 0, 'a short blur is logged but does not count as a focus loss');
const a1 = await nx(anna);   // question idx 1 open
const ans1 = (await su(`select state from cut_camm311_quiz_answers where attempt_id=$1 and idx=$2`, [anna.attempt, a1.idx]))[0];
ok(ans1.state === 'open', 'question is open before the loss');
const r1 = await ev(anna, 'focus_lost', a1.idx, 5200, 'web_android');
ok(r1.focus_lost === 1 && r1.finished === false, 'focus_lost counts 1');
ok((await su(`select state from cut_camm311_quiz_answers where attempt_id=$1 and idx=$2`, [anna.attempt, a1.idx]))[0].state === 'left', 'focus_lost locks the open question (state left, counts wrong)');
ok((await sub(anna, a1.idx, 0)).reason === 'left', 'the locked question cannot be answered afterwards');
const r2 = await ev(anna, 'focus_lost', null, 3000, 'web_android');
ok(r2.focus_lost === 2 && r2.finished === false, 'second loss: count 2, quiz not closed (close is OFF by default)');
const r3 = await ev(anna, 'focus_lost', null, 1000, 'web_android');
ok(r3.focus_lost === 3 && r3.finished === false && (await su(`select count(*) c from cut_camm311_quiz_answers where attempt_id=$1`, [anna.attempt]))[0].c < 6, 'third loss with close OFF: attempt keeps running');
ok((await ev(anna, 'resize', 2, 0, 'web_android')).focus_lost === 3 && (await ev(anna, 'hidden', 2, 0)).focus_lost === 3 && (await ev(anna, 'pinned', null, 0, 'app_android')).ok, 'resize, hidden, pinned are logged, not counted');

// ---- cap of 300 events per attempt
await sux(`insert into cut_camm311_quiz_events(attempt_id, kind) select '${vera.attempt}', 'blur' from generate_series(1, 299)`);
await ev(vera, 'blur'); await ev(vera, 'blur'); await ev(vera, 'blur');
ok(Number((await su(`select count(*) c from cut_camm311_quiz_events where attempt_id=$1`, [vera.attempt]))[0].c) === 300, 'events are capped at 300 per attempt');

// ---- a focus loss is still recorded past 300 events, but a hard cap of 1000 stops a flood
await ev(vera, 'focus_lost', null, 3000, 'web_android');
ok(Number((await su(`select count(*) c from cut_camm311_quiz_events where attempt_id=$1`, [vera.attempt]))[0].c) === 301, 'a focus loss is still recorded past the 300 cap');
await sux(`insert into cut_camm311_quiz_events(attempt_id, kind) select '${vera.attempt}', 'blur' from generate_series(1, 698)`);
await ev(vera, 'focus_lost', null, 3000, 'web_android'); await ev(vera, 'focus_lost', null, 3000, 'web_android');
ok(Number((await su(`select count(*) c from cut_camm311_quiz_events where attempt_id=$1`, [vera.attempt]))[0].c) === 1000, 'hard cap: events never pass 1000 per attempt');
await sux(`delete from cut_camm311_quiz_events where attempt_id='${vera.attempt}'; insert into cut_camm311_quiz_events(attempt_id, kind) select '${vera.attempt}', 'blur' from generate_series(1, 300)`);  // back to the state the later tests expect

// ---- board
const bd = await j(`select public.cut_camm311_quiz_board(1,$1,true) r`, [LECT]);
const sa = bd.students.find((s) => s.name === 'Anna Demo'), sn = bd.students.find((s) => s.name === 'Nikos Demo');
ok(sa.focus_lost === 3 && Math.abs(sa.focus_secs - 9.2) < 0.01 && sa.client === 'web_android', 'board: focus_lost 3, focus_secs 9.2, client web_android');
ok(Array.isArray(sa.events) && sa.events.length >= 6 && sa.events[0].at && sa.events.some((e) => e.kind === 'focus_lost' && e.dur_ms === 5200 && e.idx === a1.idx), 'board: events list has time, kind, idx, dur_ms');
ok(sa.pinned === true && sn.focus_lost === 0 && Array.isArray(sn.events) && sn.events.length === 0 && sn.client === undefined, 'board: pinned flag; a quiet student shows 0, no events, no client');
ok(typeof sa.avg_s === 'number' && sa.avg_s >= 0 && sn.avg_s === undefined, 'board: avg answer seconds (only for students who answered)');
ok(bd.focus.warn === 1 && bd.focus.flag === 2 && bd.focus.close === null && bd.focus.require_app === 'none', 'board carries the four settings (close null = off)');
const bad = await j(`select public.cut_camm311_quiz_board(1,'bad') r`);
ok(bad.error === 'forbidden', 'board with a wrong code still forbidden');

// ---- settings RPC
const sf = (...a) => j(`select public.cut_camm311_quiz_set_focus(1,$1,$2,$3,$4,$5) r`, [LECT, ...a]);
ok((await j(`select public.cut_camm311_quiz_set_focus(1,'bad',1,2,null,'none') r`)).error === 'forbidden', 'set_focus with a wrong code: forbidden');
ok((await sf(0, 2, null, 'none')).error === 'bad_value' && (await sf(1, 2, 99, 'none')).error === 'bad_value' && (await sf(1, 2, null, 'ios')).error === 'bad_value', 'set_focus refuses out-of-range values');
ok((await sf(2, 3, 3, 'android')).ok === true, 'set_focus: warn 2, flag 3, close 3, require_app android');
ok((await j(`select public.cut_camm311_quiz_info() r`)).require_app === 'android', 'info now says require_app android');

// ---- 3rd-loss close ON: remaining questions become wrong, attempt finishes
await ev(nik, 'focus_lost', null, 2500, 'web_ios');
await ev(nik, 'focus_lost', null, 2500, 'web_ios');
const fin = await ev(nik, 'focus_lost', null, 2500, 'web_ios');
ok(fin.finished === true && fin.close === 3, 'close ON: the 3rd loss finishes the attempt');
const rows = await su(`select state, count(*) c from cut_camm311_quiz_answers where attempt_id=$1 group by state`, [nik.attempt]);
const total = (await su(`select array_length(q_order,1) n from cut_camm311_quiz_attempts where id=$1`, [nik.attempt]))[0].n;
ok(rows.reduce((t, r) => t + Number(r.c), 0) === total && !rows.some((r) => r.state === 'open'), 'every question now has a closed answer row (none open)');
ok((await su(`select count(*) c from cut_camm311_quiz_answers where attempt_id=$1 and opt_order='{}' and state='timeout'`, [nik.attempt]))[0].c > 0, "unserved questions were closed as 'timeout' with opt_order '{}' (sweep pattern)");
ok((await nx(nik)).done === true, 'next() now answers done for that student');
const bd2 = await j(`select public.cut_camm311_quiz_board(1,$1,true) r`, [LECT]);
ok(bd2.students.find((s) => s.name === 'Nikos Demo').finished === true && bd2.students.find((s) => s.name === 'Nikos Demo').correct === 0, 'board: finished, 0 correct');

// ---- lecturer undo: excuse a focus_lost (rotation, keyboard, notification)
const evs = sa.events.filter((e) => e.kind === 'focus_lost');
ok(evs.length === 3 && evs.every((e) => e.id != null && e.excused === false), 'board: focus_lost events carry id and excused=false');
const ex = (code, id, credit) => j(`select public.cut_camm311_quiz_excuse(1,$1,$2,$3) r`, [code, id, credit]);
ok((await ex('bad', evs[0].id, false)).error === 'forbidden', 'excuse with a wrong code: forbidden');
ok((await ex(LECT, 999999, false)).error === 'no_event', 'excuse of an unknown event: no_event');
const blurEv = sa.events.find((e) => e.kind === 'blur');
ok((await ex(LECT, blurEv.id, false)).error === 'no_event', 'only focus_lost events can be excused');
const sc0 = (await j(`select public.cut_camm311_quiz_board(1,$1,true) r`, [LECT])).students.find((s) => s.name === 'Anna Demo');
ok((await ex(LECT, evs[0].id, false)).ok === true, 'excuse without credit works');
const sa2 = (await j(`select public.cut_camm311_quiz_board(1,$1,true) r`, [LECT])).students.find((s) => s.name === 'Anna Demo');
ok(sa2.focus_lost === 2 && Math.abs(sa2.focus_secs - (9.2 - 5.2)) < 0.01, 'excused event no longer counts (count 2, seconds 4.0)');
ok(sa2.events.find((e) => e.id === evs[0].id).excused === true && sa2.events.length === sa.events.length, 'excused event stays in the log, marked excused');
ok(sa2.correct === sc0.correct && sa2.left === sc0.left, 'excuse without credit leaves the score and the left count alone');
ok((await ex(LECT, evs[1].id, true)).ok === true, 'excuse with credit on an event without a question: ok, nothing to credit');
const ex3 = await ex(LECT, evs[0].id, true);
ok(ex3.ok === true, 'excusing again is harmless');
const lockedQ = evs[0].idx;
ok(lockedQ === a1.idx, 'the first lost event pointed at the locked question');
ok(ex3.credited === true && (await su(`select is_correct from cut_camm311_quiz_answers where attempt_id=$1 and idx=$2`, [anna.attempt, lockedQ]))[0].is_correct === true, 'excuse + credit marks the locked question correct');
const r4 = await ev(anna, 'focus_lost', null, 2500, 'web_android');
ok(r4.focus_lost === 2, 'a new loss counts from the excused total (4 raw, 2 excused, so 2)');
ok(await throws(`select * from public.cut_camm311_quiz_events`), 'anon still cannot read events after excuse');

// ---- events only while the quiz runs for an approved device; focus_lost ignores the 300 cap
const why = async () => (await ev(vera, 'blur', null, 200, 'web_ios')).reason;
await sux(`update cut_camm311_quiz set run_at=null`); ok(await why() === 'lobby', 'event refused in the lobby');
await sux(`update cut_camm311_quiz set run_at=now()-interval '1 hour', active=false`); ok(await why() === 'closed', 'event refused when the quiz is off');
await sux(`update cut_camm311_quiz set active=true; update cut_camm311_quiz_attempts set approved=false where id='${vera.attempt}'`); ok(await why() === 'pending', 'event refused for an unapproved device');
await sux(`update cut_camm311_quiz_attempts set approved=true where id='${vera.attempt}';
  insert into cut_camm311_quiz_events(attempt_id, kind) select '${vera.attempt}', 'blur' from generate_series(1,300)`);
const cnt = async (k) => Number((await su(`select count(*) c from cut_camm311_quiz_events where attempt_id=$1 and kind=$2`, [vera.attempt, k]))[0].c);
const [b0, f0] = [await cnt('blur'), await cnt('focus_lost')];
await ev(vera, 'blur', null, 200, 'web_ios'); await ev(vera, 'focus_lost', null, 2500, 'web_ios');
ok(await cnt('blur') === b0 && await cnt('focus_lost') === f0 + 1, 'past 300: blur dropped, focus_lost recorded');

// ---- audit fixes 19/12: focus_back duration, finished attempts, forged question number
{
  const v1 = await nx(vera);
  const lostBefore = await cnt('focus_lost');
  const l1 = await ev(vera, 'focus_lost', v1.idx, 2100, 'web_ios');
  ok(l1.ok === true && await cnt('focus_lost') === lostBefore + 1, 'focus_lost on an open question is recorded');
  const row1 = (await su(`select id, idx, dur_ms from cut_camm311_quiz_events where attempt_id=$1 and kind='focus_lost' order by id desc limit 1`, [vera.attempt]))[0];
  ok(row1.idx === v1.idx && row1.dur_ms === 2100, 'the lost event carries the locked question number and the 2 s duration');
  const fb = await ev(vera, 'focus_back', v1.idx, 9400, 'web_ios');
  ok(fb.ok === true && await cnt('focus_lost') === lostBefore + 1, 'focus_back is accepted and adds no new loss');
  ok((await su(`select count(*) c from cut_camm311_quiz_events where attempt_id=$1 and kind='focus_back'`, [vera.attempt]))[0].c == 0, 'focus_back is not stored as an event of its own');
  ok((await su(`select dur_ms from cut_camm311_quiz_events where id=$1`, [row1.id]))[0].dur_ms === 9400, 'focus_back raised the stored away time to the real 9.4 s');
  await ev(vera, 'focus_back', v1.idx, 100, 'web_ios');
  ok((await su(`select dur_ms from cut_camm311_quiz_events where id=$1`, [row1.id]))[0].dur_ms === 9400, 'a later, smaller focus_back never lowers the time');
  await ev(vera, 'focus_back', v1.idx, 99999999, 'web_ios');
  ok((await su(`select dur_ms from cut_camm311_quiz_events where id=$1`, [row1.id]))[0].dur_ms === 3600000, 'focus_back time is capped at one hour');

  // a forged question number: stored without it, so an excuse + credit cannot touch another question
  const v2 = await nx(vera);
  const forged = v2.idx === 7 ? 6 : 7;
  const okBefore = (await su(`select count(*) c from cut_camm311_quiz_answers where attempt_id=$1 and is_correct`, [vera.attempt]))[0].c;
  await ev(vera, 'focus_lost', forged, 2300, 'web_ios');
  const row2 = (await su(`select id, idx from cut_camm311_quiz_events where attempt_id=$1 and kind='focus_lost' order by id desc limit 1`, [vera.attempt]))[0];
  ok(row2.idx === null, 'a focus_lost naming a question that is not open is stored without a question number');
  const exc = await j(`select public.cut_camm311_quiz_excuse(1,$1,$2,true) r`, [LECT, row2.id]);
  ok(exc.ok === true && exc.credited !== true, 'excuse + credit on that event credits nothing');
  ok((await su(`select count(*) c from cut_camm311_quiz_answers where attempt_id=$1 and is_correct`, [vera.attempt]))[0].c === okBefore, 'no answer changed to correct');
}
ok((await ev(nik, 'blur', null, 100, 'web_ios')).reason === 'finished', 'events for a finished attempt are refused (reason finished)');
ok((await ev(nik, 'focus_lost', null, 2500, 'web_ios')).reason === 'finished', 'a finished attempt cannot collect more losses');
ok(ver.at(-1).rows.some((r) => r.n === 8 && r.result === 'YES'), 'VERIFY has row 8 (event function fingerprint)');

// ---- rollback: refused while events exist, restores old board/info
await db.exec('reset role');
ok(await throws(FRB), 'rollback refused while focus events exist');
ok((await q(`select to_regclass('public.cut_camm311_quiz_events') t`))[0].t !== null, 'refused rollback dropped nothing');
await db.exec(`set camm311.force_rollback = 'YES_DELETE_FOCUS_LOG'`);
await db.exec(FRB);
await db.exec(`reset camm311.force_rollback`);
ok((await q(`select to_regclass('public.cut_camm311_quiz_events') t`))[0].t === null, 'rollback with the flag drops the events table');
ok((await q(`select count(*) c from information_schema.columns where table_name='cut_camm311_quiz' and column_name in ('focus_warn','focus_flag','focus_close','require_app')`))[0].c == 0, 'rollback drops the four columns');
await db.exec('set role anon');
const old = await j(`select public.cut_camm311_quiz_board(1,$1,true) r`, [LECT]);
ok(old.students.length === 3 && old.students[0].focus_lost === undefined && sc([{ r: old }]) !== '', 'old board works again, without focus fields');
ok((await j(`select public.cut_camm311_quiz_info() r`)).require_app === undefined, 'old info works again');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
