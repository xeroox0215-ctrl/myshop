import sys, os, sqlite3, json, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

# --- fixtures in local flare_data DB (sim runs against TEST_MODE server on same DB) ---
_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
ADMIN = 302
PLAYERS = list(range(401, 411))
try:
    c = sqlite3.connect(_db)
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(302,301002,'Admin302','admin',1000,1,0,0)")
    c.execute("UPDATE users SET role='admin' WHERE telegram_id=302")
    # hygiene for repeated local runs: cancel leftover active matches of test players
    for r in c.execute("SELECT id,team1_ids,team2_ids FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall():
        ids = json.loads(r[1] or "[]") + json.loads(r[2] or "[]")
        if any(p in ids for p in PLAYERS):
            c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_hygiene' WHERE id=?", (r[0],))
    c.commit(); c.close()
except Exception as e:
    print("promote warn:", e)

results = []
def step(name, cond):
    print(f"{'PASS' if cond else 'FAIL'} - {name}")
    results.append((name, cond))

def cleanup(mid):
    try:
        c = sqlite3.connect(_db)
        c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_cleanup' WHERE id=?", (mid,))
        c.commit(); c.close()
    except Exception as e:
        print("cleanup warn:", e)

def main():
    # не-админ не может стартовать матч из админки
    s, b = call("POST", "/api/admin/match/start", {"mode": "Обычная"}, user=PLAYERS[0])
    step("player cannot start match (403)", s == 403)
    # админ стартует матч вручную
    s, b = call("POST", "/api/admin/match/start", {"mode": "Обычная"}, user=ADMIN)
    step("admin starts match", ok(s, b) and (b.get("match") or {}).get("status") == "searching")
    mid = (b.get("match") or {}).get("id")
    step("admin is host", str((b.get("match") or {}).get("host_id")) == str(ADMIN))
    # 10 игроков обычного подбора попадают в этот матч
    for p in PLAYERS:
        s, b = call("POST", "/api/match/join", {"mode": "Обычная"}, user=p)
        step(f"player {p} join", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    m = b.get("match") or {}
    step("match has 10 players", len((m.get("team1") or []) + (m.get("team2") or [])) == 10)
    for p in PLAYERS:
        s, b = call("POST", "/api/match/confirm", {"match_id": mid}, user=p)
        step(f"player {p} confirm", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    step("all confirmed -> mapvote", (b.get("match") or {}).get("status") == "mapvote")
    m = b.get("match") or m
    for p in (m.get("team1") or [])[:5]:
        s, b = call("POST", "/api/match/vote_map", {"match_id": mid, "map": "Mirage"}, user=p)
        step(f"player {p} vote map", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    step("map chosen -> side", (b.get("match") or {}).get("status") == "side" and (b.get("match") or {}).get("map") == "Mirage")
    m = b.get("match") or m
    for p in (m.get("team2") or [])[:5]:
        s, b = call("POST", "/api/match/vote_side", {"match_id": mid, "side": "КТ"}, user=p)
        step(f"player {p} vote side", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    step("side chosen -> host", (b.get("match") or {}).get("status") == "host")
    # обычный игрок (не хост) код ввести не может, админ — может
    s, b = call("POST", "/api/match/submit_code", {"match_id": mid, "code": "NOPE"}, user=PLAYERS[1])
    step("non-host player code -> 403", s == 403)
    s, b = call("POST", "/api/match/submit_code", {"match_id": mid, "code": "ADMIN-CODE-42"}, user=ADMIN)
    step("admin (host) submits code", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    m = b.get("match") or {}
    step("after code: host stage + code visible to all", m.get("status") == "host" and m.get("room_code") == "ADMIN-CODE-42")
    c = sqlite3.connect(_db); c.execute("UPDATE matches SET code_at=? WHERE id=?", (int(time.time()) - 121, mid)); c.commit(); c.close()
    s, b = call("POST", "/api/match/start", {"match_id": mid}, user=ADMIN)
    step("admin (host) starts match", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    m = b.get("match") or {}
    step("status running + started_at", m.get("status") == "running" and bool(m.get("started_at")))
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup(mid)
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
