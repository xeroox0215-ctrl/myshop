import sys, os, sqlite3, json, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

# --- fixtures in local flare_data DB (sim runs against TEST_MODE server on same DB) ---
_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
HELPER, ADMIN, A, B, C = 301, 302, 501, 502, 503
try:
    c = sqlite3.connect(_db)
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(301,301001,'Helper301','helper',1000,1,0,0)")
    c.execute("UPDATE users SET role='helper' WHERE telegram_id=301")
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(302,301002,'Admin302','admin',1000,1,0,0)")
    c.execute("UPDATE users SET role='admin' WHERE telegram_id=302")
    for uid, nick in ((A, "BannedChatA"), (B, "BannedChatB"), (C, "BannedChatC")):
        c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(?,?,?,'player',1000,1,0,0)", (uid, 100000 + uid, nick))
        c.execute("UPDATE users SET role='player', is_banned=0, is_muted=0 WHERE telegram_id=?", (uid,))
        c.execute("DELETE FROM bans WHERE user_id=? AND status='active'", (uid,))
    c.execute("DELETE FROM blocks WHERE blocker_id=?", (A,))
    for r in c.execute("SELECT id,team1_ids,team2_ids FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall():
        ids = json.loads(r[1] or "[]") + json.loads(r[2] or "[]")
        if any(p in ids for p in (A, B, C)):
            c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_hygiene' WHERE id=?", (r[0],))
    c.commit(); c.close()
except Exception as e:
    print("promote warn:", e)

results = []
def step(name, cond):
    print(f"{'PASS' if cond else 'FAIL'} - {name}")
    results.append((name, cond))

def cleanup(mid=None):
    try:
        c = sqlite3.connect(_db)
        c.execute("DELETE FROM bans WHERE user_id IN (501,502,503) AND status='active'")
        c.execute("UPDATE users SET is_banned=0 WHERE telegram_id IN (501,502,503)")
        if mid:
            c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_cleanup' WHERE id=?", (mid,))
        c.commit(); c.close()
    except Exception as e:
        print("cleanup warn:", e)

def main():
    mid = None
    # --- чат A-B до бана ---
    s, b = call("POST", "/api/dm/open", {"user_id": B}, user=A)
    step("A opens dm with B", ok(s, b))
    thread = b.get("thread_id")
    s, b = call("POST", f"/api/dm/{thread}/send", {"text": "привет, это sim"}, user=A)
    step("A sends before ban", ok(s, b))
    # --- активный матч A+B ---
    s, b = call("POST", "/api/admin/match/start", {"mode": "Обычная"}, user=ADMIN)
    mid = (b.get("match") or {}).get("id")
    step("admin starts match", ok(s, b) and mid)
    for p in (A, B):
        s, b = call("POST", "/api/match/join", {"mode": "Обычная"}, user=p)
        step(f"player {p} join", ok(s, b))
    # --- вечный бан B за читы с причиной от хелпера ---
    s, b = call("POST", "/api/bans", {"target_id": B, "reason": "Читы: wallhack (sim)", "duration": "permanent"}, user=HELPER)
    step("helper permanent-bans B", ok(s, b))
    # матч отменён для всех
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=A)
    step("match cancelled after ban", (b.get("match") or {}).get("status") == "cancelled")
    # профиль: причина бана видна («Подробности»)
    s, b = call("GET", f"/api/user/{B}", user=A)
    step("profile shows active_ban with reason", ok(s, b) and (b.get("user") or {}).get("is_banned") and "wallhack" in ((b.get("active_ban") or {}).get("reason") or ""))
    # чаты: флаг бана и в списке, и в переписке; писать нельзя
    s, b = call("GET", "/api/dm/threads", user=A)
    th = next((t for t in b.get("items", []) if t.get("other_id") == B), {})
    step("threads mark B banned", bool(th.get("other_is_banned")))
    s, b = call("GET", f"/api/dm/{thread}/messages", user=A)
    step("messages mark B banned", ok(s, b) and b.get("other_is_banned") is True)
    time.sleep(1.2)  # обойти msgsec rate-limit, чтобы проверялся именно бан
    s, b = call("POST", f"/api/dm/{thread}/send", {"text": "ты тут?"}, user=A)
    step("cannot write to banned -> player_banned", s == 403 and b.get("error") == "player_banned")
    # личная блокировка: «Он заблокирован у вас» (blocked_by_me)
    s, b = call("POST", "/api/blocks", {"target_id": C}, user=A)
    step("A blocks C", ok(s, b))
    s, b = call("GET", f"/api/user/{C}", user=A)
    step("profile blocked_by_me", ok(s, b) and b.get("blocked_by_me") is True)
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup(mid)
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
