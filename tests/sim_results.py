import sys, os, sqlite3, json, time, urllib.request, uuid
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok, BASE

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
ADMIN, HELPER = 302, 301
PLAYERS = list(range(711, 721))
results = []

def step(name, cond):
    print(f"{'PASS' if cond else 'FAIL'} - {name}")
    results.append((name, cond))

def db():
    c = sqlite3.connect(_db); c.row_factory = sqlite3.Row; return c

def hygiene():
    c = db()
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(301,301001,'Helper301','helper',1000,1,0,0)")
    c.execute("UPDATE users SET role='helper' WHERE telegram_id=301")
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(302,301002,'Admin302','admin',1000,1,0,0)")
    c.execute("UPDATE users SET role='admin' WHERE telegram_id=302")
    for uid in PLAYERS:
        c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(?,?,?,'player',1500,5,0,0)", (uid, 100000 + uid, "Res%d" % uid))
        c.execute("UPDATE users SET role='player' WHERE telegram_id=?", (uid,))
    c.execute("DELETE FROM queue_cooldowns WHERE user_id IN (%s)" % ",".join(str(p) for p in PLAYERS))
    for r in c.execute("SELECT id,team1_ids,team2_ids FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall():
        ids = json.loads(r["team1_ids"] or "[]") + json.loads(r["team2_ids"] or "[]")
        if any(p in ids for p in PLAYERS):
            c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_hygiene' WHERE id=?", (r["id"],))
    c.commit(); c.close()

def cleanup(mid):
    c = db()
    if mid:
        c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_cleanup' WHERE id=?", (mid,))
    c.commit(); c.close()

def upload_shot(user):
    path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "assets", "maps", "mirage.jpg")
    data = open(path, "rb").read()
    boundary = "----sim" + uuid.uuid4().hex
    body = b""
    body += ("--" + boundary + "\r\n").encode()
    body += b'Content-Disposition: form-data; name="file"; filename="shot.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'
    body += data + ("\r\n--" + boundary + "--\r\n").encode()
    req = urllib.request.Request(BASE + "/api/upload", data=body, method="POST")
    req.add_header("Content-Type", "multipart/form-data; boundary=" + boundary)
    req.add_header("X-Test-User", str(user))
    with urllib.request.urlopen(req, timeout=10) as resp:
        return resp.status, json.loads(resp.read().decode())

def main():
    hygiene()
    mid = None
    s, b = call("POST", "/api/admin/match/start", {"mode": "Обычная"}, user=ADMIN)
    mid = (b.get("match") or {}).get("id")
    step("admin starts match (host=admin)", ok(s, b))
    for p in PLAYERS:
        call("POST", "/api/match/join", {"mode": "Обычная"}, user=p)
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    m = b.get("match") or {}
    step("10 players found", m.get("status") == "found")
    for p in PLAYERS:
        call("POST", "/api/match/confirm", {"match_id": mid}, user=p)
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    m = b.get("match") or {}
    vmt = m.get("vote_map_team") or 1
    map_team = m.get("team1") if vmt == 1 else m.get("team2")
    side_team = m.get("team2") if vmt == 1 else m.get("team1")
    for p in map_team:
        call("POST", "/api/match/vote_map", {"match_id": mid, "map": "Mirage"}, user=p)
    for p in side_team:
        call("POST", "/api/match/vote_side", {"match_id": mid, "side": "КТ"}, user=p)
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    step("host stage reached", (b.get("match") or {}).get("status") == "host")
    s, b = call("POST", "/api/match/submit_code", {"match_id": mid, "code": "RES-CODE"}, user=ADMIN)
    step("host submits code", ok(s, b))
    s, b = call("POST", "/api/match/start", {"match_id": mid}, user=ADMIN)
    step("start blocked by 2min lock -> 409 start_locked", s == 409 and b.get("error") == "start_locked")
    c = db(); c.execute("UPDATE matches SET code_at=? WHERE id=?", (int(time.time()) - 121, mid)); c.commit(); c.close()
    s, b = call("POST", "/api/match/start", {"match_id": mid}, user=ADMIN)
    step("host starts after lock", ok(s, b))
    # --- итоги: файл прикреплён нельзя до открытия (8 минут) ---
    s, b = call("POST", "/api/match/results", {"match_id": mid, "result": "win", "kills": 12, "deaths": 7, "screenshot": "/uploads/x.jpg"}, user=PLAYERS[0])
    step("results before open -> 409", s == 409)
    c = db(); c.execute("UPDATE matches SET results_open_at=? WHERE id=?", (int(time.time()) - 1, mid)); c.commit(); c.close()
    s, b = call("POST", "/api/match/results", {"match_id": mid, "result": "win", "screenshot": "/uploads/x.jpg"}, user=PLAYERS[0])
    step("no K/D -> 400 invalid_kd", s == 400 and b.get("error") == "invalid_kd")
    s, b = call("POST", "/api/match/results", {"match_id": mid, "result": "win", "kills": 12, "deaths": 7}, user=PLAYERS[0])
    step("no screenshot -> 400 screenshot_required", s == 400 and b.get("error") == "screenshot_required")
    s, b = upload_shot(PLAYERS[0])
    shot_url = b.get("url") if ok(s, b) else None
    step("screenshot file uploaded", bool(shot_url and shot_url.startswith("/uploads/")))
    s, b = call("POST", "/api/match/results", {"match_id": mid, "result": "win", "kills": 12, "deaths": 7, "screenshot": shot_url}, user=PLAYERS[0])
    step("results with K/D + screenshot ok", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    m = b.get("match") or {}
    step("my_submitted + count 1/10", m.get("my_submitted") is True and m.get("submitted_count") == 1)
    s, b = call("POST", "/api/match/results", {"match_id": mid, "result": "win", "kills": 13, "deaths": 7, "screenshot": shot_url}, user=PLAYERS[0])
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    step("resubmit idempotent (count still 1)", (b.get("match") or {}).get("submitted_count") == 1)
    # --- дедлайн: сдал только 1 → бот передаёт хелперам ---
    c = db(); c.execute("UPDATE matches SET results_open_at=? WHERE id=?", (int(time.time()) - 121, mid)); c.commit(); c.close()
    st = None
    for _ in range(20):
        s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
        st = (b.get("match") or {}).get("status")
        if st == "helper":
            break
        time.sleep(1)
    step("deadline transfers to helpers (status helper)", st == "helper")
    s, b = call("POST", f"/api/match/{mid}/helper/take", {}, user=HELPER)
    step("helper takes match", ok(s, b))
    my_team = 1 if PLAYERS[0] in (m.get("team1") or []) else 2
    s, b = call("POST", f"/api/match/{mid}/helper", {"winner_team": my_team}, user=HELPER)
    step("helper verdict", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    m = b.get("match") or {}
    step("finished + elo delta present", m.get("status") == "finished" and (m.get("my_elo_delta") or 0) != 0)
    # --- отмена завершённого матча хелпером: откат ELO к нулю ---
    s, b = call("POST", f"/api/match/{mid}/cancel", {"reason": "sim: неверный вердикт"}, user=HELPER)
    step("helper cancels finished match", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    m = b.get("match") or {}
    step("cancelled + elo rolled back to 0", m.get("status") == "cancelled" and (m.get("my_elo_delta") or 0) == 0)
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup(mid)
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
