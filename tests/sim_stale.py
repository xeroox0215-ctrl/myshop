import sys, os, sqlite3, json, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
PLAYERS = list(range(601, 611))
MODE = "Премьер"
results = []

def step(name, cond):
    print(f"{'PASS' if cond else 'FAIL'} - {name}")
    results.append((name, cond))

def db():
    c = sqlite3.connect(_db); c.row_factory = sqlite3.Row; return c

def hygiene():
    c = db()
    for r in c.execute("SELECT id,team1_ids,team2_ids FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall():
        ids = json.loads(r["team1_ids"] or "[]") + json.loads(r["team2_ids"] or "[]")
        if any(p in ids for p in PLAYERS):
            c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_hygiene' WHERE id=?", (r["id"],))
    c.execute("DELETE FROM queue_cooldowns WHERE user_id IN (%s)" % ",".join(str(p) for p in PLAYERS))
    for uid in PLAYERS:
        c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(?,?,?,'player',1000,1,0,0)", (uid, 100000 + uid, "Stale%d" % uid))
    c.commit(); c.close()

def cleanup():
    hygiene()

def main():
    hygiene()
    # --- поиск → отмена → чистое состояние ---
    s, b = call("POST", "/api/match/join", {"mode": MODE}, user=601)
    step("601 joins searching", ok(s, b))
    q1 = (b.get("match") or {}).get("queued_at")
    s, b = call("GET", "/api/me", user=601)
    step("me.my_match searching", (b.get("my_match") or {}).get("status") == "searching")
    s, b = call("POST", "/api/match/leave", {}, user=601)
    step("601 cancels search", ok(s, b))
    s, b = call("GET", "/api/me", user=601)
    step("after cancel my_match null", b.get("my_match") is None)
    s, b = call("GET", "/api/match/state", user=601)
    step("after cancel state has no match", not b.get("match"))
    time.sleep(1.1)
    s, b = call("POST", "/api/match/join", {"mode": MODE}, user=601)
    q2 = (b.get("match") or {}).get("queued_at")
    step("rejoin clean queued_at", ok(s, b) and q1 and q2 and q2 >= q1)
    # --- заполняем до 10 ---
    mid = (b.get("match") or {}).get("id")
    for p in PLAYERS[1:]:
        s, b = call("POST", "/api/match/join", {"mode": MODE}, user=p)
        step(f"player {p} join", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=601)
    step("match found", (b.get("match") or {}).get("status") == "found")
    # только 601 подтверждает
    s, b = call("POST", "/api/match/confirm", {"match_id": mid}, user=601)
    step("601 confirms", ok(s, b))
    # форсим таймаут: found_at в прошлое, планировщик отменит матч
    c = db()
    c.execute("UPDATE matches SET found_at=? WHERE id=?", (int(time.time()) - 31, mid)); c.commit(); c.close()
    cancelled = False
    for _ in range(30):
        s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=602)
        if (b.get("match") or {}).get("status") == "cancelled":
            cancelled = True; break
        time.sleep(1)
    step("no-confirm match cancelled by timer", cancelled)
    # подтвердивший вернулся в поиск
    s, b = call("GET", "/api/me", user=601)
    step("confirmer back in queue (searching)", (b.get("my_match") or {}).get("status") in ("searching", "found"))
    # неподтвердивший в кулдауне
    s, b = call("POST", "/api/match/join", {"mode": MODE}, user=602)
    step("non-confirmer cooldown 403", s == 403 and b.get("error") == "queue_cooldown")
    # возврат на этап: заполняем заново (подтвердивший уже в очереди), подтверждаем всеми → mapvote виден в my_match
    c = db(); c.execute("DELETE FROM queue_cooldowns WHERE user_id IN (%s)" % ",".join(str(p) for p in PLAYERS)); c.commit(); c.close()
    for p in PLAYERS[1:]:
        call("POST", "/api/match/join", {"mode": MODE}, user=p)
    s, b = call("GET", "/api/me", user=601)
    mm = b.get("my_match") or {}
    step("my_match present after refill", mm.get("status") in ("found", "searching", "confirming"))
    mid2 = mm.get("id") or mid
    for p in PLAYERS:
        call("POST", "/api/match/confirm", {"match_id": mid2}, user=p)
    s, b = call("GET", "/api/me", user=601)
    step("stage advanced (mapvote in my_match)", (b.get("my_match") or {}).get("status") == "mapvote")
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup()
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
