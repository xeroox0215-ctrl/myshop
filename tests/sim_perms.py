import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok

def main():
    results = []
    def step(name, cond):
        print(f"{'PASS' if cond else 'FAIL'} - {name}")
        results.append(cond)

    s, b = call("GET", "/api/tickets", params={"target": "helper"}, user=401)
    step("player cannot list helper tickets (403)", s == 403)
    s, b = call("GET", "/api/admin/audit", user=401)
    step("player cannot read audit (403)", s == 403)
    s, b = call("GET", "/api/admin/users", params={"q": "x"}, user=401)
    step("player cannot search users (403)", s == 403)
    s, b = call("GET", "/api/me")
    step("no auth -> 401", s == 401)

    failed = results.count(False)
    print(f"\nTotal: {len(results)}, failed: {failed}")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()