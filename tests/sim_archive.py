import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

def main():
    results = []
    def step(name, cond):
        print(f"{'PASS' if cond else 'FAIL'} - {name}")
        results.append(cond)

    # ensure a finished match exists (sim_match leaves one 'running' for helper)
    s, b = call("GET", "/api/matches/archive", user=301)
    if ok(s, b) and not b.get("items"):
        s2, b2 = call("GET", "/api/match/state", user=101)
        mid = (b2.get("match") or {}).get("id")
        if mid:
            call("POST", f"/api/match/{mid}/helper", {"winner_team": 1, "comment": "archive sim"}, user=301)
            s, b = call("GET", "/api/matches/archive", user=301)

    step("helper lists archive", ok(s, b) and len(b.get("items", [])) >= 1)
    s2, b2 = call("GET", "/api/matches/archive", user=201)
    step("player cannot list archive (403)", s2 == 403)
    if not b.get("items"):
        print("SKIP - no finished match available")
        sys.exit(0)
    m = b["items"][0]
    mid, old = m["id"], m["winner_team"]
    new = 2 if old == 1 else 1
    uid = m["team1"][0]["telegram_id"]
    s3, b3 = call("GET", f"/api/user/{uid}", user=301)
    elo_before = b3["user"]["elo"]
    s4, b4 = call("POST", f"/api/matches/{mid}/result", {"winner_team": new}, user=301)
    step("helper changes winner", ok(s4, b4))
    s5, b5 = call("GET", f"/api/user/{uid}", user=301)
    step("elo rolled back and reapplied", b5["user"]["elo"] != elo_before)
    s6, b6 = call("POST", f"/api/matches/{mid}/result", {"winner_team": new}, user=301)
    step("repeat same winner idempotent", ok(s6, b6) and b6.get("unchanged") is True)
    s7, b7 = call("POST", f"/api/matches/{mid}/result", {"winner_team": new}, user=201)
    step("player cannot change result (403)", s7 == 403)

    failed = results.count(False)
    print(f"\nTotal: {len(results)}, failed: {failed}")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
