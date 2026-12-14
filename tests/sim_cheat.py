import sys, os, sqlite3, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
TARGET, HELPER = 500003, 301
try:
    c = sqlite3.connect(_db)
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(500003,500003,'CheatTarget','player',1000,1,0,0)")
    c.execute("UPDATE users SET role='player' WHERE telegram_id=?", (TARGET,))
    c.execute("DELETE FROM bans WHERE user_id=? AND status='active'", (TARGET,))
    c.execute("UPDATE users SET is_banned=0 WHERE telegram_id=?", (TARGET,))
    c.execute("UPDATE cheat_checks SET status='released' WHERE target_id=? AND status='active'", (TARGET,))
    c.commit(); c.close()
except Exception as e:
    print("fixture warn:", e)

def main():
    results = []
    def step(name, cond):
        print(f"{'PASS' if cond else 'FAIL'} - {name}")
        results.append(cond)

    s, b = call("POST", "/api/cheat_checks", {"target_id": TARGET, "discord": ""}, user=HELPER)
    step("helper creates cheat check", ok(s, b))
    ccid = b.get("cheat_check_id")
    s, b = call("POST", "/api/cheat_checks", {"target_id": TARGET}, user=HELPER)
    step("duplicate active check -> 409", s == 409 and b.get("error") == "duplicate")
    s, b = call("GET", "/api/cheat_checks", params={"mine": "1"}, user=TARGET)
    step("player sees own active check", ok(s, b) and any(x["id"] == ccid for x in b.get("items", [])))
    exp_before = b["items"][0]["expires_at"] if b.get("items") else 0
    time.sleep(1.2)
    s, b = call("POST", f"/api/cheat_checks/{ccid}/discord", {"discord": "target.discord"}, user=TARGET)
    step("player sends discord", ok(s, b))
    s, b = call("POST", f"/api/cheat_checks/{ccid}/extend", {}, user=HELPER)
    step("helper extends +60s", ok(s, b))
    s, b = call("GET", "/api/cheat_checks", user=HELPER)
    item = next((x for x in b.get("items", []) if x["id"] == ccid), None)
    step("expiry increased and discord saved", bool(item) and item["expires_at"] > exp_before and item.get("discord") == "target.discord")
    s, b = call("POST", f"/api/cheat_checks/{ccid}/resolve", {"action": "release"}, user=HELPER)
    step("helper releases", ok(s, b))
    s, b = call("GET", "/api/cheat_checks", params={"mine": "1"}, user=TARGET)
    step("no active check after release", ok(s, b) and not b.get("items"))

    # ban for cheating ПО -> permanent ban on target
    s, b = call("POST", "/api/cheat_checks", {"target_id": TARGET}, user=HELPER)
    ccid2 = b.get("cheat_check_id")
    step("second check created", ok(s, b))
    s, b = call("POST", f"/api/cheat_checks/{ccid2}/resolve", {"action": "ban_cheat"}, user=HELPER)
    step("helper bans for ПО", ok(s, b))
    s, b = call("GET", "/api/me", user=TARGET)
    step("target is banned after cheat ban", ok(s, b) and bool(b.get("active_ban")))

    # player in match cannot be called (needs sim_match running match for user 101)
    s, b = call("GET", "/api/match/state", user=101)
    m = b.get("match") or {}
    if m.get("id") and m.get("status") not in ("finished", "cancelled"):
        s2, b2 = call("POST", "/api/cheat_checks", {"target_id": 101}, user=HELPER)
        step("cannot call player in match -> 409", s2 == 409 and b2.get("error") == "player_in_match")
    else:
        print("SKIP - no running match for player_in_match step")

    failed = results.count(False)
    print(f"\nTotal: {len(results)}, failed: {failed}")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
