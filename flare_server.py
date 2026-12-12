"""Flare Faceit: профили, рамки, премиум, матчи и лог для админа.

Модуль подключается из main.py: серверное состояние живёт на Render,
поэтому все игроки видят один и тот же матч, рамки и статусы.
"""

import fcntl
import json
import os
import random
import threading
import time
import uuid

from flask import Blueprint, jsonify, request

flare_bp = Blueprint("flare", __name__)

# main.py передаёт себя через bind(): избегаем циклического импорта и двойной
# загрузки модуля, когда сервер запускают как `python main.py`.
core = None


def bind(module):
    global core
    core = module


DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "flare_data")
SCREEN_DIR = os.path.join(DATA_DIR, "screens")
os.makedirs(SCREEN_DIR, exist_ok=True)
PROFILE_FILE = os.path.join(DATA_DIR, "profiles.json")
MATCH_FILE = os.path.join(DATA_DIR, "matches.json")
LOG_FILE = os.path.join(DATA_DIR, "admin_log.json")
# Общее состояние для всех процессов gunicorn: Render поднимает несколько
# воркеров, и память у них разная. Поэтому истина — файл под блокировкой.
STATE_FILE = os.path.join(DATA_DIR, "state.json")
LOCK_FILE = os.path.join(DATA_DIR, "state.lock")
FILE_MUTEX = threading.RLock()

flare_lock = threading.RLock()

MATCH_SIZE = 10
QUEUE_FILL_AFTER = 10          # секунд ожидания до добавления ботов
RESULT_WINDOW = 10 * 60        # 10 минут до кнопок «выиграли / проиграли»
RESULTS_NEEDED = 5             # столько скриншотов нужно для автопроверки

MAPS = ["Dust2", "Inferno", "Mirage", "Vertigo"]
SIDES = ["CT", "T"]

FRAMES = [
    {"id": "flare", "name": "Огонь", "colors": ["#ff7a18", "#ffd166", "#ff3d00"]},
    {"id": "violet", "name": "Фиолет", "colors": ["#8b5cf6", "#e879f9", "#4f46e5"]},
    {"id": "cyan", "name": "Лёд", "colors": ["#22d3ee", "#a5f3fc", "#2563eb"]},
    {"id": "lime", "name": "Лайм", "colors": ["#a3e635", "#facc15", "#16a34a"]},
    {"id": "rose", "name": "Роза", "colors": ["#fb7185", "#f472b6", "#e11d48"]},
]
DECOR = [
    {"id": "moon", "name": "Луна"},
    {"id": "star", "name": "Звезда"},
    {"id": "bolt", "name": "Молния"},
]
FRAME_BY_ID = {f["id"]: f for f in FRAMES}
DECOR_IDS = {d["id"] for d in DECOR}

profiles = {}
matches = {}
queues = {"normal": [], "qual": [], "pro": []}
admin_log_items = []


# ------------------------------------------------------------------ файлы
def _read_json(path, fallback):
    try:
        with open(path, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:  # noqa: BLE001
        return fallback


def _write_json(path, data):
    try:
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False)
        os.replace(tmp, path)
    except Exception as exc:  # noqa: BLE001
        core.log.warning("flare: не сохранил %s: %s", path, exc)


def load_state():
    data = _read_json(STATE_FILE, {})
    if not isinstance(data, dict):
        return
    with flare_lock:
        profiles.clear()
        profiles.update(data.get("profiles") or {})
        matches.clear()
        matches.update(data.get("matches") or {})
        saved_queues = data.get("queues") or {}
        for name in queues:
            queues[name] = list(saved_queues.get(name) or [])
        admin_log_items.clear()
        admin_log_items.extend(data.get("log") or [])


def save_state():
    with flare_lock:
        payload = {
            "profiles": {k: dict(v) for k, v in profiles.items()},
            "matches": dict(matches),
            "queues": {k: list(v) for k, v in queues.items()},
            "log": list(admin_log_items[-300:]),
        }
    _write_json(STATE_FILE, payload)


def acquire_state():
    FILE_MUTEX.acquire()
    fh = open(LOCK_FILE, "a+")
    try:
        fcntl.flock(fh, fcntl.LOCK_EX)
    except Exception:  # noqa: BLE001
        pass
    load_state()
    return fh


def release_state(fh):
    try:
        save_state()
    finally:
        try:
            fcntl.flock(fh, fcntl.LOCK_UN)
        except Exception:  # noqa: BLE001
            pass
        fh.close()
        FILE_MUTEX.release()


