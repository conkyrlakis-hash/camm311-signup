"""Browser check against a LOCAL MOCK of the RPCs (no network, no Supabase).
Run from the repo root:  python quiz/tests/ui_mock.py <shots_dir>
Needs: pip install playwright && playwright install chromium"""
import json, sys, threading, http.server, socketserver, functools, os
from playwright.sync_api import sync_playwright

SHOTS = sys.argv[1] if len(sys.argv) > 1 else 'shots'
os.makedirs(SHOTS, exist_ok=True)
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
H = functools.partial(Q, directory=ROOT)
srv = socketserver.TCPServer(('127.0.0.1', 0), H); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/quiz/'

QS = [
    {'idx': 0, 'n': 5, 'stem_en': 'DEMO 1: Which colour is the demo answer?', 'stem_gr': 'DEMO 1: Ποιο χρώμα είναι η απάντηση του demo;',
     'options': [{'en': 'Grey', 'gr': 'Γκρι'}, {'en': 'Blue', 'gr': 'Μπλε'}, {'en': 'Red', 'gr': 'Κόκκινο'}, {'en': 'Green', 'gr': 'Πράσινο'}], 'remaining_ms': 30000, 'done': False},
    {'idx': 1, 'n': 5, 'stem_en': 'DEMO 2: Pick the second option.', 'stem_gr': 'DEMO 2: Επιλέξτε τη δεύτερη επιλογή.',
     'options': [{'en': 'Third', 'gr': 'Τρίτη'}, {'en': 'First', 'gr': 'Πρώτη'}, {'en': 'Second', 'gr': 'Δεύτερη'}], 'remaining_ms': 30000, 'done': False},
]
state = {'i': 0, 'log': [], 'bodies': [], 'pending': False, 'approved': False, 'running': True, 'require': 'none', 'fl': 0}

def reply(route, obj, status=200):
    route.fulfill(status=status, content_type='application/json', body=json.dumps(obj),
                  headers={'access-control-allow-origin': '*'})

