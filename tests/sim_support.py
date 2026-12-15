import sys, os, sqlite3, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

# --- fixtures in local flare_data DB (sim runs against TEST_MODE server on same DB) ---
_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
BANNED, MUTED, HELPER, ADMIN_BANNED = 999001, 999002, 301, 302
try:
    c = sqlite3.connect(_db)
    now = int(time.time())
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(301,301001,'Helper301','helper',1000,1,0,0)")
    c.execute("UPDATE users SET role='helper' WHERE telegram_id=301")
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(302,301002,'Admin302','admin',1000,1,0,0)")
    c.execute("UPDATE users SET role='admin' WHERE telegram_id=302")
    for uid, nick in ((BANNED, "BannedTest"), (MUTED, "MutedTest")):
        c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(?,?,?,'player',1000,1,0,0)",
                  (uid, 100000 + (uid % 10000), nick))
    # fresh ban/mute fixtures (idempotent: clear previous, then insert)
    c.execute("DELETE FROM bans WHERE user_id=? AND status='active'", (BANNED,))
    c.execute("INSERT INTO bans(user_id,reason,duration,expires_at,issued_by,status,ts) VALUES(?,?,?,?,?,?,?)",
              (BANNED, "sim ban", "day", now + 86400, HELPER, "active", now))
    c.execute("UPDATE users SET is_banned=1 WHERE telegram_id=?", (BANNED,))
    c.execute("DELETE FROM mutes WHERE user_id=?", (MUTED,))
    c.execute("INSERT INTO mutes(user_id,reason,expires_at,issued_by,ts) VALUES(?,?,?,?,?)",
              (MUTED, "sim mute", now + 86400, HELPER, now))
    c.execute("UPDATE users SET is_muted=1 WHERE telegram_id=?", (MUTED,))
    # hygiene for repeated local runs: close leftover test tickets, drop old bypass complaint
    c.execute("UPDATE tickets SET status='closed' WHERE user_id IN (999001,999002) AND status IN ('open','in_progress')")
    c.execute("DELETE FROM complaints WHERE reporter_id=302")
    # banned admin fixture for bypass checks
    c.execute("DELETE FROM bans WHERE user_id=? AND status='active'", (ADMIN_BANNED,))
    c.execute("INSERT INTO bans(user_id,reason,duration,expires_at,issued_by,status,ts) VALUES(?,?,?,?,?,?,?)",
              (ADMIN_BANNED, "sim admin ban", "day", now + 86400, HELPER, "active", now))
    c.execute("UPDATE users SET is_banned=1 WHERE telegram_id=?", (ADMIN_BANNED,))
    c.commit(); c.close()
except Exception as e:
    print("promote warn:", e)