def save_profiles():
    with flare_lock:
        snapshot = {k: dict(v) for k, v in profiles.items()}
    _write_json(PROFILE_FILE, snapshot)


def save_matches():
    with flare_lock:
        snapshot = {k: v for k, v in matches.items() if v.get("phase") != "done"}
    _write_json(MATCH_FILE, snapshot)


def save_log():
    with flare_lock:
        snapshot = list(admin_log_items[-300:])
    _write_json(LOG_FILE, snapshot)


# ------------------------------------------------------------------ лог админа
def admin_log(text, tg=True):
    """Пишет событие в журнал и в личку админа. Только админ это видит."""
    item = {"ts": time.time(), "text": str(text)}
    with flare_lock:
        admin_log_items.append(item)
        if len(admin_log_items) > 400:
            del admin_log_items[:100]
    save_log()
    core.log.info("flare log: %s", text)
    if tg:
        threading.Thread(
            target=core.tg_call,
            args=("sendMessage", {"chat_id": core.ADMIN_ID, "text": "🛠 " + str(text)[:3800]}),
            daemon=True,
        ).start()


# ------------------------------------------------------------------ профили
def get_profile(user_id, name=None):
    uid = str(user_id or "").strip()
    if not uid:
        return None
    with flare_lock:
        prof = profiles.get(uid)
        if prof is None:
            prof = {
                "id": uid,
                "name": name or "Игрок",
                "username": "",
                "elo": 1000,
                "games": 0,
                "calib": 0,
                "wins": 0,
                "losses": 0,
                "avatar": 0,
                "frame": "flare",
                "decor": "",
                "premium_until": 0,
                "notifs": [],
                "created": time.time(),
            }
            profiles[uid] = prof
        elif name:
            prof["name"] = str(name)[:40]
        return prof


def premium_active(prof):
    return bool(prof) and float(prof.get("premium_until") or 0) > time.time()


def push_notif(user_id, text):
    uid = str(user_id or "").strip()
    if not uid:
        return
    prof = get_profile(uid)
    with flare_lock:
        prof.setdefault("notifs", []).append({"ts": time.time(), "text": str(text)[:400]})
        prof["notifs"] = prof["notifs"][-30:]
    save_profiles()
    threading.Thread(
        target=core.tg_call,
        args=("sendMessage", {"chat_id": uid, "text": text[:3500],
                              "disable_web_page_preview": True}),
        daemon=True,
    ).start()


def grant_premium(user_id, days=30):
    prof = get_profile(user_id)
    if not prof:
        return None
    with flare_lock:
        now = time.time()
        base = max(now, float(prof.get("premium_until") or 0))
        prof["premium_until"] = base + days * 24 * 60 * 60
    save_profiles()
    push_notif(
        user_id,
        "⭐ Премиум статус активирован!\n"
        f"Действует {days} дней.\n"
        "Теперь в профиле можно выбрать цвет обводки аватара и украшение.",
    )
    admin_log(f"Премиум выдан игроку {prof.get('name')} (ID {user_id}) на {days} дней.")
    return prof


def order_has_premium(order):
    """Заказ на премиум: админ нажал «Оплачено» — статус включается на сервере."""
    order = order or {}
    chunks = [str(order.get("item") or ""), str(order.get("priceLabel") or "")]
    for item in order.get("items") or []:
        if isinstance(item, dict):
            chunks.extend([str(item.get("id") or ""), str(item.get("title") or ""), str(item.get("name") or "")])
        else:
            chunks.append(str(item))
    blob = " ".join(chunks).lower()
    return "premium" in blob or "премиум" in blob


def profile_public(prof):
    premium = premium_active(prof)
    frame = prof.get("frame") or "flare"
    return {
        "id": prof.get("id"),
        "name": prof.get("name") or "Игрок",
        "username": prof.get("username") or "",
        "elo": int(prof.get("elo") or 1000),
        "level": level_for(prof.get("elo")),
        "games": int(prof.get("games") or 0),
        "calib": int(prof.get("calib") or 0),
        "wins": int(prof.get("wins") or 0),
        "losses": int(prof.get("losses") or 0),
        "avatar": int(prof.get("avatar") or 0),
        "frame": frame if premium else "flare",
        "decor": prof.get("decor") if premium else "",
        "premium": premium,
        "premium_until": int(prof.get("premium_until") or 0),
        "notifs": list(prof.get("notifs") or [])[-10:],
        "frames": FRAMES,
        "decorations": DECOR,
    }