def handler(route, req):
    fn = req.url.split('/rpc/')[1]
    body = req.post_data_json or {}
    state['log'].append(fn); state['bodies'].append(body)
    if req.method == 'OPTIONS': return route.fulfill(status=204, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'})
    if fn == 'cut_camm311_quiz_info': return reply(route, {'quiz_id': 1, 'title': 'DEMO quiz', 'seconds': 30, 'n': 5, 'open': True, 'started': 7, 'running': state['running'], 'require_app': state['require']})
    if fn in ('cut_camm311_quiz_start', 'cut_camm311_quiz_register_start'):
        if body['p_room'] != 'K7M2QX': return reply(route, {'error': 'cannot_start'})
        return reply(route, {'attempt': 'a-1', 'token': 't-1', 'name': 'Anna Demo', 'section': 'CAMM 311.2 (EN)', 'n': 5, 'seconds': 30, 'pending': state['pending'], 'quiz': 1, 'running': state['running']})
    if fn == 'cut_camm311_quiz_next':
        if state['pending'] and not state['approved']: return reply(route, {'pending': True})
        if not state['running']: return reply(route, {'lobby': True})
        if state['i'] >= len(QS): return reply(route, {'done': True, 'n': 5})
        return reply(route, QS[state['i']])
    if fn == 'cut_camm311_quiz_submit': state['i'] += 1; return reply(route, {'ok': True})
    if fn == 'cut_camm311_quiz_leave':
        if not state.get('nolv'): state['i'] += 1
        return reply(route, {'ok': True, 'locked': True})
    if fn == 'cut_camm311_quiz_event':
        if body.get('p_kind') == 'focus_lost':
            state['i'] += 1; state['fl'] += 1
            return reply(route, {'ok': True, 'focus_lost': state['fl'], 'warn': 1, 'flag': 2, 'close': None, 'finished': False})
        return reply(route, {'ok': True, 'focus_lost': state['fl'], 'warn': 1, 'flag': 2, 'close': None, 'finished': False})
    if fn == 'cut_camm311_quiz_set_focus':
        if body.get('p_code') != 'LECT': return reply(route, {'error': 'forbidden'})
        return reply(route, {'ok': True, 'warn': body.get('p_warn'), 'flag': body.get('p_flag'), 'close': body.get('p_close'), 'require_app': body.get('p_require_app')})
    if fn == 'cut_camm311_quiz_board':
        if body.get('p_code') != 'LECT': return reply(route, {'error': 'forbidden'})
        scores = bool(body.get('p_scores'))
        def r(n, sec, ans, cor, left=0, dup=0, rp=False, fin=False, to=0, pend=False, fl=0, cl=None, pin=False, avg=None, ev=None):
            d = {'attempt': 'x' + n, 'name': n, 'section': sec, 'answered': ans, 'served': ans, 'n': 10, 'correct': cor, 'left': left,
                    'timeouts': to, 'dup': dup, 'reset_pending': rp, 'finished': fin, 'seen_s_ago': 2, 'pending': pend,
                    'focus_lost': fl, 'focus_secs': fl * 3.0, 'client': cl, 'pinned': pin, 'avg_s': avg, 'events': ev or []}
            if not scores: d.pop('correct')
            return d
        return reply(route, {'title': 'DEMO quiz - not an exam', 'n': 10, 'room_set': True, 'focus': {'warn': 1, 'flag': 2, 'close': None, 'require_app': 'none'}, 'scores_visible': scores, 'running': state['running'], 'run_at': '2026-11-27T10:00:00Z' if state['running'] else None, 'signed_up': 9,
            'missing': [{'name': 'Late Comer', 'section': 'CAMM 311.1 (GR)'}, {'name': 'Zoe Demo', 'section': 'CAMM 311.2 (EN)'}], 'alerts': {'room_guesses': 12, 'unknown_emails': 0, 'lecturer_code_fails': 0}, 'students': [
            r('Anna Demo', 'CAMM 311.2 (EN)', 4, 3, cl='web_android', avg=27.0), r('Elena Demo', 'CAMM 311.1 (GR)', 6, 4, left=2),
            r('Marios Demo', 'CAMM 311.1 (GR)', 10, 8, fin=True, cl='app_android', pin=True, avg=22.3), r('Nikos Demo', 'CAMM 311.2 (EN)', 3, 2, dup=1, fl=1, cl='web_ios', avg=41.2),
            r('Sofia Demo', 'CAMM 311.2 (EN)', 5, 3, rp=True), r('Petros Demo', 'CAMM 311.1 (GR)', 7, 5, to=1, fl=2, cl='web_android', avg=18.5, ev=[{'at': '2026-12-03T09:02:11Z', 'kind': 'app_start', 'idx': None, 'dur_ms': 0}, {'at': '2026-12-03T09:04:40Z', 'kind': 'blur', 'idx': 1, 'dur_ms': 900}, {'at': '2026-12-03T09:06:05Z', 'kind': 'focus_lost', 'idx': 2, 'dur_ms': 7400}, {'at': '2026-12-03T09:08:31Z', 'kind': 'focus_lost', 'idx': 4, 'dur_ms': 3100}]), r('Vera Demo', 'CAMM 311.2 (EN)', 0, 0, pend=True)]})
    if fn == 'cut_camm311_quiz_begin':
        if body.get('p_code') != 'LECT': return reply(route, {'error': 'forbidden'})
        state['running'] = True; return reply(route, {'ok': True, 'run_at': '2026-11-27T10:00:00Z'})
    if fn == 'cut_camm311_quiz_room_regen': return reply(route, {'room': 'K7M2QX'})
    if fn in ('cut_camm311_quiz_approve', 'cut_camm311_quiz_clear_blocks'): return reply(route, {'ok': True, 'approved': 1, 'cleared': 12})
    if fn == 'cut_camm311_quiz_reset_device': return reply(route, {'ok': True})
    return reply(route, None)

ok = True
def check(c, m):
    global ok
    print('PASS' if c else 'FAIL', m)
    ok = ok and c

def fill_id(pg, room):
    pg.fill('#first', 'Anna'); pg.fill('#surname', 'Demo'); pg.select_option('#section', 'CAMM 311.2 (EN)')
    pg.fill('#email', 'anna@test.example'); pg.fill('#room', room)

def rules_go(pg, shot=None):
    pg.wait_for_selector('ul.rules')
    if shot: pg.screenshot(path=shot)
    pg.click('button.btn.block')

HIDE = "Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'));"

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------- student at 360 ----------
    ctx = b.new_context(viewport={'width': 360, 'height': 740}, device_scale_factor=2, locale='en')
    ctx.route('**/rest/v1/rpc/**', handler)
    pg = ctx.new_page(); pg.goto(BASE + 'index.html'); pg.wait_for_selector('#email')
    check(pg.evaluate('document.documentElement.scrollWidth <= 360'), 'login: no horizontal scroll at 360')
    pg.screenshot(path=f'{SHOTS}/1_student_login_360_en.png')
    fill_id(pg, 'WRONG1'); pg.click('button[type=submit]')
    pg.wait_for_selector('.band.err')
    check('Cannot start' in pg.inner_text('.band.err'), 'wrong room code: generic message')
    pg.fill('#room', 'k7m2qx'); pg.click('button[type=submit]'); rules_go(pg, f'{SHOTS}/10_rules_360_en.png'); pg.wait_for_selector('.opt')
    check(pg.locator('.opt').count() == 4, 'question 1 shows 4 options')
    check(pg.is_visible('#wm') and 'Anna' in pg.evaluate("decodeURIComponent(document.getElementById('wm').style.backgroundImage)"), 'watermark carries the student name')
    check(pg.evaluate('document.documentElement.scrollWidth <= 360'), 'question: no horizontal scroll at 360')
    check('correct' not in json.dumps(QS).lower(), 'mock question payload has no answer field')
    pg.wait_for_timeout(1200)
    pg.screenshot(path=f'{SHOTS}/2_student_question_360_en.png')
    pg.locator('.opt').nth(1).click(); pg.wait_for_selector('#qstatus:has-text("saved")'); pg.wait_for_selector('.stem:has-text("DEMO 2")')
    check(state['log'].count('cut_camm311_quiz_submit') == 1 and state['bodies'][state['log'].index('cut_camm311_quiz_submit')]['p_pos'] == 1, 'tap sends position only')
    # blur only logs: no lock, no leave call
    pg.evaluate("window.dispatchEvent(new Event('blur'))"); pg.wait_for_timeout(300)
    check(pg.locator('.locked').count() == 0 and 'cut_camm311_quiz_leave' not in state['log'], 'blur does not lock and sends no leave')
    # leave on question 2
    pg.evaluate(HIDE); pg.wait_for_selector('.locked')
    check('cut_camm311_quiz_leave' in state['log'], 'leaving the app reports leave to the server')
    pg.screenshot(path=f'{SHOTS}/3_student_locked_360_gr.png') if False else None
    pg.click('.lang button[data-l=gr]'); pg.wait_for_selector('.locked h1:has-text("κλειδώθηκε")')
    pg.screenshot(path=f'{SHOTS}/3_student_locked_360_gr.png')
    pg.click('button.btn.block'); pg.wait_for_selector('h1:has-text("ολοκληρώθηκε")')
    check(True, 'finished screen in Greek')
    ctx.close()
    # ---------- calculator on maths questions ----------
    state.update(i=0, log=[], bodies=[])
    saved = list(QS)
    QS[:] = [
        {'idx': 0, 'n': 2, 'stem_en': 'A portion costs €3.00 and the food cost target is 30%. What is the menu price by the percentage method?',
         'stem_gr': 'Μια μερίδα κοστίζει €3.00 και ο στόχος κόστους είναι 30%. Ποια είναι η τιμή;',
         'options': [{'en': '€9.00', 'gr': '€9.00'}, {'en': '€10.00', 'gr': '€10.00'}], 'remaining_ms': 30000, 'done': False},
        {'idx': 1, 'n': 2, 'stem_en': 'DEMO: no maths here.', 'stem_gr': 'DEMO: χωρίς πράξεις.',
         'options': [{'en': 'Yes', 'gr': 'Ναι'}, {'en': 'No', 'gr': 'Όχι'}], 'remaining_ms': 30000, 'done': False},
    ]
    ctx = b.new_context(viewport={'width': 360, 'height': 640}, device_scale_factor=2, locale='en')
    ctx.route('**/rest/v1/rpc/**', handler)
    cp = ctx.new_page(); cp.goto(BASE + 'index.html'); cp.wait_for_selector('#email')
    fill_id(cp, 'K7M2QX'); cp.click('button[type=submit]'); rules_go(cp); cp.wait_for_selector('.calc-open')
    cp.screenshot(path=f'{SHOTS}/8_maths_question_360.png')
    def keys(s):
        for k in s: cp.click(f'.calc-key[data-k="{k}"]')
        return cp.inner_text('.calc-screen')
    url = cp.url
    cp.click('.calc-open'); cp.wait_for_selector('.calc')
    check(keys('3÷30%=') == '10', 'calc: 3 ÷ 30% = 10')
    check(keys('2+3×4=') == '14', 'calc: multiply before add')
    check(keys('C200+10%=') == '220', 'calc: 200 + 10% = 220')
    check(keys('C8000+22000−7000=') == '23000', 'calc: 8000 + 22000 - 7000 = 23000')
    check(keys('C5÷0=') == 'Error', 'calc: divide by zero shows Error')
    check(keys('C0.1+0.2=') == '0.3', 'calc: no float noise')
    check(cp.evaluate("document.querySelector('.calc-back').getBoundingClientRect().bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= 360"), 'calc: fits 360 x 640 with Back visible')
    cp.screenshot(path=f'{SHOTS}/9_calculator_360.png')
    cp.click('.calc-back'); cp.wait_for_function("!document.querySelector('.calc') && !(history.state && history.state.calc)")
    check(cp.locator('.opt').count() == 2 and cp.url == url, 'calc: Back returns to the same question')
    cp.click('.calc-open'); cp.wait_for_selector('.calc')
    check(cp.inner_text('.calc-screen') == '0.3', 'calc: keeps the number when reopened')
    cp.go_back(); cp.wait_for_function("!document.querySelector('.calc')")
    check(cp.locator('.opt').count() == 2 and cp.url == url and cp.locator('.locked').count() == 0, "calc: phone back button closes it and stays on the question")
    check('cut_camm311_quiz_leave' not in state['log'], 'calc: never reports leave')
    cp.click('.calc-open'); cp.wait_for_selector('.calc'); cp.evaluate(HIDE); cp.wait_for_selector('.locked')
    check(cp.locator('.calc').count() == 0 and 'cut_camm311_quiz_leave' in state['log'], 'calc: leaving the app still locks, calculator goes')
    cp.evaluate("Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true})")
    cp.click('.locked ~ p button, .page > p button'); cp.wait_for_selector('.stem:has-text("no maths")')
    check(cp.locator('.calc-open').count() == 0, 'calc: no button on a question without maths')
    # time runs out while the calculator is open
    state.update(i=0, log=[], bodies=[]); QS[0] = dict(QS[0], remaining_ms=2500)
    state['nolv'] = True; cp.reload(); cp.wait_for_timeout(800); state['nolv'] = False; cp.wait_for_selector('.calc-open'); cp.click(".calc-open"); cp.wait_for_selector(".calc")
    cp.wait_for_selector('.calc', state='detached', timeout=5000)
    check('Time is up' in cp.inner_text('#qstatus') and cp.locator('.calc-open').is_disabled(), 'calc: time up closes it')
    ctx.close()
    QS[:] = saved
    # ---------- lecturer board at 1280 ----------
    ctx = b.new_context(viewport={'width': 1280, 'height': 760}, locale='en')
    ctx.route('**/rest/v1/rpc/**', handler)
    pg = ctx.new_page(); pg.goto(BASE + 'board.html'); pg.fill('#lc', 'bad'); pg.click('button[type=submit]'); pg.wait_for_selector('.band.err')
    check(True, 'board: wrong lecturer code shows error')
    pg.fill('#lc', 'LECT'); pg.click('button[type=submit]'); pg.wait_for_selector('table.board')
    check(pg.locator('#roomcode').count() == 0 and 'K7M2QX' not in pg.inner_text('main'), 'board: room code is NOT on the main board')
    pg.click('#newroom'); pg.wait_for_function("localStorage.getItem('camm311_quiz_room')==='K7M2QX'")
    check(pg.locator('th:has-text("Correct")').count() == 0 and pg.locator('td.num').count() == 0, 'board: scores hidden by default')
    check(pg.locator('tr.red').count() == 2 and pg.locator('tr.amber').count() == 3, 'board: 2 red rows (left app, focus lost x2), 3 amber rows (duplicate + focus x1, reset waiting, pending)')
    check('Wrong room codes tried: 12' in pg.inner_text('#alerts') and pg.locator('#clearblocks').count() == 1, 'board: alert banner and clear blocks')
    check(pg.locator('#approveall').count() == 1, 'board: approve all button while someone is pending')
    pg.click('#approveall'); pg.wait_for_timeout(300)
    check('cut_camm311_quiz_approve' in state['log'], 'board: approve calls the server')
    pg.click('#clearblocks'); pg.wait_for_selector('.band.ok:has-text("12")')
    pg.click('#scoretoggle'); pg.wait_for_selector('th:has-text("Correct")')
    check(pg.locator('td.num').count() == 7, 'board: scores shown after the toggle')
    pg.click('#scoretoggle'); pg.wait_for_function("document.querySelectorAll('td.num').length===0")
    check(pg.evaluate('document.documentElement.scrollWidth <= 1280'), 'board: fits 1280')
    pg.screenshot(path=f'{SHOTS}/4_lecturer_board_1280.png')
    # ---------- projector: only code + count ----------
    pj = ctx.new_page(); pj.goto(BASE + 'projector.html')
    pj.evaluate("localStorage.setItem('camm311_quiz_room','K7M2QX')")
    pj.wait_for_function("document.getElementById('code').textContent==='K7M2QX'")
    txt = pj.inner_text('main')
    check('K7M2QX' in txt and pj.inner_text('#count') == '7', 'projector: room code and started count')
    check('Demo' not in txt and 'orrect' not in txt, 'projector: no names, no scores')
    pj.set_viewport_size({'width': 1280, 'height': 720})
    pj.screenshot(path=f'{SHOTS}/5_projector_1280.png')
    pg.screenshot(path=f'{SHOTS}/4_lecturer_board_1280.png') if False else None
    # ---------- student pending screen ----------
    ctx2 = b.new_context(viewport={'width': 360, 'height': 740}, locale='en')
    ctx2.route('**/rest/v1/rpc/**', handler)
    state['pending'] = True; state['approved'] = False; state['i'] = 0
    sp = ctx2.new_page(); sp.goto(BASE + 'index.html'); sp.wait_for_selector('#email')
    fill_id(sp, 'K7M2QX'); sp.click('button[type=submit]'); rules_go(sp)
    sp.wait_for_selector('h1:has-text("Waiting for the lecturer")')
    check(True, 'student: pending screen while not approved')
    state['approved'] = True
    sp.wait_for_selector('.opt', timeout=6000)
    check(True, 'student: question appears by itself after approval')
    # ---------- lobby: student waits, board roll-call and Start ----------
    state['pending'] = False; state['running'] = False; state['i'] = 0
    ctx3 = b.new_context(viewport={'width': 360, 'height': 740}, locale='en')
    ctx3.route('**/rest/v1/rpc/**', handler)
    lp = ctx3.new_page(); lp.goto(BASE + 'index.html'); lp.wait_for_selector('#email')
    fill_id(lp, 'K7M2QX'); lp.click('button[type=submit]'); rules_go(lp)
    lp.wait_for_selector('h1:has-text("You are signed in")')
    check('Anna Demo' in lp.inner_text('main') and lp.locator('.opt').count() == 0, 'student: lobby screen with the name, no question before Start')
    lp.screenshot(path=f'{SHOTS}/6_student_lobby_360.png')
    lp.reload(); lp.wait_for_selector('h1:has-text("You are signed in")')
    check(True, 'student: a reload during the lobby stays in the lobby (same session)')
    state['running'] = True
    lp.wait_for_selector('.opt', timeout=6000)
    check(True, 'student: the first question appears by itself once the lecturer starts')
    # a session left over from another quiz is thrown away: fresh sign-in
    lp.evaluate("localStorage.setItem('camm311_quiz_session', JSON.stringify({attempt:'old', token:'old', name:'Old', n:5, quiz:99}))")
    lp.reload(); lp.wait_for_selector('#email')
    check(True, 'student: a saved session from an earlier quiz is dropped, the login form is shown')
    lp.evaluate("localStorage.setItem('camm311_quiz_session', JSON.stringify({attempt:'old', token:'old', name:'Old', n:5}))")
    lp.reload(); lp.wait_for_selector('#email')
    check(True, 'student: a saved session with no quiz tag is dropped too')
    ctx3.close()
    state['running'] = False
    ctx4 = b.new_context(viewport={'width': 1280, 'height': 900}, locale='en')
    ctx4.route('**/rest/v1/rpc/**', handler)
    bp = ctx4.new_page(); bp.on('dialog', lambda d: d.accept()); bp.goto(BASE + 'board.html')
    bp.fill('#lc', 'LECT'); bp.click('button[type=submit]'); bp.wait_for_selector('#rollcount')
    check('Signed in: 7 of 9 signed up' in bp.inner_text('#rollcount'), 'board: roll-call counter signed in / signed up')
    check(bp.locator('#missing li').count() == 2 and 'Late Comer' in bp.inner_text('#missing'), 'board: list of students who have not signed in')
    check(bp.locator('#startquiz').count() == 1 and bp.locator('#runbanner').count() == 0, 'board: Start button in the lobby')
    bp.screenshot(path=f'{SHOTS}/7_lecturer_lobby_1280.png')
    bp.click('#startquiz'); bp.wait_for_selector('#runbanner')
    check('cut_camm311_quiz_begin' in state['log'] and bp.locator('#startquiz').count() == 0 and bp.locator('#missing').count() == 0, 'board: after Start the banner shows, button and missing list go')
    check(pj.locator('#qr').count() == 1 and pj.evaluate("document.getElementById('qr').naturalWidth > 100"), 'projector: QR image loads')
    pj.screenshot(path=f'{SHOTS}/5_projector_1280.png')
    # ---------- focus rule ----------
    NOFOCUS = "document.hasFocus = () => false;"
    FOCUS = "document.hasFocus = () => true;"
    def events(kind=None):
        return [b for f, b in zip(state['log'], state['bodies']) if f == 'cut_camm311_quiz_event' and (kind is None or b.get('p_kind') == kind)]
    state.update(i=0, log=[], bodies=[], pending=False, running=True, fl=0)
    ctxf = b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2, locale='en')
    ctxf.route('**/rest/v1/rpc/**', handler)
    fp = ctxf.new_page(); fp.goto(BASE + 'index.html'); fp.wait_for_selector('#email')
    fill_id(fp, 'K7M2QX'); fp.click('button[type=submit]')
    rules_go(fp, f'{SHOTS}/10_rules_390_en.png')
    fp.wait_for_selector('.opt')
    check(events('app_start') and events('app_start')[0].get('p_client') == 'web_other', 'focus: app_start carries the device tag web_other')
    # short blur: logged, no lock
    fp.evaluate(NOFOCUS); fp.dispatch_event('body', 'x') if False else None
    fp.evaluate("window.dispatchEvent(new Event('blur'))"); fp.wait_for_timeout(1100); fp.evaluate(FOCUS); fp.wait_for_timeout(900)
    check(fp.locator('.locked').count() == 0 and fp.locator('.opt').count() == 4, 'focus: a blur under 2 s does not lock')
    check(len(events('blur')) >= 1 and not events('focus_lost'), 'focus: short blur is sent as kind blur only')
    # long loss: locks, warning on return (amber)
    fp.evaluate(NOFOCUS); fp.evaluate("window.dispatchEvent(new Event('blur'))")
    fp.wait_for_selector('.locked', timeout=6000)
    check(len(events('focus_lost')) == 1 and events('focus_lost')[0]['p_idx'] == 0 and events('focus_lost')[0]['p_dur_ms'] >= 2000, 'focus: over 2 s locks and sends focus_lost with idx and duration')
    fp.evaluate(FOCUS); fp.wait_for_selector('.warnbox')
    fp.wait_for_timeout(600)
    check(len(events('focus_back')) == 1 and events('focus_back')[0]['p_idx'] == 0 and events('focus_back')[0]['p_dur_ms'] >= 2000, 'focus: on return the real time away is sent as focus_back for the same question')
    check(fp.locator('.warnbox.red').count() == 0 and 'Next time the lecturer is alerted' in fp.inner_text('.warnbox'), 'focus: first loss is the amber warning')
    check('question 2' in fp.inner_text('button.btn.block'), 'focus: button says Continue to question 2')
    check(fp.evaluate('document.documentElement.scrollWidth <= 390'), 'focus: warning fits 390')
    fp.screenshot(path=f'{SHOTS}/11_focus_warning_amber_390_en.png')
    fp.click('.lang button[data-l=gr]'); fp.wait_for_selector('.warnbox h1:has-text("Προειδοποίηση")')
    fp.screenshot(path=f'{SHOTS}/11_focus_warning_amber_390_gr.png')
    fp.click('.lang button[data-l=en]')
    fp.click('button.btn.block'); fp.wait_for_selector('.opt')
    check(fp.locator('.stem:has-text("DEMO 2")').count() == 1, 'focus: next question follows the warning, order unchanged')
    # second loss: red
    fp.evaluate(NOFOCUS); fp.evaluate("window.dispatchEvent(new Event('blur'))"); fp.wait_for_selector('.locked', timeout=6000)
    fp.evaluate(FOCUS); fp.wait_for_selector('.warnbox.red')
    check('lecturer can now see' in fp.inner_text('.warnbox'), 'focus: second loss is red and says the lecturer can see it')
    fp.screenshot(path=f'{SHOTS}/12_focus_warning_red_390_en.png')
    ctxf.close()
    # rules screen on a desktop width, Greek
    state.update(i=0, log=[], bodies=[], fl=0)
    ctxd = b.new_context(viewport={'width': 1280, 'height': 720}, locale='el')
    ctxd.route('**/rest/v1/rpc/**', handler)
    dp = ctxd.new_page(); dp.goto(BASE + 'index.html'); dp.wait_for_selector('#email')
    fill_id(dp, 'K7M2QX'); dp.click('button[type=submit]'); dp.wait_for_selector('ul.rules')
    check('Πριν ξεκινήσετε' in dp.inner_text('h1'), 'rules: Greek text')
    dp.screenshot(path=f'{SHOTS}/10_rules_1280_gr.png')
    ctxd.close()
    # require_app: Android web gets the install screen, the app does not
    state.update(i=0, log=[], bodies=[], fl=0, require='android')
    AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36'
    ctxa = b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2, locale='en', user_agent=AND)
    ctxa.route('**/rest/v1/rpc/**', handler)
    ap = ctxa.new_page(); ap.goto(BASE + 'index.html'); ap.wait_for_selector('#email')
    fill_id(ap, 'K7M2QX'); ap.click('button[type=submit]'); ap.wait_for_selector('h1:has-text("Install CAMM Quiz app")')
    check(ap.get_attribute('a.btn', 'href') == '/app/' and ap.locator('.opt').count() == 0, 'install: Android web is sent to /app/ and sees no question')
    ap.screenshot(path=f'{SHOTS}/13_install_390_en.png')
    ap.click('.lang button[data-l=gr]'); ap.wait_for_selector('h1:has-text("Εγκαταστήστε")')
    ap.screenshot(path=f'{SHOTS}/13_install_390_gr.png')
    ctxa.close()
    state.update(i=0, log=[], bodies=[], fl=0)
    ctxp = b.new_context(viewport={'width': 390, 'height': 780}, locale='en', user_agent=AND)
    ctxp.add_init_script("window.CAMM_APP={platform:'android',version:'1.0'};window.__posted=[];window.ReactNativeWebView={postMessage:function(m){window.__posted.push(m);}};")
    ctxp.route('**/rest/v1/rpc/**', handler)
    pp = ctxp.new_page(); pp.goto(BASE + 'index.html'); pp.wait_for_selector('#email')
    fill_id(pp, 'K7M2QX'); pp.click('button[type=submit]'); rules_go(pp); pp.wait_for_selector('.opt')
    check(events('app_start') and events('app_start')[0].get('p_client') == 'app_android', 'app: device tag app_android')
    check('start_pin' in ''.join(pp.evaluate('window.__posted')), 'app: start_pin posted when question 1 starts')
    pp.evaluate("window.dispatchEvent(new CustomEvent('camm-app',{detail:{kind:'pinned'}}))"); pp.wait_for_timeout(300)
    check(len(events('pinned')) == 1, 'app: pinned event is logged')
    pp.evaluate("window.dispatchEvent(new CustomEvent('camm-app',{detail:{kind:'unpinned',dur_ms:4000}}))"); pp.wait_for_selector('.warnbox')
    check(len(events('unpinned')) == 1 and len(events('focus_lost')) == 1, 'app: unpinned counts as a focus loss')
    pp.click('button.btn.block'); pp.wait_for_selector('.opt')
    pp.locator('.opt').nth(1).click(); pp.wait_for_selector('h1:has-text("Quiz finished")', timeout=6000)
    check('quiz_done' in ''.join(pp.evaluate('window.__posted')), 'app: quiz_done posted on the done screen')
    ctxp.close()
    state['require'] = 'none'
    # board: Device, Focus, Avg s, expandable events, settings box, CSV
    state.update(i=0, log=[], bodies=[], fl=0)
    for w, h, tag in ((1280, 900, '1280'), (390, 844, '390')):
        ctxb = b.new_context(viewport={'width': w, 'height': h}, locale='en', accept_downloads=True)
        ctxb.route('**/rest/v1/rpc/**', handler)
        fb = ctxb.new_page(); fb.on('dialog', lambda d: d.accept()); fb.goto(BASE + 'board.html')
        fb.fill('#lc', 'LECT'); fb.click('button[type=submit]'); fb.wait_for_selector('table.board')
        txt = fb.inner_text('table.board')
        check('Device' in txt and 'Focus' in txt and 'Avg s / answer' in txt, f'board {tag}: Device, Focus and Avg s columns')
        check('Android web' in txt and 'iPhone web' in txt and 'Android app' in txt, f'board {tag}: device labels')
        check('Focus lost x2' in txt and 'Focus lost x1' in txt and 'Pinned' in txt, f'board {tag}: focus tags and Pinned')
        check(fb.locator('.tag.r:has-text("Focus lost x2")').count() == 1 and fb.locator('.tag.a:has-text("Focus lost x1")').count() == 1, f'board {tag}: x2 red, x1 amber')
        if tag == '1280':
            fb.click('tr[data-att="xPetros Demo"]'); fb.wait_for_selector('table.evtab')
            ev = fb.inner_text('table.evtab')
            check('03/12/2026' in ev and 'Focus lost' in ev and ':' in ev, 'board: expanded events show DD/MM/YYYY HH:MM:SS')
            check(fb.locator('table.evtab tbody tr').count() == 4, 'board: all four events listed')
            fb.click('summary:has-text("Focus rule settings")'); fb.wait_for_selector('#fssave', state='visible')
            fb.fill('input[data-fs=flag]', '3'); fb.select_option('select[data-fs=req]', 'android'); fb.wait_for_timeout(3500)
            check(fb.input_value('input[data-fs=flag]') == '3', 'board: typing in the settings box survives the 3 s refresh')
            fb.click('#fssave'); fb.wait_for_function("document.body.innerText.includes('Settings saved')")
            sf = [bb for f, bb in zip(state['log'], state['bodies']) if f == 'cut_camm311_quiz_set_focus']
            check(sf and sf[-1]['p_flag'] == 3 and sf[-1]['p_require_app'] == 'android' and sf[-1]['p_close'] is None, 'board: settings are sent to set_focus')
            fb.click('#scoretoggle'); fb.wait_for_selector('th:has-text("Correct")')
            with fb.expect_download() as dl: fb.click('#csvbtn')
            csv = open(dl.value.path(), encoding='utf-8-sig').read()
            check(csv.splitlines()[0].endswith('Device,Focus lost,Avg seconds') and 'Android app' in csv and ',2,18.5' in csv, 'board: CSV has Device, Focus lost, Avg seconds')
        fb.screenshot(path=f'{SHOTS}/14_board_focus_{tag}.png', full_page=True)
        ctxb.close()
    b.close()
srv.shutdown()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
