import sys, os, sqlite3
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

# promote helper in test DB
_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
try:
    c = sqlite3.connect(_db)
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)", (301, 301001, "Helper301", "helper", 1000, 1, 0, 0))
    c.execute("UPDATE users SET role='helper' WHERE telegram_id=301")
    c.commit(); c.close()
except Exception as e:
    print("promote warn:", e)

def main():
    results = []
    def step(name, cond):
        print(f"{'PASS' if cond else 'FAIL'} - {name}")
        results.append(cond)

    s, b = call("POST", "/api/tickets", {"target": "helper", "category": "Матч", "title": "test ticket", "message": "hello"}, user=201)
    step("player creates ticket", ok(s, b))
    tid = b.get("ticket_id")
    s, b = call("GET", "/api/tickets", params={"target": "helper"}, user=301)
    step("helper lists tickets", ok(s, b) and any(t["id"] == tid for t in b.get("items", [])))
    s, b = call("POST", f"/api/tickets/{tid}/take", user=301)
    step("helper takes ticket", ok(s, b))
    s, b = call("POST", f"/api/tickets/{tid}/reply", {"text": "helper reply"}, user=301)
    step("helper replies", ok(s, b))
    s, b = call("GET", f"/api/tickets/{tid}/messages", user=201)
    step("player reads messages", ok(s, b) and len(b.get("items", [])) >= 2)
    s, b = call("POST", f"/api/tickets/{tid}/reply", {"text": "player reply"}, user=201)
    step("player replies", ok(s, b))
    s, b = call("POST", f"/api/tickets/{tid}/close", {"reason": "done"}, user=301)
    step("helper closes", ok(s, b))
    failed = results.count(False)
    print(f"\nTotal: {len(results)}, failed: {failed}")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()