def level_for(elo):
    try:
        return max(1, min(10, 1 + int((int(elo) - 1000) // 100)))
    except Exception:  # noqa: BLE001
        return 1


# ------------------------------------------------------------------ матч
BOT_NAMES = [
    "Krot", "Sova", "Mirage", "Nekto", "Viper", "Tuman", "Rex", "Zephyr",
    "Kubik", "Shine", "Vortex", "Pixel", "Ghost", "Nox", "Rift", "Echo",
]


def make_player(prof, is_bot=False, name=None):
    return {
        "id": str(prof.get("id")),
        "name": name or prof.get("name") or "Игрок",
        "username": prof.get("username") or "",
        "elo": int(prof.get("elo") or 1000),
        "level": level_for(prof.get("elo")),
        "games": int(prof.get("games") or 0),
        "avatar": int(prof.get("avatar") or 0),
        "frame": prof.get("frame") if premium_active(prof) else "flare",
        "decor": prof.get("decor") if premium_active(prof) else "",
        "is_bot": is_bot,
        "confirmed": is_bot,
    }


def bot_player():
    name = random.choice(BOT_NAMES) + str(random.randint(10, 99))
    return make_player(
        {"id": "bot-" + uuid.uuid4().hex[:8], "name": name, "elo": random.randint(800, 1500)},
        is_bot=True,
        name=name,
    )


def create_match(league, players, admin=False):
    mid = uuid.uuid4().hex[:10]
    match = {
        "id": mid,
        "league": league if league in queues else "normal",
        "players": players[:MATCH_SIZE],
        "phase": "confirm",
        "map": None,
        "side": None,
        "host_id": None,
        "code": "",
        "created": time.time(),
        "started_at": 0,
        "deadline": 0,
        "results": [],
        "winner": None,
        "helper": "",
        "no_limit": admin,
        "map_picker": None,
        "side_picker": None,
        "bot_at": {},
    }
    # карту выбирает сильнейший игрок первой стороны, сторону — сильнейший второй
    def strongest(p):
        # живого игрока ставим выше бота, чтобы он сам выбирал карту
        return (0 if p.get("is_bot") else 1, p.get("elo") or 0)

    team_a = sorted(players[:5], key=strongest, reverse=True)
    team_b = sorted(players[5:], key=strongest, reverse=True)
    match["map_picker"] = team_a[0]["id"] if team_a else None
    match["side_picker"] = team_b[0]["id"] if team_b else None
    # хост — самый опытный живой игрок; бот берёт хост, только если живых нет
    match["host_id"] = max(
        players,
        key=lambda p: (0 if p.get("is_bot") else 1, p.get("games") or 0, p.get("elo") or 0),
    )["id"]
    with flare_lock:
        matches[mid] = match
    save_matches()
    names = ", ".join(p["name"] for p in players)
    admin_log(f"Матч {mid} собран: лига {match['league']}, игроки: {names}")
    for p in players:
        if not p.get("is_bot"):
            push_notif(p["id"], "Матч найден! Подтвердите участие в приложении.")
    return match


def find_match_of(user_id):
    uid = str(user_id or "")
    with flare_lock:
        for match in matches.values():
            if match.get("phase") == "done":
                continue
            if any(str(p.get("id")) == uid for p in match["players"]):
                return match
    return None


def player_of(match, user_id):
    uid = str(user_id or "")
    for p in match["players"]:
        if str(p.get("id")) == uid:
            return p
    return None


def public_match(match, user_id=None):
    uid = str(user_id or "")
    team_a = [p["name"] for p in match["players"][:5]]
    team_b = [p["name"] for p in match["players"][5:]]
    results = match.get("results") or []
    mine = next((r for r in results if str(r.get("id")) == uid), None)
    return {
        "id": match["id"],
        "league": match["league"],
        "phase": match["phase"],
        "map": match.get("map"),
        "side": match.get("side"),
        "host_id": match.get("host_id"),
        "code": match.get("code") or "",
        "no_limit": bool(match.get("no_limit")),
        "started_at": match.get("started_at") or 0,
        "deadline": match.get("deadline") or 0,
        "winner": match.get("winner"),
        "helper": match.get("helper") or "",
        "map_picker": match.get("map_picker"),
        "side_picker": match.get("side_picker"),
        "results_needed": RESULTS_NEEDED,
        "results_count": len(results),
        "my_result": mine.get("result") if mine else None,
        "my_shot": bool(mine and mine.get("shot")),
        "players": [
            {
                "id": p["id"],
                "name": p["name"],
                "level": p.get("level") or 1,
                "elo": p.get("elo") or 1000,
                "avatar": p.get("avatar") or 0,
                "frame": p.get("frame") or "flare",
                "decor": p.get("decor") or "",
                "confirmed": bool(p.get("confirmed")),
                "is_bot": bool(p.get("is_bot")),
                "side": "a" if i < 5 else "b",
                "is_host": str(p["id"]) == str(match.get("host_id")),
            }
            for i, p in enumerate(match["players"])
        ],
        "team_a": team_a,
        "team_b": team_b,
        "confirmed": sum(1 for p in match["players"] if p.get("confirmed")),
    }


def state_for(user_id, league="normal"):
    uid = str(user_id or "")
    match = find_match_of(uid)
    if match:
        return {"phase": match["phase"], "match": public_match(match, uid), "queue": 0}
    with flare_lock:
        queue = queues.get(league) or []
        position = next((i for i, q in enumerate(queue) if str(q["id"]) == uid), -1)
        count = len(queue)
        since = queue[0]["_since"] if queue else 0
    return {
        "phase": "queue" if position >= 0 else "idle",
        "queue": count,
        "wait": int(time.time() - since) if position >= 0 and since else 0,
        "match": None,
    }


# ------------------------------------------------------------------ тик матчей
def _bot_choose(match, key, value):
    at = match.setdefault("bot_at", {})
    if key in at:
        return
    at[key] = time.time() + random.uniform(1.5, 4.0)
    match.setdefault("_pending", {})[key] = value


def match_tick():
    now = time.time()
    with flare_lock:
        # 1. наполняем очередь ботами, чтобы матч можно было начать одному
        for league, queue in queues.items():
            if not queue:
                continue
            if now - queue[0].get("_since", now) < QUEUE_FILL_AFTER:
                continue
            while len(queue) < MATCH_SIZE:
                queue.append({**bot_player(), "_since": queue[0].get("_since", now)})
            players = [dict(p) for p in queue[:MATCH_SIZE]]
            del queue[:MATCH_SIZE]
            create_match(league, players)

        # 2. фазы матчей
        for match in list(matches.values()):
            if match.get("phase") == "done":
                continue
            players = match["players"]

            if match["phase"] == "confirm":
                for p in players:
                    if p.get("confirmed"):
                        continue
                    if p.get("is_bot"):
                        p["confirmed"] = True
                if all(p.get("confirmed") for p in players):
                    match["phase"] = "pick"
                    match["phase_at"] = now
                    save_matches()

            elif match["phase"] == "pick":
                # боты выбирают карту и сторону сами
                for picker_key, values in (("map_picker", MAPS), ("side_picker", SIDES)):
                    picker = next((p for p in players if str(p["id"]) == str(match.get(picker_key))), None)
                    slot = "map" if picker_key == "map_picker" else "side"
                    if picker and picker.get("is_bot") and not match.get(slot):
                        key = "auto_" + slot
                        if key not in match["bot_at"]:
                            match["bot_at"][key] = now + random.uniform(1.5, 3.5)
                        elif now >= match["bot_at"][key]:
                            match[slot] = random.choice(values)
                if match.get("map") and match.get("side"):
                    match["phase"] = "room"
                    match["phase_at"] = now
                    save_matches()

            elif match["phase"] == "room":
                host = next((p for p in players if str(p["id"]) == str(match.get("host_id"))), None)
                if host and host.get("is_bot") and not match.get("code"):
                    key = "auto_code"
                    if key not in match["bot_at"]:
                        match["bot_at"][key] = now + 2.0
                    elif now >= match["bot_at"][key]:
                        match["code"] = "FLARE-" + str(random.randint(100000, 999999))
                        save_matches()

            elif match["phase"] in ("live", "result"):
                limit = 0 if match.get("no_limit") else RESULT_WINDOW
                if not match.get("deadline"):
                    match["deadline"] = (match.get("started_at") or now) + limit
                # боты сдают результат через 8–20 секунд после старта
                for p in players:
                    if not p.get("is_bot"):
                        continue
                    if any(str(r.get("id")) == str(p["id"]) for r in match["results"]):
                        continue
                    key = "res_" + str(p["id"])
                    if key not in match["bot_at"]:
                        # боты сдают скриншот после того, как матч реально доигран
                        base = now if match.get("no_limit") else (match.get("deadline") or now)
                        match["bot_at"][key] = base + random.uniform(5, 30)
                    elif now >= match["bot_at"][key]:
                        match["results"].append({
                            "id": p["id"], "result": random.choice(["win", "lose"]),
                            "shot": "bot", "ts": now, "name": p["name"],
                        })
                        save_matches()

            # после результата ждём остальные скриншоты в фазе result
            if match["phase"] in ("live", "result"):
                shots = [r for r in match["results"] if r.get("shot")]
                if len(shots) >= RESULTS_NEEDED:
                    votes = {"win": 0, "lose": 0}
                    for r in shots:
                        if r.get("result") in votes:
                            votes[r["result"]] += 1
                    if votes["win"] > votes["lose"]:
                        finish_match(match, "win", "автопроверка скриншотов")
                    elif votes["lose"] > votes["win"]:
                        finish_match(match, "lose", "автопроверка скриншотов")
                    else:
                        to_helper(match, "голоса разделились")
                elif not match.get("no_limit") and now > (match.get("deadline") or now) + 120:
                    to_helper(match, "меньше 5 скриншотов")

            # матч не должен висеть вечно
            if now - (match.get("phase_at") or match.get("created") or now) > 6 * 60 * 60:
                match["phase"] = "done"
    _flush_pending()
    return


def _flush_pending():
    now = time.time()
    with flare_lock:
        for match in list(matches.values()):
            pending = match.get("_pending") or {}
            if not pending:
                continue
            for key in list(pending.keys()):
                when = match.get("bot_at", {}).get(key, 0)
                if now < when:
                    continue
                value = pending.pop(key)
                if key in MAPS:
                    if not match.get("map"):
                        match["map"] = value
                elif key in SIDES:
                    if not match.get("side"):
                        match["side"] = value
            if match.get("map") and match.get("side") and match["phase"] == "pick":
                match["phase"] = "room"
                match["phase_at"] = now
                save_matches()


def to_helper(match, reason):
    if match.get("phase") in ("helper", "done"):
        return
    match["phase"] = "helper"
    match["phase_at"] = time.time()
    match["helper"] = "Хелпер проверяет ваш матч, ожидайте."
    save_matches()
    admin_log(
        f"⚠ Матч {match['id']} ушёл хелперам: {reason}.\n"
        f"Карта: {match.get('map') or '—'}, игроки: "
        + ", ".join(p["name"] for p in match["players"])
        + "\nСкриншоты: " + str(sum(1 for r in match.get('results', []) if r.get('shot')))
    )
    for p in match["players"]:
        if not p.get("is_bot"):
            push_notif(p["id"], "Хелпер проверяет ваш матч. Ожидайте решения.")


def finish_match(match, winner, source="решение админа", helper_name=""):
    if match.get("phase") == "done":
        return
    match["phase"] = "done"
    match["winner"] = winner
    match["phase_at"] = time.time()
    match["helper"] = helper_name or match.get("helper") or ""
    for p in match["players"]:
        if p.get("is_bot"):
            continue
        prof = get_profile(p.get("id"))
        if not prof:
            continue
        delta = 25 if winner == "win" else -25
        with flare_lock:
            prof["elo"] = max(100, int(prof.get("elo") or 1000) + delta)
            prof["games"] = int(prof.get("games") or 0) + 1
            prof["calib"] = min(10, int(prof.get("calib") or 0) + 1)
            if winner == "win":
                prof["wins"] = int(prof.get("wins") or 0) + 1
            else:
                prof["losses"] = int(prof.get("losses") or 0) + 1
        save_profiles()
    save_matches()
    admin_log(
        f"🏁 Матч {match['id']} завершён: {'победа' if winner == 'win' else 'поражение'} "
        f"стороны игрока? Источник: {source}. Карта: {match.get('map') or '—'}."
    )
    for p in match["players"]:
        if p.get("is_bot"):
            continue
        push_notif(
            p["id"],
            ("Матч засчитан: победа." if winner == "win" else "Матч засчитан: поражение.")
            + f"\nИсточник: {source}. Рейтинг обновлён.",
        )


tick_status = {"ts": 0, "error": "", "count": 0}


def start_worker():
    def loop():
        while True:
            fh = None
            try:
                fh = acquire_state()
                match_tick()
                tick_status["ts"] = time.time()
                tick_status["count"] += 1
                tick_status["error"] = ""
            except Exception as exc:  # noqa: BLE001
                tick_status["error"] = repr(exc)
                core.log.exception("flare tick: %s", exc)
            finally:
                if fh is not None:
                    release_state(fh)
            time.sleep(1.0)

    threading.Thread(target=loop, daemon=True).start()


# ------------------------------------------------------------------ API
@flare_bp.route("/api/profile", methods=["GET", "POST"])
def api_profile():
    if request.method == "POST":
        data = request.get_json(force=True, silent=True) or {}
        uid = data.get("user_id")
        if not uid:
            return jsonify({"ok": False, "error": "no_user_id"}), 400
        prof = get_profile(uid, data.get("name"))
        if data.get("username") is not None:
            prof["username"] = str(data.get("username") or "")[:40]
        want_avatar = data.get("avatar")
        want_frame = data.get("frame")
        want_decor = data.get("decor")
        premium = premium_active(prof)
        if want_avatar is not None:
            prof["avatar"] = max(0, min(9, int(want_avatar or 0)))
        if premium:
            if want_frame is not None and str(want_frame) in FRAME_BY_ID:
                prof["frame"] = str(want_frame)
            if want_decor is not None:
                decor = str(want_decor or "")
                prof["decor"] = decor if decor in DECOR_IDS else ""
        save_profiles()
        return jsonify({"ok": True, "profile": profile_public(prof)})

    uid = request.args.get("user_id")
    if not uid:
        return jsonify({"ok": False, "error": "no_user_id"}), 400
    prof = get_profile(uid)
    return jsonify({"ok": True, "profile": profile_public(prof)})


@flare_bp.route("/api/profile/reset-notifications", methods=["POST"])
def api_profile_reset_notifs():
    data = request.get_json(force=True, silent=True) or {}
    prof = get_profile(data.get("user_id"))
    if not prof:
        return jsonify({"ok": False}), 400
    with flare_lock:
        prof["notifs"] = []
    save_profiles()
    return jsonify({"ok": True})


@flare_bp.route("/api/match/state", methods=["GET"])
def api_match_state():
    uid = request.args.get("user_id")
    league = request.args.get("league") or "normal"
    return jsonify({"ok": True, **state_for(uid, league)})


@flare_bp.route("/api/match/join", methods=["POST"])
def api_match_join():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(data.get("user_id") or "").strip()
    if not uid:
        return jsonify({"ok": False, "error": "no_user_id"}), 400
    league = data.get("league") if data.get("league") in queues else "normal"
    prof = get_profile(uid, data.get("name"))
    prof["username"] = str(data.get("username") or prof.get("username") or "")[:40]

    existing = find_match_of(uid)
    if existing:
        return jsonify({"ok": True, "already": True, **state_for(uid, league)})

    with flare_lock:
        for name, queue in queues.items():
            queues[name] = [q for q in queue if str(q["id"]) != uid]
        queues[league].append({**make_player(prof), "_since": time.time()})
        queue_len = len(queues[league])
    admin_log(f"Игрок {prof.get('name')} (ID {uid}) встал в очередь {league}: {queue_len}/10.", tg=False)
    return jsonify({"ok": True, **state_for(uid, league)})


@flare_bp.route("/api/match/leave", methods=["POST"])
def api_match_leave():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(data.get("user_id") or "")
    with flare_lock:
        for name, queue in queues.items():
            queues[name] = [q for q in queue if str(q["id"]) != uid]
    return jsonify({"ok": True})


@flare_bp.route("/api/match/confirm", methods=["POST"])
def api_match_confirm():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(data.get("user_id") or "")
    match = find_match_of(uid)
    if not match:
        return jsonify({"ok": False, "error": "no_match"}), 404
    player = player_of(match, uid)
    if player:
        player["confirmed"] = True
    save_matches()
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/pick", methods=["POST"])
def api_match_pick():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(data.get("user_id") or "")
    only_bots = bool(data.get("only_bots"))
    kind = str(data.get("kind") or "")
    value = str(data.get("value") or "")
    match = find_match_of(uid) if not only_bots else next(
        (m for m in matches.values() if m["id"] == str(data.get("match_id"))), None
    )
    if not match:
        return jsonify({"ok": False, "error": "no_match"}), 404
    player = player_of(match, uid)
    if not player:
        return jsonify({"ok": False, "error": "not_in_match"}), 403
    if kind == "map":
        if str(match.get("map_picker")) != uid:
            return jsonify({"ok": False, "error": "not_picker"}), 403
        if value in MAPS:
            match["map"] = value
    elif kind == "side":
        if str(match.get("side_picker")) != uid:
            return jsonify({"ok": False, "error": "not_picker"}), 403
        if value in SIDES:
            match["side"] = value
    else:
        return jsonify({"ok": False, "error": "bad_kind"}), 400
    if match.get("map") and match.get("side"):
        match["phase"] = "room"
        match["phase_at"] = time.time()
    save_matches()
    admin_log(f"Матч {match['id']}: {kind} = {value} (выбрал {player['name']}).", tg=False)
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/room", methods=["POST"])
def api_match_room():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(data.get("user_id") or "")
    match = find_match_of(uid)
    if not match:
        return jsonify({"ok": False, "error": "no_match"}), 404
    if str(match.get("host_id")) != uid:
        return jsonify({"ok": False, "error": "not_host"}), 403
    code = str(data.get("code") or "").strip()[:40]
    if not code:
        return jsonify({"ok": False, "error": "no_code"}), 400
    match["code"] = code
    save_matches()
    for p in match["players"]:
        if not p.get("is_bot"):
            push_notif(p["id"], f"Код комнаты: {code}. Заходите в игру!")
    admin_log(f"Матч {match['id']}: хост {player_of(match, uid)['name']} создал комнату {code}.")
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/start", methods=["POST"])
def api_match_start():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(data.get("user_id") or "")
    match = find_match_of(uid)
    if not match:
        return jsonify({"ok": False, "error": "no_match"}), 404
    if str(match.get("host_id")) != uid:
        return jsonify({"ok": False, "error": "not_host"}), 403
    if not match.get("code"):
        return jsonify({"ok": False, "error": "no_code"}), 400
    match["phase"] = "live"
    match["started_at"] = time.time()
    match["phase_at"] = time.time()
    match["deadline"] = match["started_at"] + (0 if match.get("no_limit") else RESULT_WINDOW)
    save_matches()
    for p in match["players"]:
        if not p.get("is_bot"):
            push_notif(p["id"], f"Матч начался! Карта {match.get('map')}, комната {match.get('code')}.")
    admin_log(f"Матч {match['id']} начался: карта {match.get('map')}, комната {match.get('code')}.")
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/result", methods=["POST"])
def api_match_result():
    is_multipart = request.content_type and "multipart/form-data" in request.content_type
    data = request.form.to_dict() if is_multipart else (request.get_json(force=True, silent=True) or {})
    uid = str(data.get("user_id") or "")
    result = str(data.get("result") or "")
    if result not in ("win", "lose"):
        return jsonify({"ok": False, "error": "bad_result"}), 400
    match = find_match_of(uid)
    if not match:
        return jsonify({"ok": False, "error": "no_match"}), 404
    if match.get("phase") not in ("live", "result"):
        return jsonify({"ok": False, "error": "not_live"}), 400
    player = player_of(match, uid)
    if not player:
        return jsonify({"ok": False, "error": "not_in_match"}), 403

    shot = ""
    if is_multipart:
        file = request.files.get("shot")
        if file and file.filename:
            ext = os.path.splitext(file.filename)[1].lower()
            if ext not in (".jpg", ".jpeg", ".png", ".webp"):
                ext = ".jpg"
            name = f"{match['id']}-{uid}{ext}"
            try:
                file.save(os.path.join(SCREEN_DIR, name))
                shot = name
            except Exception as exc:  # noqa: BLE001
                core.log.warning("скрин не сохранился: %s", exc)
    if not shot and data.get("shot"):
        shot = str(data.get("shot"))[:200]

    if not shot:
        return jsonify({"ok": False, "error": "shot_required"}), 400

    with flare_lock:
        match["results"] = [r for r in match["results"] if str(r.get("id")) != uid]
        match["results"].append({
            "id": uid, "result": result, "shot": shot, "ts": time.time(),
            "name": player.get("name"),
        })
        if match["phase"] == "live":
            match["phase"] = "result"
            match["phase_at"] = time.time()
        count = len([r for r in match["results"] if r.get("shot")])
    save_matches()
    admin_log(
        f"Матч {match['id']}: {player['name']} сдал результат "
        f"{'победа' if result == 'win' else 'поражение'} ({count}/{RESULTS_NEEDED} скриншотов).",
        tg=False,
    )
    return jsonify({"ok": True, "count": count, "match": public_match(match, uid)})


@flare_bp.route("/api/match/admin", methods=["POST"])
def api_match_admin():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(data.get("user_id") or "")
    if uid != str(core.ADMIN_ID):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    # старые незавершённые матчи админа закрываем, чтобы состояние было одно
    with flare_lock:
        for old in matches.values():
            if old.get("phase") == "done":
                continue
            if any(str(p.get("id")) == uid for p in old["players"]):
                old["phase"] = "done"
                old["winner"] = old.get("winner")
    prof = get_profile(uid, data.get("name"))
    players = [make_player(prof)]
    while len(players) < MATCH_SIZE:
        players.append(bot_player())
    match = create_match(data.get("league") if data.get("league") in queues else "normal", players, admin=True)
    for p in match["players"]:
        p["confirmed"] = True
    match["phase"] = "pick"
    match["phase_at"] = time.time()
    save_matches()
    admin_log(f"Админ-матч {match['id']} создан сразу 10/10 без ограничений.")
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/admin/list", methods=["GET"])
def api_match_admin_list():
    uid = str(request.args.get("user_id") or "")
    if uid != str(core.ADMIN_ID):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    with flare_lock:
        items = sorted(matches.values(), key=lambda m: m.get("created") or 0, reverse=True)[:20]
        payload = [public_match(m, uid) for m in items]
    return jsonify({"ok": True, "matches": payload, "log": list(admin_log_items[-40:])})


@flare_bp.route("/api/match/helper", methods=["POST"])
def api_match_helper():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(data.get("user_id") or "")
    if uid != str(core.ADMIN_ID):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    match = matches.get(str(data.get("match_id") or ""))
    if not match:
        return jsonify({"ok": False, "error": "no_match"}), 404
    helper = str(data.get("helper") or "Хелпер")
    if data.get("action") == "finish":
        finish_match(match, "win" if data.get("result") == "win" else "lose",
                     "проверка хелпера", helper_name=f"Хелпер — {helper}")
        return jsonify({"ok": True, "match": public_match(match, uid)})
    match["phase"] = "helper"
    match["phase_at"] = time.time()
    match["helper"] = f"Хелпер — {helper}, проверяет ваш матч, ожидайте."
    save_matches()
    for p in match["players"]:
        if not p.get("is_bot"):
            push_notif(p["id"], match["helper"])
    admin_log(f"Хелпер {helper} взял матч {match['id']} на проверку.")
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/debug", methods=["GET"])
def api_match_debug():
    with flare_lock:
        return jsonify({
            "tick": tick_status,
            "queues": {k: len(v) for k, v in queues.items()},
            "matches": len(matches),
            "phases": [m.get("phase") for m in matches.values()][-10:],
        })


@flare_bp.route("/api/premium/grant", methods=["POST"])
def api_premium_grant():
    data = request.get_json(force=True, silent=True) or {}
    if str(data.get("user_id")) != str(core.ADMIN_ID):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    target = str(data.get("target_id") or "").strip()
    if not target:
        return jsonify({"ok": False, "error": "no_target"}), 400
    days = int(data.get("days") or 30)
    prof = grant_premium(target, days)
    return jsonify({"ok": True, "profile": profile_public(prof) if prof else None})


@flare_bp.route("/api/admin/logs", methods=["GET"])
def api_admin_logs():
    uid = str(request.args.get("user_id") or "")
    if uid != str(core.ADMIN_ID):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    with flare_lock:
        return jsonify({"ok": True, "log": list(admin_log_items[-120:])})


@flare_bp.route("/api/players", methods=["GET"])
def api_players():
    """Публичные рамки игроков: чтобы украшения видели другие люди."""
    ids = [x for x in (request.args.get("ids") or "").split(",") if x.strip()]
    out = {}
    for uid in ids[:40]:
        prof = profiles.get(uid.strip())
        if prof:
            pub = profile_public(prof)
            out[uid.strip()] = {
                "name": pub["name"], "frame": pub["frame"], "decor": pub["decor"],
                "avatar": pub["avatar"], "level": pub["level"], "premium": pub["premium"],
            }
    return jsonify({"ok": True, "players": out})


@flare_bp.before_request
def _flare_before():
    from flask import g
    g.flare_lock_fh = acquire_state()


@flare_bp.teardown_request
def _flare_teardown(_exc=None):
    from flask import g
    fh = getattr(g, "flare_lock_fh", None)
    if fh is not None:
        g.flare_lock_fh = None
        release_state(fh)


def init(app):
    app.register_blueprint(flare_bp)
    # переносим старые файлы в общее состояние один раз
    if not os.path.exists(STATE_FILE):
        profiles.update(_read_json(PROFILE_FILE, {}) or {})
        matches.update(_read_json(MATCH_FILE, {}) or {})
        admin_log_items.extend(_read_json(LOG_FILE, []) or [])
        save_state()
    else:
        load_state()
    start_worker()
    core.log.info("flare: профилей %s, матчей %s", len(profiles), len(matches))

