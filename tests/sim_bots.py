import sys, os, sqlite3, json, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
ADMIN, PLAYER = 302, 401
BOT_IDS = list(range(900001, 900011))
try:
    c = sqlite3.connect(_db)
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(302,301002,'Admin302','admin',1000,1,0,0)")
    c.execute("UPDATE users SET role='admin' WHERE telegram_id=302")
    # боты как в эндпоинте (ники/эло совпадают), чтобы снимок рейтинга был чистым
    for i, bid in enumerate(BOT_IDS):
        c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(?,?,?,'player',?, ?,0,0)",
                  (bid, 910000 + i, "Bot%d" % i, 1200 + i * 37, 3 + (i % 5)))
        c.execute("UPDATE users SET is_bot=1, role='player', elo=? WHERE telegram_id=?", (1200 + i * 37, bid))
    # быстрые боты для теста + гигиена левых активных матчей ботов/админа
    for k, v in (("bot_delay_min", "0"), ("bot_delay_max", "0"), ("bot_results_delay", "1")):
        c.execute("INSERT INTO config(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, v))
    for r in c.execute("SELECT id,team1_ids,team2_ids FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall():
        ids = json.loads(r[1] or "[]") + json.loads(r[2] or "[]")
        if any(p in ids for p in BOT_IDS + [ADMIN]):
            c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_hygiene' WHERE id=?", (r[0],))
    c.commit(); c.close()
except Exception as e:
    print("promote warn:", e)

results = []
def step(name, cond):
    print(f"{'PASS' if cond else 'FAIL'} - {name}")
    results.append((name, cond))

def cleanup(mids):
    try:
        c = sqlite3.connect(_db)
        for mid in mids:
            if mid:
                c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_cleanup' WHERE id=? AND status NOT IN ('finished','cancelled')", (mid,))
        c.commit(); c.close()
    except Exception as e:
        print("cleanup warn:", e)

def wait_status(mid, wanted, timeout=150):
    deadline = time.time() + timeout
    last = None
    while time.time() < deadline:
        s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=ADMIN)
        last = b.get("match") or {}
        if last.get("status") in wanted:
            return last
        time.sleep(2)
    return last or {}

def main():
    mids = []
    s, b = call("POST", "/api/admin/match/test", {"mode": "Обычная", "with_admin": False}, user=PLAYER)
    step("player cannot create test match (403)", s == 403)
    s, b = call("GET", "/api/rating", user=ADMIN)
    rating_before = {p["telegram_id"]: p["elo"] for p in b.get("players", [])}
    step("rating has no bots", not any(bid in rating_before for bid in BOT_IDS))
    s, b = call("GET", f"/api/user/{BOT_IDS[0]}", user=ADMIN)
    bot_elo_before = (b.get("user") or {}).get("elo")
    # 10 ботов: матч проходит все этапы сам
    s, b = call("POST", "/api/admin/match/test", {"mode": "Обычная", "with_admin": False}, user=ADMIN)
    m = b.get("match") or {}
    mid10 = m.get("id"); mids.append(mid10)
    step("admin creates 10-bot match (searching)", ok(s, b) and m.get("is_test") is True and m.get("status") == "searching")
    gathered = wait_status(mid10, {"found", "confirming", "mapvote", "side", "host", "running", "helper", "finished"}, 60)
    step("10 bots gathered in teams", len((gathered.get("team1") or []) + (gathered.get("team2") or [])) == 10)
    fin = wait_status(mid10, {"helper", "finished", "cancelled"}, 180)
    step("10-bot match goes to helper check", fin.get("status") == "helper")
    s, b = call("POST", f"/api/match/{mid10}/helper", {"winner_team": 1}, user=ADMIN)
    step("admin-helper takes verdict", ok(s, b))
    fin = wait_status(mid10, {"finished", "cancelled"}, 30)
    step("10-bot match finished after verdict", fin.get("status") == "finished")
    step("map/side/code chosen", bool(fin.get("map")) and bool(fin.get("side")) and bool(fin.get("room_code")))
    s, b = call("GET", f"/api/user/{BOT_IDS[0]}", user=ADMIN)
    step("bot elo unchanged by test match", (b.get("user") or {}).get("elo") == bot_elo_before)
    s, b = call("GET", "/api/rating", user=ADMIN)
    rating_after = {p["telegram_id"]: p["elo"] for p in b.get("players", [])}
    step("rating unchanged", rating_before == rating_after)
    # я + 9 ботов: админ в команде, боты подтверждают
    s, b = call("POST", "/api/admin/match/test", {"mode": "Премьер", "with_admin": True}, user=ADMIN)
    m = b.get("match") or {}
    mid9 = m.get("id"); mids.append(mid9)
    step("admin creates with_admin match (admin in either team)", ok(s, b) and ADMIN in ((m.get("team1") or []) + (m.get("team2") or [])))
    # боты подключаются по одному через фоновый _bot_step — ждём 10 участников, а не снапшот сразу после создания
    started = wait_status(mid9, {"found", "confirming", "mapvote", "side", "host", "running", "helper", "finished"}, 120)
    step("9 bots + admin = 10", len((started.get("team1") or []) + (started.get("team2") or [])) == 10)
    step("admin is in the 10-player test match", ADMIN in ((started.get("team1") or []) + (started.get("team2") or [])))
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup(mids)
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
