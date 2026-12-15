import sys, os, sqlite3, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
HELPER, ADMIN, TARGET = 301, 302, 811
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
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(811,100811,'RoleTarget','player',1500,5,0,0)")
    c.execute("UPDATE users SET role='player', elo=1500 WHERE telegram_id=811")
    c.execute("DELETE FROM config WHERE key='developer_ids'")
    c.commit(); c.close()

def cleanup():
    c = db()
    c.execute("UPDATE users SET role='player', elo=1500 WHERE telegram_id=811")
    c.execute("DELETE FROM config WHERE key='developer_ids'")
    c.commit(); c.close()

def role_of(uid):
    s, b = call("GET", f"/api/user/{uid}", user=ADMIN)
    return (b.get("user") or {}).get("role")

def main():
    hygiene()
    # хелпер не видит админку: все /api/admin/* — 403
    s, b = call("GET", "/api/admin/audit", user=HELPER)
    step("helper 403 on admin audit", s == 403)
    s, b = call("GET", "/api/admin/users?q=Role", user=HELPER)
    step("helper 403 on admin users", s == 403)
    s, b = call("POST", "/api/admin/role", {"target_id": TARGET, "role": "helper"}, user=HELPER)
    step("helper 403 on role grant", s == 403)
    s, b = call("POST", "/api/admin/elo", {"target_id": TARGET, "amount": 10, "reason": "x"}, user=HELPER)
    step("helper 403 on elo grant", s == 403)
    s, b = call("POST", "/api/admin/config", {"queue_size": "10"}, user=HELPER)
    step("helper 403 on admin config", s == 403)
    # выдача и снятие роли админом
    s, b = call("POST", "/api/admin/role", {"target_id": TARGET, "role": "helper"}, user=ADMIN)
    step("admin grants helper", ok(s, b) and role_of(TARGET) == "helper")
    # новый хелпер не выдаёт роль выше своей (и вообще админ-эндпоинты ему закрыты)
    s, b = call("POST", "/api/admin/role", {"target_id": TARGET, "role": "admin"}, user=TARGET)
    step("new helper cannot grant admin (403)", s == 403)
    s, b = call("POST", "/api/admin/role", {"target_id": TARGET, "role": "developer"}, user=ADMIN)
    step("admin cannot grant developer (403)", s == 403)
    s, b = call("POST", "/api/admin/role", {"target_id": ADMIN, "role": "player"}, user=ADMIN)
    step("cannot change own role (400)", s == 400)
    s, b = call("POST", "/api/admin/role", {"target_id": TARGET, "role": "player"}, user=ADMIN)
    step("admin revokes to player", ok(s, b) and role_of(TARGET) == "player")
    # выдача ELO с причиной
    s, b = call("POST", "/api/admin/elo", {"target_id": TARGET, "amount": 50}, user=ADMIN)
    step("elo without reason -> 400", s == 400)
    s, b = call("POST", "/api/admin/elo", {"target_id": TARGET, "amount": 50, "reason": "sim grant"}, user=ADMIN)
    s2, b2 = call("GET", f"/api/user/{TARGET}", user=ADMIN)
    step("elo granted with reason", ok(s, b) and (b2.get("user") or {}).get("elo") == 1550)
    # аудит ролей и ELO
    c = db()
    audits = [r["action"] for r in c.execute("SELECT action FROM audit_log WHERE target_id=? ORDER BY id DESC LIMIT 10", (TARGET,)).fetchall()]
    c.close()
    step("audit_log has role_change and elo_change", "role_change" in audits and "elo_change" in audits)
    # «Войти как бота»: только developer_ids
    s, b = call("POST", "/api/admin/testbot", {}, user=ADMIN)
    bot_id = ((b.get("user") or {}).get("telegram_id")) if ok(s, b) else None
    step("admin creates test bot", bot_id is not None)
    s, b = call("POST", "/api/admin/testbot/session", {"telegram_id": bot_id}, user=ADMIN)
    step("non-developer admin cannot login-as-bot (403)", s == 403)
    c = db(); c.execute("INSERT INTO config(key,value) VALUES('developer_ids',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (str(ADMIN),)); c.commit(); c.close()
    s, b = call("POST", "/api/admin/testbot/session", {"telegram_id": bot_id}, user=ADMIN)
    step("developer_ids admin can login-as-bot", ok(s, b) and bool(b.get("token")))
    c = db()
    has_audit = c.execute("SELECT COUNT(*) c FROM audit_log WHERE action='testbot_login' AND actor_id=? AND target_id=?", (ADMIN, bot_id)).fetchone()["c"]
    c.close()
    step("testbot login audited", has_audit >= 1)
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup()
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
