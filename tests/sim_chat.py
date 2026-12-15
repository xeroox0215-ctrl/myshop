import sys, os, sqlite3, json, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
HELPER, ADMIN = 301, 302
P = [701, 702, 703, 704]
OUTSIDER = 705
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
    for uid in P + [OUTSIDER]:
        c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(?,?,?,'player',1000,1,0,0)", (uid, 100000 + uid, "Chat%d" % uid))
        c.execute("UPDATE users SET role='player', is_muted=0 WHERE telegram_id=?", (uid,))
    c.execute("DELETE FROM mutes WHERE user_id IN (%s)" % ",".join(str(x) for x in P + [OUTSIDER]))
    for r in c.execute("SELECT id,team1_ids,team2_ids FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall():
        ids = json.loads(r["team1_ids"] or "[]") + json.loads(r["team2_ids"] or "[]")
        if any(p in ids for p in P + [OUTSIDER]):
            c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_hygiene' WHERE id=?", (r["id"],))
    c.commit(); c.close()

def cleanup(mid):
    c = db()
    if mid:
        c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_cleanup' WHERE id=?", (mid,))
    c.execute("DELETE FROM mutes WHERE user_id IN (%s)" % ",".join(str(x) for x in P))
    c.execute("UPDATE users SET is_muted=0 WHERE telegram_id IN (%s)" % ",".join(str(x) for x in P))
    c.commit(); c.close()

def main():
    hygiene()
    s, b = call("POST", "/api/admin/match/start", {"mode": "Обычная"}, user=ADMIN)
    mid = (b.get("match") or {}).get("id")
    step("admin creates match", ok(s, b))
    for p in P:
        call("POST", "/api/match/join", {"mode": "Обычная"}, user=p)
    s, b = call("GET", f"/api/match/{mid}/chat", user=701)
    step("participant reads chat", ok(s, b))
    s, b = call("POST", f"/api/match/{mid}/chat", {"text": "всем привет"}, user=701)
    step("participant sends", ok(s, b))
    s, b = call("POST", f"/api/match/{mid}/chat", {"text": "сразу второе"}, user=701)
    step("rate limit 1/sec -> 429", s == 429)
    time.sleep(1.2)
    s, b = call("POST", f"/api/match/{mid}/chat", {"text": "x" * 501}, user=702)
    step("over 500 chars -> 400 too_long", s == 400 and b.get("error") == "too_long")
    s, b = call("POST", f"/api/match/{mid}/chat", {"text": "чужой"}, user=OUTSIDER)
    step("outsider cannot write (403)", s == 403)
    s, b = call("GET", f"/api/match/{mid}/chat", user=OUTSIDER)
    step("outsider cannot read (403)", s == 403)
    # хелпер читает и пишет
    s, b = call("GET", f"/api/match/{mid}/chat", user=HELPER)
    step("helper reads chat", ok(s, b) and any(i.get("text") == "всем привет" for i in b.get("items", [])))
    s, b = call("POST", f"/api/match/{mid}/chat", {"text": "хелпер на связи"}, user=HELPER)
    step("helper sends", ok(s, b))
    # мут блокирует
    s, b = call("POST", "/api/mutes", {"target_id": 702, "reason": "sim mute chat", "duration": "hour"}, user=HELPER)
    step("helper mutes 702", ok(s, b))
    time.sleep(1.2)
    s, b = call("POST", f"/api/match/{mid}/chat", {"text": "я замьючен"}, user=702)
    step("muted cannot write (403 banned_or_muted)", s == 403 and b.get("error") == "banned_or_muted")
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup(mid)
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
