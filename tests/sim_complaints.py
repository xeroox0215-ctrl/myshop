import sys, os, sqlite3, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
HELPER, AUTHOR, TARGET = 301, 801, 802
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
    for uid, nick in ((AUTHOR, "CompAuthor"), (TARGET, "CompTarget")):
        c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(?,?,?,'player',1500,5,0,0)", (uid, 100000 + uid, nick))
        c.execute("UPDATE users SET role='player', is_banned=0, is_muted=0 WHERE telegram_id=?", (uid,))
    c.execute("DELETE FROM complaints WHERE reporter_id=? AND target_id=?", (AUTHOR, TARGET))
    c.execute("DELETE FROM mutes WHERE user_id=?", (TARGET,))
    c.execute("DELETE FROM bans WHERE user_id=? AND status='active'", (TARGET,))
    c.commit(); c.close()

def cleanup(cid):
    c = db()
    if cid:
        c.execute("DELETE FROM complaint_messages WHERE complaint_id=?", (cid,))
        c.execute("DELETE FROM complaints WHERE id=?", (cid,))
    c.execute("DELETE FROM mutes WHERE user_id=?", (TARGET,))
    c.execute("UPDATE users SET is_muted=0, is_banned=0 WHERE telegram_id=?", (TARGET,))
    c.commit(); c.close()

def new_complaint():
    s, b = call("POST", "/api/complaints", {"target_id": TARGET, "reason": "Оскорбления в матче", "comment": "sim", "screenshot": "/uploads/sim-evidence.jpg"}, user=AUTHOR)
    if not ok(s, b):
        return None
    s, b = call("GET", "/api/complaints?status=active", user=HELPER)
    for cp in b.get("items", []):
        if cp["reporter_id"] == AUTHOR and cp["target_id"] == TARGET:
            return cp["id"]
    return None

def main():
    hygiene()
    cid = new_complaint()
    step("author creates complaint with evidence", cid is not None)
    # чат: автор пишет, обвиняемый не участник
    s, b = call("POST", f"/api/complaints/{cid}/messages", {"text": "вот скриншот нарушения"}, user=AUTHOR)
    step("author writes in complaint chat", ok(s, b))
    s, b = call("GET", f"/api/complaints/{cid}/messages", user=TARGET)
    step("accused cannot read chat (403)", s == 403)
    s, b = call("GET", f"/api/complaints/{cid}/messages", user=HELPER)
    step("helper reads chat + evidence fields", ok(s, b) and (b.get("complaint") or {}).get("screenshot") == "/uploads/sim-evidence.jpg" and (b.get("complaint") or {}).get("reporter", {}).get("nick") == "CompAuthor")
    # взятие и решения
    s, b = call("POST", f"/api/complaints/{cid}/take", {}, user=HELPER)
    step("helper takes complaint", ok(s, b))
    s, b = call("POST", f"/api/complaints/{cid}/resolve", {"decision": "approve", "punishment": "mute", "duration": "day"}, user=HELPER)
    step("approve without reason -> 400", s == 400)
    s, b = call("POST", f"/api/complaints/{cid}/resolve", {"decision": "approve", "punishment": "mute", "duration": "day", "reason": "Оскорбления подтверждены скриншотом"}, user=HELPER)
    step("helper approves with mute", ok(s, b))
    s, b = call("GET", "/api/me", user=TARGET)
    step("target actually muted", bool(b.get("active_mute")))
    s, b = call("GET", "/api/notifications", user=AUTHOR)
    notifs = [n for n in b.get("items", []) if n.get("type") == "complaint_resolved" and (n.get("data") or {}).get("complaint_id") == cid]
    step("author notified with outcome", len(notifs) >= 1 and "одобрена" in (notifs[0].get("body") or ""))
    time.sleep(1.2)
    s, b = call("POST", f"/api/complaints/{cid}/messages", {"text": "ещё пишу"}, user=AUTHOR)
    step("closed complaint chat -> 409", s == 409)
    # отклонить: причина обязательна
    cid2 = new_complaint()
    step("second complaint created", cid2 is not None and cid2 != cid)
    s, b = call("POST", f"/api/complaints/{cid2}/resolve", {"decision": "reject"}, user=HELPER)
    step("reject without reason -> 400", s == 400)
    s, b = call("POST", f"/api/complaints/{cid2}/resolve", {"decision": "reject", "reason": "Не подтвердилось"}, user=HELPER)
    step("helper rejects with reason", ok(s, b))
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup(cid); cleanup(cid2)
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
