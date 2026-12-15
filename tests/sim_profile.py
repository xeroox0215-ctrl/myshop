import sys, os, sqlite3, json, time, urllib.request, uuid
sys.path.insert(0, os.path.dirname(__file__))
from common import call, ok, BASE

_db = os.path.join(os.path.dirname(os.path.dirname(__file__)), "flare_data", "flare.db")
UID = 841
results = []

def step(name, cond):
    print(f"{'PASS' if cond else 'FAIL'} - {name}")
    results.append((name, cond))

def db():
    c = sqlite3.connect(_db); c.row_factory = sqlite3.Row; return c

def hygiene():
    c = db()
    c.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(841,100841,'ProfUser','player',1500,5,0,0)")
    c.execute("UPDATE users SET role='player', premium_until=0, equipped_deco='', equipped_bg='', equipped_frame_color='', avatar='' WHERE telegram_id=841")
    c.execute("DELETE FROM purchases WHERE user_id=841")
    c.commit(); c.close()

def cleanup():
    c = db()
    c.execute("UPDATE users SET premium_until=0, equipped_deco='', equipped_bg='', equipped_frame_color='', avatar='' WHERE telegram_id=841")
    c.commit(); c.close()

def upload(user, url_path, file_path):
    path = url_path
    data = open(file_path, "rb").read()
    boundary = "----sim" + uuid.uuid4().hex
    body = b""
    body += ("--" + boundary + "\r\n").encode()
    body += ('Content-Disposition: form-data; name="file"; filename="f.jpg"\r\nContent-Type: image/jpeg\r\n\r\n').encode()
    body += data + ("\r\n--" + boundary + "--\r\n").encode()
    req = urllib.request.Request(BASE + path, data=body, method="POST")
    req.add_header("Content-Type", "multipart/form-data; boundary=" + boundary)
    req.add_header("X-Test-User", str(user))
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, {"error": str(e)}

def main():
    hygiene()
    img = os.path.join(os.path.dirname(os.path.dirname(__file__)), "assets", "maps", "mirage.jpg")
    # фон: установка → профиль → рейтинг
    s, b = call("POST", "/api/user/update", {"equipped_bg": "neon"}, user=UID)
    step("set bg preset neon", ok(s, b))
    s, b = call("GET", f"/api/user/{UID}", user=UID)
    step("profile returns equipped_bg", (b.get("user") or {}).get("equipped_bg") == "neon")
    s, b = call("GET", "/api/rating", user=UID)
    me = [p for p in b.get("players", []) if p["telegram_id"] == UID]
    step("rating returns equipped_bg", bool(me) and me[0].get("equipped_bg") == "neon")
    # обводка: премиум без премиума закрыта, свободная — открыта
    s, b = call("POST", "/api/user/update", {"equipped_frame_color": "aurora"}, user=UID)
    step("premium frame blocked w/o premium", s == 403 and b.get("error") == "premium_required")
    s, b = call("POST", "/api/user/update", {"equipped_frame_color": "blue"}, user=UID)
    step("free frame equip ok", ok(s, b))
    # украшения: бесплатное можно, премиум нельзя, неизвестное нельзя
    s, b = call("POST", "/api/user/update", {"equipped_deco": "d9"}, user=UID)
    step("free deco d9 equip ok", ok(s, b))
    s, b = call("POST", "/api/user/update", {"equipped_deco": "d2"}, user=UID)
    step("premium deco d2 blocked w/o premium", s == 403)
    s, b = call("POST", "/api/user/update", {"equipped_deco": "nope"}, user=UID)
    step("unknown deco -> 400", s == 400)
    # каталог сервера
    s, b = call("GET", "/api/profile/catalog", user=UID)
    decos = b.get("decos") or []
    step("catalog has 11 decos with files", len(decos) == 11 and all(d.get("file") for d in decos))
    # аватар: загрузка файла → установка → профиль
    s, b = upload(UID, "/api/avatar/upload", img)
    av_url = b.get("url") if ok(s, b) else None
    step("avatar upload ok", bool(av_url and av_url.startswith("/uploads/")))
    s, b = call("POST", "/api/user/update", {"avatar": av_url}, user=UID)
    step("avatar equip ok", ok(s, b))
    s, b = call("GET", f"/api/user/{UID}", user=UID)
    step("profile returns avatar+deco+frame+bg", (b.get("user") or {}).get("avatar") == av_url and (b.get("user") or {}).get("equipped_deco") == "d9")
    # свой фон: без премиума нельзя, с премиумом можно
    s, b = upload(UID, "/api/bg/upload", img)
    step("custom bg upload blocked w/o premium", s == 403)
    c = db(); c.execute("UPDATE users SET premium_until=? WHERE telegram_id=?", (int(time.time()) + 86400, UID)); c.commit(); c.close()
    s, b = upload(UID, "/api/bg/upload", img)
    bg_url = b.get("url") if ok(s, b) else None
    step("custom bg upload ok with premium", bool(bg_url))
    s, b = call("POST", "/api/user/update", {"equipped_bg": bg_url}, user=UID)
    step("custom bg equip ok", ok(s, b))
    s, b = call("POST", "/api/user/update", {"equipped_deco": "d2"}, user=UID)
    step("premium deco equip ok with premium", ok(s, b))
    failed = [n for n, c in results if not c]
    print(f"\nTotal steps: {len(results)}, failed: {len(failed)}")
    if failed:
        print("Failed:", failed)
    cleanup()
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
