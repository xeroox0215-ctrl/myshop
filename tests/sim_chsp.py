import sys, os, sqlite3, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
ADMIN, HELPER, TARGET = 302, 301, 831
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
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(831,100831,'ChspTarget','player',1500,5,0,0)")
    c.execute("UPDATE users SET role='player' WHERE telegram_id=831")
    c.execute("DELETE FROM chsp_entries WHERE user_id=831")
    c.execute("DELETE FROM tickets WHERE user_id=831")
    c.execute("DELETE FROM config WHERE key='developer_ids'")
    c.commit(); c.close()

def cleanup():
    c = db()
    c.execute("DELETE FROM chsp_entries WHERE user_id=831")
    c.execute("DELETE FROM tickets WHERE user_id=831")
    c.execute("DELETE FROM config WHERE key='developer_ids'")
    c.commit(); c.close()

def set_dev_ids(val):
    c = db()
    if val is None:
        c.execute("DELETE FROM config WHERE key='developer_ids'")
    else:
        c.execute("INSERT INTO config(key,value) VALUES('developer_ids',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (str(val),))
    c.commit(); c.close()

def main():
    hygiene()
    s, b = call("POST", "/api/chsp", {"target_id": TARGET, "reason": "коротко"}, user=ADMIN)
    step("issue with short reason -> 400 reason_too_short", s == 400 and b.get("error") == "reason_too_short")
    s, b = call("POST", "/api/chsp", {"target_id": TARGET, "reason": "Читы подтверждены проверкой"}, user=HELPER)
    step("helper cannot issue CHSP (403)", s == 403)
    s, b = call("POST", "/api/chsp", {"target_id": TARGET, "reason": "Читы подтверждены проверкой", "allow_appeal": False}, user=ADMIN)
    step("admin issues CHSP without appeal", ok(s, b))
    s, b = call("GET", "/api/me", user=TARGET)
    chsp = b.get("chsp") or {}
    step("me shows active CHSP, allow_appeal=false, can_appeal=false", chsp.get("active") is True and chsp.get("allow_appeal") is False and chsp.get("can_appeal") is False)
    s, b = call("POST", "/api/tickets", {"target": "admin", "category": "Обжалование ЧСП", "title": "Обжалование ЧСП", "message": "Прошу пересмотреть ЧСП"}, user=TARGET)
    step("appeal creation rejected (chsp_no_appeal)", s == 403 and b.get("error") == "chsp_no_appeal")
    s, b = call("GET", "/api/rating", user=TARGET)
    step("other endpoints blocked (chsp_blocked)", s == 403 and b.get("error") == "chsp_blocked")
    s, b = call("GET", "/api/bans", user=ADMIN)
    step("CHSP visible in active bans as type chsp", any(x.get("type") == "chsp" and x.get("user_id") == TARGET for x in b.get("items", [])))
    s, b = call("POST", f"/api/chsp/{TARGET}/lift", {"decision": "lift"}, user=ADMIN)
    step("admin (not developer) cannot lift -> no_rights", s == 403 and b.get("error") == "no_rights")
    set_dev_ids(ADMIN)
    s, b = call("POST", f"/api/chsp/{TARGET}/lift", {"decision": "lift"}, user=ADMIN)
    step("developer_ids lifts CHSP", ok(s, b))
    s, b = call("GET", "/api/me", user=TARGET)
    step("CHSP gone after lift", not (b.get("chsp") or {}).get("active"))
    # с обжалованием: заявка создаётся, вторая активная — дубль
    s, b = call("POST", "/api/chsp", {"target_id": TARGET, "reason": "Читы подтверждены второй проверкой"}, user=ADMIN)
    step("admin issues CHSP with appeal", ok(s, b))
    s, b = call("GET", "/api/me", user=TARGET)
    chsp = b.get("chsp") or {}
    step("can_appeal true now", chsp.get("allow_appeal") is True and chsp.get("can_appeal") is True)
    s, b = call("POST", "/api/tickets", {"target": "admin", "category": "Обжалование ЧСП", "title": "Обжалование ЧСП", "message": "Прошу пересмотреть ЧСП"}, user=TARGET)
    step("appeal ticket created", ok(s, b) and bool(b.get("ticket_id")))
    s, b = call("POST", "/api/tickets", {"target": "admin", "category": "Обжалование ЧСП", "title": "Обжалование ЧСП", "message": "Прошу пересмотреть ЧСП"}, user=TARGET)
    step("second active appeal -> 409", s == 409)
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup()
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