def main():
    results = []
    def step(name, cond):
        print(f"{'PASS' if cond else 'FAIL'} - {name}")
        results.append(cond)

    # --- basic ticket flow (existing) ---
    s, b = call("POST", "/api/tickets", {"target": "helper", "category": "Матч", "title": "test ticket", "message": "hello"}, user=201)
    step("player creates ticket", ok(s, b))
    tid = b.get("ticket_id")
    s, b = call("GET", "/api/tickets", params={"target": "helper"}, user=HELPER)
    step("helper lists tickets", ok(s, b) and any(t["id"] == tid for t in b.get("items", [])))
    s, b = call("POST", f"/api/tickets/{tid}/take", user=HELPER)
    step("helper takes ticket", ok(s, b))
    s, b = call("POST", f"/api/tickets/{tid}/reply", {"text": "helper reply"}, user=HELPER)
    step("helper replies", ok(s, b))
    s, b = call("GET", f"/api/tickets/{tid}/messages", user=201)
    step("player reads messages", ok(s, b) and len(b.get("items", [])) >= 2)
    time.sleep(1.2)
    s, b = call("POST", f"/api/tickets/{tid}/reply", {"text": "player reply"}, user=201)
    step("player replies", ok(s, b))

    # --- banned/m muted can use support (always allowed) ---
    s, b = call("POST", "/api/tickets", {"target": "helper", "title": "banned ticket", "message": "appeal"}, user=BANNED)
    step("banned creates ticket", ok(s, b))
    banned_tid = b.get("ticket_id")
    s, b = call("POST", "/api/tickets", {"target": "helper", "title": "muted ticket", "message": "appeal"}, user=MUTED)
    step("muted creates ticket", ok(s, b))
    muted_tid = b.get("ticket_id")
    time.sleep(1.2)
    s, b = call("POST", f"/api/tickets/{banned_tid}/reply", {"text": "banned reply"}, user=BANNED)
    step("banned replies in own ticket", ok(s, b))
    time.sleep(1.2)
    s, b = call("POST", f"/api/tickets/{muted_tid}/reply", {"text": "muted reply"}, user=MUTED)
    step("muted replies in own ticket", ok(s, b))

    # --- banned/muted blocked where TZ says so ---
    s, b = call("POST", "/api/complaints", {"target_id": 201, "match_id": 999991, "reason": "x"}, user=BANNED)
    step("banned cannot complaint (banned_or_muted)", s == 403 and b.get("error") == "banned_or_muted")
    s, b = call("POST", "/api/complaints", {"target_id": 201, "match_id": 999992, "reason": "x"}, user=MUTED)
    step("muted cannot complaint (banned_or_muted)", s == 403 and b.get("error") == "banned_or_muted")
    s, b = call("POST", "/api/match/join", {"mode": "Обычная"}, user=BANNED)
    step("banned cannot search match (banned)", s == 403 and b.get("error") == "banned")
    s, b = call("POST", "/api/dm/open", {"user_id": 201}, user=BANNED)
    step("banned cannot open DM (banned_or_muted)", s == 403 and b.get("error") == "banned_or_muted")
    s, b = call("POST", "/api/dm/open", {"user_id": 201}, user=MUTED)
    step("muted cannot open DM (banned_or_muted)", s == 403 and b.get("error") == "banned_or_muted")

    # --- admin bypass: banned admin still can complaint + DM ---
    s, b = call("POST", "/api/complaints", {"target_id": 201, "match_id": 999993, "reason": "admin x"}, user=ADMIN_BANNED)
    step("banned admin can complaint (bypass)", ok(s, b))
    s, b = call("POST", "/api/dm/open", {"user_id": 201}, user=ADMIN_BANNED)
    step("banned admin can open DM (bypass)", ok(s, b))

    # --- closed ticket: reply within 24h reopens ---
    s, b = call("POST", f"/api/tickets/{tid}/close", {"reason": "done"}, user=HELPER)
    step("helper closes", ok(s, b))
    time.sleep(1.2)
    s, b = call("POST", f"/api/tickets/{tid}/reply", {"text": "reopen please"}, user=201)
    step("reply within 24h reopens (ok)", ok(s, b))
    s, b = call("GET", f"/api/tickets/{tid}/messages", user=201)
    step("ticket status in_progress after reopen", ok(s, b) and b.get("ticket", {}).get("status") == "in_progress")

    # --- closed ticket: reply after 24h -> ticket_closed ---
    s, b = call("POST", f"/api/tickets/{tid}/close", {"reason": "done again"}, user=HELPER)
    step("helper closes again", ok(s, b))
    try:
        c = sqlite3.connect(_db)
        c.execute("UPDATE tickets SET reopened_until=? WHERE id=?", (int(time.time()) - 10, tid))
        c.commit(); c.close()
    except Exception as e:
        print("rewrite reopened_until warn:", e)
    time.sleep(1.2)
    s, b = call("POST", f"/api/tickets/{tid}/reply", {"text": "too late"}, user=201)
    step("reply after 24h -> ticket_closed 409", s == 409 and b.get("error") == "ticket_closed")

    # --- B3: архив только admin/developer и только закрытых; удаление только developer (developer_ids) ---
    s, b = call("POST", f"/api/tickets/{tid}/archive", {}, user=HELPER)
    step("helper cannot archive (403)", s == 403)
    s, b = call("POST", f"/api/tickets/{tid}/archive", {}, user=ADMIN_BANNED)
    step("admin archives closed ticket", ok(s, b))
    s, b = call("GET", f"/api/tickets/{tid}/messages", user=201)
    step("archived ticket readable + status archived", ok(s, b) and b.get("ticket", {}).get("status") == "archived")
    time.sleep(1.2)
    s, b = call("POST", f"/api/tickets/{tid}/reply", {"text": "пишу в архив"}, user=201)
    step("reply to archived -> 409 ticket_archived", s == 409 and b.get("error") == "ticket_archived")
    s, b = call("POST", f"/api/tickets/{tid}/delete", {}, user=ADMIN_BANNED)
    step("admin (not developer_ids) cannot delete (403)", s == 403)
    s, b = call("POST", f"/api/tickets/{tid}/delete", {}, user=HELPER)
    step("helper cannot delete (403)", s == 403)
    try:
        c = sqlite3.connect(_db)
        c.execute("INSERT INTO config(key,value) VALUES('developer_ids',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (str(ADMIN_BANNED),))
        c.commit(); c.close()
    except Exception as e:
        print("developer_ids fixture warn:", e)
    s, b = call("POST", f"/api/tickets/{tid}/delete", {}, user=ADMIN_BANNED)
    step("developer_ids admin soft-deletes", ok(s, b))
    s, b = call("GET", "/api/tickets?mine=1", user=201)
    step("deleted ticket hidden from owner list", all(t["id"] != tid for t in b.get("items", [])))
    s, b = call("GET", f"/api/tickets/{tid}/messages", user=201)
    step("deleted ticket messages -> 404", s == 404)
    try:
        c = sqlite3.connect(_db)
        c.execute("DELETE FROM config WHERE key='developer_ids'")
        c.commit(); c.close()
    except Exception:
        pass

    # cleanup admin ban fixture
    try:
        c = sqlite3.connect(_db)
        c.execute("DELETE FROM bans WHERE user_id=? AND status='active'", (ADMIN_BANNED,))
        c.execute("UPDATE users SET is_banned=0 WHERE telegram_id=?", (ADMIN_BANNED,))
        c.commit(); c.close()
    except Exception:
        pass

    failed = results.count(False)
    print(f"\nTotal: {len(results)}, failed: {failed}")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
