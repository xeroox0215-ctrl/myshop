import sys, os, sqlite3, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
A, B, HELPER = 500001, 500002, 301
try:
    c = sqlite3.connect(_db)
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(500001,500001,'DmAlpha','player',1000,1,0,0)")
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(500002,500002,'DmBeta','player',1000,1,0,0)")
    c.execute("UPDATE users SET role='player',is_banned=0,is_muted=0 WHERE telegram_id IN (500001,500002)")
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(301,301001,'Helper301','helper',1000,1,0,0)")
    c.execute("UPDATE users SET role='helper' WHERE telegram_id=301")
    c.execute("DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?", (B, A))
    c.execute("DELETE FROM complaints WHERE reporter_id=? AND match_id=0", (B,))
    c.commit(); c.close()
except Exception as e:
    print("fixture warn:", e)

def main():
    results = []
    def step(name, cond):
        print(f"{'PASS' if cond else 'FAIL'} - {name}")
        results.append(cond)

    s, b = call("POST", "/api/dm/open", {"user_id": B}, user=A)
    step("A opens DM with B", ok(s, b))
    th = b.get("thread_id")
    time.sleep(1.2)
    s, b = call("POST", f"/api/dm/{th}/send", {"text": "привет B"}, user=A)
    step("A sends message", ok(s, b))
    s, b = call("GET", f"/api/dm/{th}/messages", user=B)
    step("B reads messages", ok(s, b) and len(b.get("items", [])) >= 1)
    mid = b["items"][-1]["id"]
    s, b = call("GET", "/api/dm/threads", user=B)
    step("B threads list has unread", ok(s, b) and any(t["id"] == th for t in b.get("items", [])))
    s, b = call("GET", "/api/users/search", params={"q": "DmBeta"}, user=A)
    step("user search finds B", ok(s, b) and any(u["telegram_id"] == B for u in b.get("items", [])))

    # report own-received message
    s, b = call("POST", f"/api/dm/{th}/messages/{mid}/report", {}, user=B)
    step("B reports A's message", ok(s, b))
    s, b = call("POST", f"/api/dm/{th}/messages/{mid}/report", {}, user=B)
    step("duplicate report -> 409", s == 409 and b.get("error") == "duplicate")

    # helper hides message; player no longer sees it, helper sees hidden flag
    s, b = call("POST", f"/api/dm/{th}/messages/{mid}/hide", {}, user=HELPER)
    step("helper hides message", ok(s, b))
    s, b = call("GET", f"/api/dm/{th}/messages", user=B)
    step("player does not see hidden", ok(s, b) and all(m["id"] != mid for m in b.get("items", [])))
    s, b = call("GET", f"/api/dm/{th}/messages", user=HELPER)
    step("helper sees hidden flag", ok(s, b) and any(m["id"] == mid and m.get("hidden") == 1 for m in b.get("items", [])))
    s, b = call("POST", f"/api/dm/{th}/messages/{mid}/hide", {}, user=A)
    step("player cannot hide (403)", s == 403)

    # block: B blocks A -> A cannot send
    s, b = call("POST", "/api/blocks", {"target_id": A}, user=B)
    step("B blocks A", ok(s, b))
    time.sleep(1.2)
    s, b = call("POST", f"/api/dm/{th}/send", {"text": "ещё привет"}, user=A)
    step("blocked A cannot send (cannot_send)", s == 403 and b.get("error") == "cannot_send")

    try:
        c = sqlite3.connect(_db)
        c.execute("DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?", (B, A))
        c.commit(); c.close()
    except Exception:
        pass

    failed = results.count(False)
    print(f"\nTotal: {len(results)}, failed: {failed}")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
