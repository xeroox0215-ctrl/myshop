import sys, os, sqlite3, json, time
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

PLAYERS = list(range(101, 111))

# hygiene for repeated local runs: cancel leftover active matches of test players
try:
    _db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
    _c = sqlite3.connect(_db)
    for _r in _c.execute("SELECT id,team1_ids,team2_ids FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall():
        _ids = json.loads(_r[1] or "[]") + json.loads(_r[2] or "[]")
        if any(p in _ids for p in PLAYERS):
            _c.execute("UPDATE matches SET status='cancelled', cancel_reason='sim_hygiene' WHERE id=?", (_r[0],))
    _c.commit(); _c.close()
except Exception as e:
    print("hygiene warn:", e)
results = []


def step(name, cond):
    print(f"{'PASS' if cond else 'FAIL'} - {name}")
    results.append((name, cond))


def main():
    mid = None
    for p in PLAYERS:
        s, b = call("POST", "/api/match/join", {"mode": "Обычная"}, user=p)
        if mid is None and b.get("match"):
            mid = b["match"]["id"]
        step(f"player {p} join", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    m = b.get("match") or {}
    step("match has 10 players", len((m.get("team1") or []) + (m.get("team2") or [])) == 10)
    for p in PLAYERS:
        s, b = call("POST", "/api/match/confirm", {"match_id": mid}, user=p)
        step(f"player {p} confirm", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    step("status after confirm valid", (b.get("match") or {}).get("status") in ("mapvote", "side", "found", "confirming"))
    m = b.get("match") or m
    for p in (m.get("team1") or [])[:5]:
        s, b = call("POST", "/api/match/vote_map", {"match_id": mid, "map": "Mirage"}, user=p)
        step(f"player {p} vote map", ok(s, b))
    for p in (m.get("team2") or [])[:5]:
        s, b = call("POST", "/api/match/vote_side", {"match_id": mid, "side": "КТ"}, user=p)
        step(f"player {p} vote side", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    host = (b.get("match") or {}).get("host_id")
    if host is None:
        host = PLAYERS[0]
    s, b = call("POST", "/api/match/submit_code", {"match_id": mid, "code": "TEST-CODE"}, user=host)
    step("host submit code", ok(s, b))
    s, b = call("GET", "/api/match/state", params={"match_id": mid}, user=PLAYERS[0])
    step("status running", (b.get("match") or {}).get("status") == "running")
    s, b = call("POST", "/api/match/results", {"match_id": mid, "result": "win", "kills": 10, "deaths": 5}, user=PLAYERS[0])
    step("results blocked before delay (409 expected)", s == 409)
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()