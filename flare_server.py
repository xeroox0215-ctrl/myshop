"""Flare Faceit: профили, рамки, премиум, матчи и лог для админа.

Модуль подключается из main.py: серверное состояние живёт на Render,
поэтому все игроки видят один и тот же матч, рамки и статусы.
"""

import fcntl
import hashlib
import hmac
import json
import os
import random
import threading
import time
import urllib.parse
import uuid

from flask import Blueprint, g, jsonify, request, send_from_directory

flare_bp = Blueprint("flare", __name__)

# main.py передаёт себя через bind(): избегаем циклического импорта и двойной
# загрузки модуля, когда сервер запускают как `python main.py`.
core = None


def bind(module):
    global core
    core = module


# Данные можно вынести на постоянный диск хостинга через FLARE_DATA_DIR.
# Без переменной путь прежний: папка flare_data рядом с кодом.
_DATA_ROOT = (os.environ.get("FLARE_DATA_DIR") or "").strip()
DATA_DIR = (os.path.abspath(_DATA_ROOT) if _DATA_ROOT
            else os.path.join(os.path.dirname(os.path.abspath(__file__)), "flare_data"))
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

# ------------------------------------------------------------------ подпись Telegram
BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
# FLARE_AUTH_STRICT=1 — запросы без верной подписи отклоняются.
AUTH_STRICT = (os.environ.get("FLARE_AUTH_STRICT", "0").strip().lower()
               in ("1", "true", "yes"))
# 0 — срок подписи не проверять (долгие сессии мини-аппа).
INITDATA_MAX_AGE = int(os.environ.get("FLARE_INITDATA_MAX_AGE", "0") or 0)


def verify_init_data(raw):
    """Проверяет строку Telegram initData и возвращает пользователя или None."""
    if not raw or not BOT_TOKEN:
        return None
    try:
        pairs = urllib.parse.parse_qsl(raw, keep_blank_values=True)
    except Exception:  # noqa: BLE001
        return None
    data = dict(pairs)
    got_hash = data.pop("hash", "")
    if not got_hash:
        return None
    check_string = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
    secret = hmac.new(b"WebAppData", BOT_TOKEN.encode("utf-8"), hashlib.sha256).digest()
    calc = hmac.new(secret, check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(calc, got_hash):
        return None
    if INITDATA_MAX_AGE:
        try:
            auth_date = int(data.get("auth_date") or 0)
        except ValueError:
            return None
        if not auth_date or time.time() - auth_date > INITDATA_MAX_AGE:
            return None
    try:
        user = json.loads(data.get("user") or "{}")
    except Exception:  # noqa: BLE001
        return None
    if not isinstance(user, dict) or not user.get("id"):
        return None
    return user


def trusted_user():
    """Пользователь из проверенного initData. Кэш на время запроса."""
    cached = getattr(g, "flare_tg_user", "unset")
    if cached != "unset":
        return cached
    raw = (request.headers.get("X-Telegram-Init-Data") or "").strip()
    if not raw:
        payload = request.get_json(force=True, silent=True)
        if isinstance(payload, dict):
            raw = str(payload.get("init_data") or payload.get("initData") or "").strip()
    if not raw:
        raw = (request.args.get("init_data") or request.form.get("init_data") or "").strip()
    user = verify_init_data(raw) if raw else None
    g.flare_tg_user = user
    return user


def resolve_uid(payload=None):
    """ID игрока для запроса: из подписи, а без неё — из тела (мягкий режим)."""
    user = trusted_user()
    if user:
        return str(user.get("id"))
    if AUTH_STRICT:
        return ""
    if payload is None:
        payload = request.form or request.get_json(force=True, silent=True) or request.args
    return str((payload or {}).get("user_id") or "").strip()


@flare_bp.before_request
def flare_guard():
    if request.method == "OPTIONS":
        return None
    if AUTH_STRICT and not trusted_user():
        return jsonify({"ok": False, "error": "bad_init_data"}), 403
    return None


MATCH_SIZE = 10
QUEUE_FILL_AFTER = 10          # секунд ожидания до добавления ботов
RESULT_WINDOW = 10 * 60        # 10 минут до кнопок «выиграли / проиграли»
RESULTS_NEEDED = 5             # столько скриншотов нужно для автопроверки

MAPS = ["Dust2", "Inferno", "Mirage", "Vertigo"]
SIDES = ["CT", "T"]

FRAMES = [
    {"id": "gold", "name": "Империал", "cls": "gold", "colors": ["#ffd166", "#b8860b", "#fff3b0"]},
    {"id": "diamond", "name": "Алмаз", "cls": "diamond", "colors": ["#7dd3fc", "#38bdf8", "#e0f2fe"]},
    {"id": "sun", "name": "Феникс", "cls": "sun", "colors": ["#ff8a00", "#ff3d00", "#ffd166"]},
    {"id": "dragon", "name": "Дракон", "cls": "dragon", "colors": ["#28c76f", "#0e9f6e", "#a3e635"]},
    {"id": "aurora", "name": "Аврора", "cls": "aurora", "colors": ["#22d3ee", "#a855f7", "#f472b6"]},
]
DECOR = [
    {"id": "d1", "name": "Шлем астронавта", "img": "assets/decor/10_Astronaut-Helmet.png" },
    {"id": "d2", "name": "Чёрная дыра", "img": "assets/decor/10_Black-Hole.png" },
    {"id": "d3", "name": "Созвездия", "img": "assets/decor/10_Constellations.png" },
    {"id": "d4", "name": "Солнечная орбита", "img": "assets/decor/10_Solar-Orbit.png" },
    {"id": "d5", "name": "Звёздная пыль", "img": "assets/decor/10_Stardust.png" },
    {"id": "d6", "name": "НЛО", "img": "assets/decor/10_UFO.png" },
    {"id": "d7", "name": "Гёко зелёный", "img": "assets/decor/11_Gyoko-Green.png" },
    {"id": "d8", "name": "Гёко розовый", "img": "assets/decor/11_Gyoko-Pink.png" },
    {"id": "d9", "name": "Злость", "img": "assets/decor/1_Angry.png" },
    {"id": "d10", "name": "Влюблённость", "img": "assets/decor/1_In-Love.png" },
    {"id": "d11", "name": "Излучающая энергия", "img": "assets/decor/1_Radiating-Energy.png" },
    {"id": "d12", "name": "Шок", "img": "assets/decor/1_Shocked.png" },
    {"id": "d13", "name": "Душа покидает тело", "img": "assets/decor/1_Soul-Leaving-Body.png" },
    {"id": "d14", "name": "Звёздные глаза", "img": "assets/decor/1_Starry-Eyed.png" },
    {"id": "d15", "name": "Капли пота", "img": "assets/decor/1_Sweat-Drops.png" },
    {"id": "d16", "name": "Кошачьи ушки", "img": "assets/decor/1_cat-ears.png" },
    {"id": "d17", "name": "Уныние", "img": "assets/decor/1_dismay.png" },
    {"id": "d18", "name": "Цветение сердца", "img": "assets/decor/1_heartbloom.png" },
    {"id": "d19", "name": "В слезах", "img": "assets/decor/1_in-tears.png" },
    {"id": "d20", "name": "Ки-энергия", "img": "assets/decor/1_ki-energy.png" },
    {"id": "d21", "name": "Ярость", "img": "assets/decor/1_rage.png" },
    {"id": "d22", "name": "Кибернетика", "img": "assets/decor/2_Cybernetic.png" },
    {"id": "d23", "name": "Цифровой рассвет", "img": "assets/decor/2_Digital Sunrise.png" },
    {"id": "d24", "name": "Глитч", "img": "assets/decor/2_Glitch.png" },
    {"id": "d25", "name": "Имплант", "img": "assets/decor/2_Implant.png" },
    {"id": "d26", "name": "Гарнитура DISXCORE", "img": "assets/decor/3_DISXCORE Headset.png" },
    {"id": "d27", "name": "Футуристичный интерфейс", "img": "assets/decor/3_Futuristic UI.png" },
    {"id": "d28", "name": "Дым", "img": "assets/decor/3_Smoke.png" },
    {"id": "d29", "name": "Защитный щит", "img": "assets/decor/4_Defensive Shield.png" },
    {"id": "d30", "name": "Феи-спрайты", "img": "assets/decor/4_Fairy Sprites.png" },
    {"id": "d31", "name": "Пылающий меч", "img": "assets/decor/4_Flaming Sword.png" },
    {"id": "d32", "name": "Светящиеся руны", "img": "assets/decor/4_GLowing Runes.png" },
    {"id": "d33", "name": "Волшебное зелье", "img": "assets/decor/4_Magical Potion.png" },
    {"id": "d34", "name": "Череп-медальон", "img": "assets/decor/4_Skull Medallion.png" },
    {"id": "d35", "name": "Сокровище и ключ", "img": "assets/decor/4_Treasure and Key.png" },
    {"id": "d36", "name": "Посох волшебника", "img": "assets/decor/4_Wizard's Staff.png" },
    {"id": "d37", "name": "Улыбка дракона", "img": "assets/decor/5_Dragon's Smile.png" },
    {"id": "d38", "name": "Веерный взмах", "img": "assets/decor/5_Fan Fluorish.png" },
    {"id": "d39", "name": "Хлопушки", "img": "assets/decor/5_Firecrackers.png" },
    {"id": "d40", "name": "Пруд с кои", "img": "assets/decor/5_Koi Pond.png" },
    {"id": "d41", "name": "Счастливые конверты", "img": "assets/decor/5_Lucky Envelopes.png" },
    {"id": "d42", "name": "Лунные фонари", "img": "assets/decor/5_Lunar Lanterns.png" },
    {"id": "d43", "name": "Воздух", "img": "assets/decor/6_Air.png" },
    {"id": "d44", "name": "Баланс", "img": "assets/decor/6_Balance.png" },
    {"id": "d45", "name": "Земля", "img": "assets/decor/6_Earth.png" },
    {"id": "d46", "name": "Огонь", "img": "assets/decor/6_Fire.png" },
    {"id": "d47", "name": "Молния", "img": "assets/decor/6_Lightning.png" },
    {"id": "d48", "name": "Вода", "img": "assets/decor/6_Water.png" },
    {"id": "d49", "name": "Хромаволна", "img": "assets/decor/7_Chromawave.png" },
    {"id": "d50", "name": "Уютный кот", "img": "assets/decor/7_Cozy-Cat.png" },
    {"id": "d51", "name": "Уютные наушники", "img": "assets/decor/7_Cozy-Headphones.png" },
    {"id": "d52", "name": "Каракули", "img": "assets/decor/7_Doodling.png" },
    {"id": "d53", "name": "Оазис", "img": "assets/decor/7_Oasis.png" },
    {"id": "d54", "name": "Дождливое настроение", "img": "assets/decor/7_Rainy-Mood.png" },
    {"id": "d55", "name": "Намёк на гвоздику", "img": "assets/decor/8_a-hint-of-clove.png" },
    {"id": "d56", "name": "Буря клинков", "img": "assets/decor/8_blade-storm.png" },
    {"id": "d57", "name": "Фраг наружу", "img": "assets/decor/8_frag-out.png" },
    {"id": "d58", "name": "Капюшон омена", "img": "assets/decor/8_omens-cowl.png" },
    {"id": "d59", "name": "Взгляд Рейны", "img": "assets/decor/8_reynas-leer.png" },
    {"id": "d60", "name": "Бабочки", "img": "assets/decor/9_butterflies.png" },
    {"id": "d61", "name": "Дуэт одуванчиков", "img": "assets/decor/9_dandelion-duo.png" },
    {"id": "d62", "name": "Медовый цветок", "img": "assets/decor/9_honeyblossom.png" },
    {"id": "d63", "name": "Обними радугу", "img": "assets/decor/9_hug-the-rainbow.png" },
    {"id": "d64", "name": "Клубничная лоза", "img": "assets/decor/9_strawberry-vine.png" },
    {"id": "d65", "name": "Набор лепестков", "img": "assets/decor/9_the-petal-pack.png" },
]
FRAME_BY_ID = {f["id"]: f for f in FRAMES}
DECOR_IDS = {d["id"] for d in DECOR}
DEFAULT_FRAME = "aurora"

profiles = {}
matches = {}
history = []
queues = {"normal": [], "qual": [], "pro": []}
admin_log_items = []
helper_chat = []
ARCHIVE_DIR = os.path.join(DATA_DIR, "archive")
os.makedirs(ARCHIVE_DIR, exist_ok=True)
REPORT_DIR = os.path.join(DATA_DIR, "reports")
os.makedirs(REPORT_DIR, exist_ok=True)
DEMO_DIR = os.path.join(DATA_DIR, "demos")
os.makedirs(DEMO_DIR, exist_ok=True)
DEMO_FILE = os.path.join(DATA_DIR, "demos.json")
demos = []
REPORT_FILE = os.path.join(DATA_DIR, "reports.json")
reports = []
LOG_ARCHIVE_AFTER = 2 * 60 * 60   # лог старше 2 часов уходит в архив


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
        history.clear()
        history.extend(data.get("history") or [])
        helper_chat.clear()
        helper_chat.extend(data.get("helper_chat") or [])
        reports.clear()
        reports.extend(data.get("reports") or _read_json(REPORT_FILE, []) or [])


def save_state():
    with flare_lock:
        payload = {
            "profiles": {k: dict(v) for k, v in profiles.items()},
            "matches": dict(matches),
            "queues": {k: list(v) for k, v in queues.items()},
            "log": list(admin_log_items[-300:]),
            "history": list(history[-200:]),
            "helper_chat": list(helper_chat[-200:]),
            "reports": list(reports[-500:]),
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
def admin_log(text, tg=False):
    """Пишет событие в журнал. В бота — только важное (tg=True)."""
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
                "nick": "",
                "game_id": "",
                "registered": False,
                "reg_method": "",
                "reg_at": 0,
                "nick_changed": 0,
                "helper": uid == str(getattr(core, "ADMIN_ID", "")),
                "elo": 1000,
                "games": 0,
                "calib": 0,
                "wins": 0,
                "losses": 0,
                "avatar": 0,
                "avatar_url": "",
                "frame": DEFAULT_FRAME,
                "decor": "",
                "owned_decors": [],
                "premium_until": 0,
                "notifs": [],
                "seen_ts": 0,
                "created": time.time(),
            }
            profiles[uid] = prof
        elif name:
            prof["name"] = str(name)[:40]
        prof.setdefault("frame", DEFAULT_FRAME)
        prof.setdefault("owned_decors", [])
        return prof


def premium_active(prof):
    return bool(prof) and float(prof.get("premium_until") or 0) > time.time()


def active_punishment(prof, key):
    """Активный бан или мут: None, если срока нет или срок истёк."""
    item = (prof or {}).get(key) or {}
    if not item:
        return None
    until = float(item.get("until") or 0)
    if until and until < time.time():
        return None
    return item


def push_notif(user_id, text, match_id=None, kind="info", map_name="", tg=True):
    uid = str(user_id or "").strip()
    if not uid:
        return
    prof = get_profile(uid)
    with flare_lock:
        item = {"ts": time.time(), "text": str(text)[:400], "kind": kind}
        if match_id:
            item["match_id"] = str(match_id)
        if map_name:
            item["map"] = str(map_name)
        prof.setdefault("notifs", []).append(item)
        prof["notifs"] = prof["notifs"][-30:]
    save_profiles()
    if not tg:
        return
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
    frame = prof.get("frame") or DEFAULT_FRAME
    if frame not in FRAME_BY_ID:
        frame = DEFAULT_FRAME
    notifs = list(prof.get("notifs") or [])[-10:]
    seen = float(prof.get("seen_ts") or 0)
    unread = sum(1 for n in notifs if float(n.get("ts") or 0) > seen)
    nick = prof.get("nick") or prof.get("name") or "Игрок"
    return {
        "id": prof.get("id"),
        "name": nick,
        "nick": nick,
        "game_id": prof.get("game_id") or "",
        "registered": bool(prof.get("registered")),
        "reg_method": prof.get("reg_method") or "",
        "nick_changed": int(prof.get("nick_changed") or 0),
        "helper": bool(prof.get("helper")),
        "avatar_url": prof.get("avatar_url") or "",
        "unread": unread,
        "username": prof.get("username") or "",
        "elo": int(prof.get("elo") or 1000),
        "level": level_for(prof.get("elo")),
        "games": int(prof.get("games") or 0),
        "calib": int(prof.get("calib") or 0),
        "wins": int(prof.get("wins") or 0),
        "losses": int(prof.get("losses") or 0),
        "avatar": int(prof.get("avatar") or 0),
        "frame": frame,
        "decor": prof.get("decor") if premium else "",
        "premium": premium,
        "premium_until": int(prof.get("premium_until") or 0),
        "notifs": notifs,
        "frames": FRAMES,
        "decorations": DECOR,
        "ban": active_punishment(prof, "ban"),
        "mute": active_punishment(prof, "mute"),
        "owned_decors": list(prof.get("owned_decors") or []),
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
        "avatar_url": prof.get("avatar_url") or "",
        "frame": prof.get("frame") if premium_active(prof) else DEFAULT_FRAME,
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
        "side_votes": {},
        "side_deadline": 0,
        "bot_at": {},
        "helper_in": "",
        "rounds_a": 0,
        "rounds_b": 0,
        "player_results": {},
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
            push_notif(p["id"], "Матч найден! Подтвердите участие в приложении.",
                       match_id=match.get("id"), kind="match")
    return match


def resolve_side_votes(match):
    if not match or match.get("side"):
        return
    if not match.get("map"):
        return
    votes = match.get("side_votes") or {}
    deadline = match.get("side_deadline") or 0
    all_voted = len(votes) >= len(match.get("players") or [])
    if not all_voted and (not deadline or time.time() < deadline):
        return
    # подсчёт
    cnt = {"CT": 0, "T": 0}
    for v in votes.values():
        if v in cnt:
            cnt[v] += 1
    if cnt["CT"] >= cnt["T"]:
        match["side"] = "CT"
    else:
        match["side"] = "T"
    if match.get("map") and match.get("side"):
        match["phase"] = "room"
        match["phase_at"] = time.time()
    save_matches()


def find_match_of(user_id):
    uid = str(user_id or "")
    with flare_lock:
        for match in matches.values():
            if match.get("phase") == "done":
                continue
            if any(str(p.get("id")) == uid for p in match["players"]):
                resolve_side_votes(match)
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
        "helper_in": match.get("helper_in") or "",
        "rounds_a": int(match.get("rounds_a") or 0),
        "rounds_b": int(match.get("rounds_b") or 0),
        "map_picker": match.get("map_picker"),
        "side_picker": match.get("side_picker"),
        "side_votes": match.get("side_votes") or {},
        "side_deadline": match.get("side_deadline") or 0,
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
                "avatar_url": p.get("avatar_url") or "",
                "frame": p.get("frame") or DEFAULT_FRAME,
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
        "results": [{"id": r.get("id"), "result": r.get("result"), "shot": r.get("shot")} for r in results],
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
        + "\nСкриншоты: " + str(sum(1 for r in match.get('results', []) if r.get('shot'))),
        tg=True,
    )
    for p in match["players"]:
        if not p.get("is_bot"):
            push_notif(p["id"], "Хелпер проверяет ваш матч. Ожидайте решения.",
                       match_id=match.get("id"), kind="helper", tg=False)


def cancel_match(match, reason, by="Хелпер"):
    """Матч отменён: эло не меняется ни у кого."""
    if match.get("phase") == "done":
        return
    match["phase"] = "done"
    match["winner"] = "cancel"
    match["phase_at"] = time.time()
    match["cancel_reason"] = str(reason or "Матч отменён")[:200]
    match["helper"] = match.get("helper") or ""
    match["rounds_a"] = 0
    match["rounds_b"] = 0
    history.append(history_entry(match, "cancel", f"отмена: {reason}"))
    if len(history) > 300:
        del history[:100]
    save_matches()
    text = f"Матч отменён. Причина: {match['cancel_reason']}\n+0 эло."
    for p in match["players"]:
        if p.get("is_bot"):
            continue
        push_notif(p["id"], text, match_id=match.get("id"), kind="match", map_name=match.get("map") or "")
    admin_log(f"⛔ Матч {match['id']} отменён ({by}): {reason}", tg=True)


def finish_match(match, winner, source="решение админа", helper_name="", winning_side=None):
    if match.get("phase") == "done":
        return
    match["phase"] = "done"
    match["winner"] = winner
    match["phase_at"] = time.time()
    match["helper"] = helper_name or match.get("helper") or ""
    # счёт раундов: победившая сторона берёт 13, вторая — случайно меньше
    match["rounds_a"] = 13 if winner == "win" else random.choice([3, 4, 5, 6, 7, 8, 9, 10, 11])
    match["rounds_b"] = random.choice([3, 4, 5, 6, 7, 8, 9, 10, 11]) if winner == "win" else 13
    match["player_results"] = {
        str(r.get("id")): r.get("result") for r in match.get("results") or []
    }
    history.append(history_entry(match, winner, source))
    if len(history) > 300:
        del history[:100]
    for index, p in enumerate(match["players"]):
        if p.get("is_bot"):
            continue
        prof = get_profile(p.get("id"))
        if not prof:
            continue
        my_side = "a" if index < 5 else "b"
        if winning_side in ("a", "b"):
            won = my_side == winning_side
        else:
            won = winner == "win"
        delta = 25 if won else -25
        with flare_lock:
            prof["elo"] = max(100, int(prof.get("elo") or 1000) + delta)
            prof["games"] = int(prof.get("games") or 0) + 1
            prof["calib"] = min(10, int(prof.get("calib") or 0) + 1)
            if won:
                prof["wins"] = int(prof.get("wins") or 0) + 1
            else:
                prof["losses"] = int(prof.get("losses") or 0) + 1
        save_profiles()
    save_matches()
    admin_log(
        f"🏁 Матч {match['id']} завершён: {'победа' if winner == 'win' else 'поражение'} "
        f"стороны игрока? Источник: {source}. Карта: {match.get('map') or '—'}.",
        tg=True,
    )
    for index, p in enumerate(match["players"]):
        if p.get("is_bot"):
            continue
        my_side = "a" if index < 5 else "b"
        won = (my_side == winning_side) if winning_side in ("a", "b") else (winner == "win")
        push_notif(
            p["id"],
            ("Матч засчитан: победа. +25 эло." if won else "Матч засчитан: поражение. -25 эло.")
            + f"\nИсточник: {source}. Карта {match.get('map') or '—'}, "
            f"счёт {match.get('rounds_a')}:{match.get('rounds_b')}.",
            match_id=match.get("id"),
            kind="match",
            map_name=match.get("map") or "",
        )


def history_entry(match, winner, source=""):
    """Снимок матча для истории: его открывает игрок или хелпер по клику."""
    results = {str(r.get("id")): r.get("result") for r in match.get("results") or []}
    return {
        "id": match["id"],
        "league": match.get("league"),
        "map": match.get("map") or "—",
        "side": match.get("side") or "—",
        "code": match.get("code") or "",
        "winner": winner,
        "rounds_a": int(match.get("rounds_a") or 0),
        "rounds_b": int(match.get("rounds_b") or 0),
        "created": match.get("created") or 0,
        "finished": time.time(),
        "source": source,
        "helper": match.get("helper_in") or match.get("helper") or "",
        "cancel_reason": match.get("cancel_reason") or "",
        "players": [
            {
                "id": p.get("id"),
                "name": p.get("name"),
                "level": p.get("level") or 1,
                "elo": p.get("elo") or 1000,
                "avatar": p.get("avatar") or 0,
                "avatar_url": p.get("avatar_url") or "",
                "frame": p.get("frame") or DEFAULT_FRAME,
                "decor": p.get("decor") or "",
                "side": "a" if i < 5 else "b",
                "is_bot": bool(p.get("is_bot")),
                "confirmed": bool(p.get("confirmed")),
                "result": results.get(str(p.get("id"))) or "",
                "shot": bool(results.get(str(p.get("id")))),
            }
            for i, p in enumerate(match.get("players") or [])
        ],
    }


def archive_old_logs():
    """Лог старше двух часов складываем в архив на диске."""
    cutoff = time.time() - LOG_ARCHIVE_AFTER
    with flare_lock:
        old = [x for x in admin_log_items if float(x.get("ts") or 0) < cutoff]
        if not old:
            return
        admin_log_items[:] = [x for x in admin_log_items if float(x.get("ts") or 0) >= cutoff]
    day = time.strftime("%Y-%m-%d", time.gmtime(old[0].get("ts") or time.time()))
    path = os.path.join(ARCHIVE_DIR, f"logs-{day}.json")
    saved = _read_json(path, [])
    if not isinstance(saved, list):
        saved = []
    saved.extend(old)
    _write_json(path, saved[-5000:])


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
            try:
                archive_old_logs()
            except Exception:  # noqa: BLE001
                pass
            time.sleep(1.0)

    threading.Thread(target=loop, daemon=True).start()


# ------------------------------------------------------------------ API
@flare_bp.route("/api/profile", methods=["GET", "POST"])
def api_profile():
    if request.method == "POST":
        data = request.get_json(force=True, silent=True) or {}
        uid = resolve_uid(data)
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

    uid = resolve_uid()
    if not uid:
        return jsonify({"ok": False, "error": "no_user_id"}), 400
    prof = get_profile(uid)
    return jsonify({"ok": True, "profile": profile_public(prof)})


@flare_bp.route("/api/profile/reset-notifications", methods=["POST"])
def api_profile_reset_notifs():
    data = request.get_json(force=True, silent=True) or {}
    prof = get_profile(resolve_uid(data))
    if not prof:
        return jsonify({"ok": False}), 400
    with flare_lock:
        prof["notifs"] = []
    save_profiles()
    return jsonify({"ok": True})


@flare_bp.route("/api/match/state", methods=["GET"])
def api_match_state():
    uid = resolve_uid()
    league = request.args.get("league") or "normal"
    return jsonify({"ok": True, **state_for(uid, league)})


@flare_bp.route("/api/match/join", methods=["POST"])
def api_match_join():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "").strip()
    if not uid:
        return jsonify({"ok": False, "error": "no_user_id"}), 400
    league = data.get("league") if data.get("league") in queues else "normal"
    prof = get_profile(uid, data.get("name"))
    prof["username"] = str(data.get("username") or prof.get("username") or "")[:40]
    ban = active_punishment(prof, "ban")
    if ban:
        return jsonify({"ok": False, "error": "banned", "ban": ban}), 403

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
    uid = str(resolve_uid(data) or "")
    with flare_lock:
        for name, queue in queues.items():
            queues[name] = [q for q in queue if str(q["id"]) != uid]
    return jsonify({"ok": True})


@flare_bp.route("/api/match/confirm", methods=["POST"])
def api_match_confirm():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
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
    uid = str(resolve_uid(data) or "")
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
            if not match.get("side_deadline"):
                match["side_deadline"] = time.time() + 30
    elif kind == "side":
        if value in SIDES:
            match.setdefault("side_votes", {})[uid] = value
            # старт таймера при первом голосе
            if not match.get("side_deadline"):
                match["side_deadline"] = time.time() + 30
            resolve_side_votes(match)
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
    uid = str(resolve_uid(data) or "")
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
            push_notif(p["id"], f"Код комнаты: {code}. Заходите в игру!",
                       match_id=match.get("id"), kind="match", tg=False)
    admin_log(f"Матч {match['id']}: хост {player_of(match, uid)['name']} создал комнату {code}.")
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/start", methods=["POST"])
def api_match_start():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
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
            push_notif(p["id"], f"Матч начался! Карта {match.get('map')}, комната {match.get('code')}.",
                       match_id=match.get("id"), kind="match")
    admin_log(f"Матч {match['id']} начался: карта {match.get('map')}, комната {match.get('code')}.")
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/result", methods=["POST"])
def api_match_result():
    is_multipart = request.content_type and "multipart/form-data" in request.content_type
    data = request.form.to_dict() if is_multipart else (request.get_json(force=True, silent=True) or {})
    uid = str(resolve_uid(data) or "")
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
    uid = str(resolve_uid(data) or "")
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
    uid = str(resolve_uid() or "")
    if uid != str(core.ADMIN_ID):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    with flare_lock:
        items = sorted(matches.values(), key=lambda m: m.get("created") or 0, reverse=True)[:20]
        payload = [public_match(m, uid) for m in items]
    return jsonify({"ok": True, "matches": payload, "log": list(admin_log_items[-40:])})


@flare_bp.route("/api/match/helper", methods=["POST"])
def api_match_helper():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    match = matches.get(str(data.get("match_id") or ""))
    if not match:
        return jsonify({"ok": False, "error": "no_match"}), 404
    prof = profiles.get(uid) or {}
    helper = str(data.get("helper") or prof.get("nick") or prof.get("name") or "Хелпер")
    action = str(data.get("action") or "")
    if action == "cancel":
        cancel_match(match, str(data.get("reason") or "Матч отменён хелпером"), by=f"Хелпер — {helper}")
        return jsonify({"ok": True, "match": public_match(match, uid)})
    if action == "finish":
        side = str(data.get("result") or "")
        if side in ("a", "b"):
            finish_match(match, "win", "решение хелпера", helper_name=f"Хелпер — {helper}", winning_side=side)
        else:
            finish_match(match, "win" if side == "win" else "lose",
                         "проверка хелпера", helper_name=f"Хелпер — {helper}")
        return jsonify({"ok": True, "match": public_match(match, uid)})
    match["phase"] = "helper"
    match["phase_at"] = time.time()
    match["helper"] = f"Хелпер — {helper}, проверяет ваш матч, ожидайте."
    save_matches()
    for p in match["players"]:
        if not p.get("is_bot"):
            push_notif(p["id"], match["helper"], match_id=match.get("id"), kind="helper", tg=False)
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
    if str(resolve_uid(data)) != str(core.ADMIN_ID):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    target = str(data.get("target_id") or "").strip()
    if not target:
        return jsonify({"ok": False, "error": "no_target"}), 400
    days = int(data.get("days") or 30)
    prof = grant_premium(target, days)
    return jsonify({"ok": True, "profile": profile_public(prof) if prof else None})


@flare_bp.route("/api/admin/logs", methods=["GET"])
def api_admin_logs():
    uid = str(resolve_uid() or "")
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


# ------------------------------------------------------- регистрация в боте
def bot_registered(uid):
    prof = profiles.get(str(uid or ""))
    return bool(prof and prof.get("registered"))


def _bot_send(chat_id, text, keyboard=None):
    payload = {"chat_id": chat_id, "text": text, "disable_web_page_preview": True}
    if keyboard:
        payload["reply_markup"] = keyboard
    threading.Thread(target=core.tg_call, args=("sendMessage", payload), daemon=True).start()


def _app_button():
    url = getattr(core, "WEBAPP_URL", "https://xeroox0215-ctrl.github.io/myshop/")
    return {"inline_keyboard": [[{"text": "🚀 Перейти на FACEIT", "web_app": {"url": url}}]]}


def bot_registration_text(uid):
    """Первый шаг: без регистрации играть нельзя."""
    prof = get_profile(uid)
    with flare_lock:
        prof["tg_step"] = "nick"
    save_profiles()
    return (
        "Привет! Это Flare Faceit — твой FACEIT в Telegram.\n\n"
        "Чтобы зайти и играть, нужно зарегистрироваться.\n\n"
        "Шаг 1. Введите ник в игре (сообщением)."
    )


def handle_bot_registration(uid, chat_id, text):
    """Диалог регистрации в боте. True — сообщение обработано."""
    if not uid or not chat_id:
        return False
    prof = get_profile(uid)
    step = str(prof.get("tg_step") or "")
    text = (text or "").strip()
    if prof.get("registered"):
        return False
    if not step:
        _bot_send(chat_id, bot_registration_text(uid), _app_button())
        return True
    if step == "nick":
        if len(text) < 2:
            _bot_send(chat_id, "Ник слишком короткий. Напиши ник в игре ещё раз.")
            return True
        with flare_lock:
            prof["reg_nick"] = text[:20]
            prof["tg_step"] = "game_id"
        save_profiles()
        admin_log(f"Регистрация: {text[:20]} (ID {uid}) ввёл ник в боте.", tg=False)
        _bot_send(chat_id, "Шаг 2. Введите ID в игре (например 76561198000000000 или ник в FACEIT).")
        return True
    if step == "game_id":
        if len(text) < 2:
            _bot_send(chat_id, "ID слишком короткий. Напиши ещё раз.")
            return True
        with flare_lock:
            prof["reg_game_id"] = text[:40]
            prof["tg_step"] = "method"
        save_profiles()
        _bot_send(
            chat_id,
            "Шаг 3. Как пришлём код? Нажми кнопку ниже.",
            {"inline_keyboard": [[
                {"text": "G Google", "callback_data": "reg:google"},
                {"text": "Telegram", "callback_data": "reg:telegram"},
            ]]},
        )
        return True
    if step == "code":
        code = str(prof.get("reg_code") or "")
        age = time.time() - float(prof.get("reg_code_ts") or 0)
        if text == code and age <= 10 * 60:
            ok = _finish_registration(prof)
            _bot_send(
                chat_id,
                f"✅ Готово, {prof.get('nick')}! Ты зарегистрирован.\n"
                "Открой приложение и начинай играть.",
                _app_button(),
            )
            return True
        _bot_send(chat_id, "Код неверный или истёк. Нажми кнопку ниже, чтобы получить новый.", {
            "inline_keyboard": [[{"text": "Прислать код", "callback_data": "reg:telegram"}]]
        })
        return True
    _bot_send(chat_id, bot_registration_text(uid), _app_button())
    return True


def _finish_registration(prof):
    with flare_lock:
        prof["registered"] = True
        prof["nick"] = prof.get("reg_nick") or prof.get("nick") or "Игрок"
        prof["name"] = prof["nick"]
        prof["game_id"] = prof.get("reg_game_id") or ""
        prof["reg_at"] = time.time()
        prof["reg_code"] = ""
        prof["tg_step"] = "done"
    save_profiles()
    admin_log(
        f"✅ Зарегистрирован игрок {prof.get('nick')} (ID {prof.get('id')}, игра {prof.get('game_id')}, "
        f"способ {prof.get('reg_method') or 'telegram'})."
    )
    return True


def handle_bot_reg_callback(uid, chat_id, data):
    if not uid or not chat_id:
        return False
    prof = get_profile(uid)
    if prof.get("registered"):
        return False
    method = "google" if data.endswith("google") else "telegram"
    code = f"{random.randint(0, 999999):06d}"
    with flare_lock:
        prof["reg_code"] = code
        prof["reg_code_ts"] = time.time()
        prof["reg_method"] = method
        prof["tg_step"] = "code"
    save_profiles()
    _bot_send(
        chat_id,
        f"Код подтверждения: {code}\nОтправь его сюда. Код живёт 10 минут.",
    )
    admin_log(f"Регистрация: {prof.get('reg_nick') or prof.get('nick')} запросил код через {method}.", tg=False)
    return True


# ------------------------------------------------------- живое соединение
def is_helper(uid):
    uid = str(uid or "")
    if not uid:
        return False
    if uid == str(getattr(core, "ADMIN_ID", "")):
        return True
    prof = profiles.get(uid) or {}
    return bool(prof.get("helper"))


@flare_bp.route("/api/keepalive", methods=["GET"])
def api_keepalive():
    """Клиент стучит сюда, чтобы Render не засыпал."""
    return jsonify({"ok": True, "ts": time.time(), "tick": tick_status.get("ts", 0)})


# ------------------------------------------------------- регистрация
@flare_bp.route("/api/register/start", methods=["POST"])
def api_register_start():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "").strip()
    nick = str(data.get("nick") or "").strip()[:20]
    game_id = str(data.get("game_id") or "").strip()[:40]
    method = "google" if str(data.get("method")) == "google" else "telegram"
    if not uid:
        return jsonify({"ok": False, "error": "no_user_id"}), 400
    if len(nick) < 2:
        return jsonify({"ok": False, "error": "bad_nick"}), 400
    if len(game_id) < 2:
        return jsonify({"ok": False, "error": "bad_game_id"}), 400
    prof = get_profile(uid, nick)
    if prof.get("registered"):
        return jsonify({"ok": True, "profile": profile_public(prof), "already": True})
    code = f"{random.randint(0, 999999):06d}"
    with flare_lock:
        prof["reg_code"] = code
        prof["reg_code_ts"] = time.time()
        prof["reg_nick"] = nick
        prof["reg_game_id"] = game_id
        prof["reg_method"] = method
    save_profiles()
    threading.Thread(
        target=core.tg_call,
        args=("sendMessage", {
            "chat_id": uid,
            "text": (
                "🎮 Регистрация в Flare Faceit\n\n"
                f"Ник: {nick}\nID в игре: {game_id}\n\n"
                f"Код подтверждения: {code}\n"
                "Введите его в мини-аппе. Код живёт 10 минут."
            ),
            "disable_web_page_preview": True,
        }),
        daemon=True,
    ).start()
    admin_log(f"Регистрация: {nick} (ID {uid}, игра {game_id}) запросил код через {method}.", tg=False)
    return jsonify({"ok": True, "sent": True, "method": method, "code": code})


@flare_bp.route("/api/register/verify", methods=["POST"])
def api_register_verify():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "").strip()
    code = str(data.get("code") or "").strip()
    prof = get_profile(uid)
    if not prof:
        return jsonify({"ok": False, "error": "no_profile"}), 400
    want = str(prof.get("reg_code") or "")
    age = time.time() - float(prof.get("reg_code_ts") or 0)
    if not want or code != want:
        return jsonify({"ok": False, "error": "bad_code"}), 400
    if age > 10 * 60:
        return jsonify({"ok": False, "error": "code_expired"}), 400
    with flare_lock:
        prof["registered"] = True
        prof["nick"] = prof.get("reg_nick") or prof.get("nick") or "Игрок"
        prof["name"] = prof["nick"]
        prof["game_id"] = prof.get("reg_game_id") or prof.get("game_id") or ""
        prof["reg_method"] = prof.get("reg_method") or "telegram"
        prof["reg_at"] = time.time()
        prof["reg_code"] = ""
    save_profiles()
    admin_log(
        f"✅ Зарегистрирован игрок {prof.get('nick')} (ID {uid}, игра {prof.get('game_id')}, "
        f"способ {prof.get('reg_method')})."
    )
    push_notif(uid, f"Регистрация завершена. Добро пожаловать, {prof.get('nick')}!")
    return jsonify({"ok": True, "profile": profile_public(prof)})


# ------------------------------------------------------- профиль: ник и уведомления
@flare_bp.route("/api/profile/nickname", methods=["POST"])
def api_profile_nickname():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "").strip()
    nick = str(data.get("nick") or "").strip()[:20]
    prof = get_profile(uid)
    if not prof:
        return jsonify({"ok": False, "error": "no_profile"}), 400
    if len(nick) < 2:
        return jsonify({"ok": False, "error": "bad_nick"}), 400
    if int(prof.get("nick_changed") or 0) >= 1:
        return jsonify({"ok": False, "error": "nick_once"}), 403
    old = prof.get("nick") or prof.get("name")
    with flare_lock:
        prof["nick"] = nick
        prof["name"] = nick
        prof["nick_changed"] = 1
    save_profiles()
    admin_log(f"Игрок {old} (ID {uid}) сменил ник на {nick} (один раз).")
    push_notif(uid, f"Ник изменён на {nick}. Следующая смена — через поддержку.")
    return jsonify({"ok": True, "profile": profile_public(prof)})


@flare_bp.route("/api/profile/seen-notifications", methods=["POST"])
def api_profile_seen():
    data = request.get_json(force=True, silent=True) or {}
    prof = get_profile(resolve_uid(data))
    if not prof:
        return jsonify({"ok": False}), 400
    with flare_lock:
        prof["seen_ts"] = time.time()
    save_profiles()
    return jsonify({"ok": True})


@flare_bp.route("/api/avatar/<name>")
def api_avatar_file(name):
    return send_from_directory(os.path.join(DATA_DIR, "avatars"), name)


@flare_bp.route("/api/profile/avatar", methods=["POST"])
def api_profile_avatar():
    """Анимированный аватар (GIF/WebP) — только с премиумом."""
    uid = str(resolve_uid(data) or "")
    prof = get_profile(uid)
    if not prof:
        return jsonify({"ok": False, "error": "no_profile"}), 400
    if not premium_active(prof):
        return jsonify({"ok": False, "error": "premium_only"}), 403
    file = request.files.get("avatar")
    if not file or not file.filename:
        return jsonify({"ok": False, "error": "no_file"}), 400
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in (".gif", ".png", ".jpg", ".jpeg", ".webp", ".mp4", ".webm", ".mov"):
        return jsonify({"ok": False, "error": "bad_type"}), 400
    blob = file.read()
    if len(blob) > 10 * 1024 * 1024:
        return jsonify({"ok": False, "error": "too_big"}), 413
    file.stream.seek(0)
    folder = os.path.join(DATA_DIR, "avatars")
    os.makedirs(folder, exist_ok=True)
    name = f"{uid}-{uuid.uuid4().hex[:8]}{ext}"
    file.save(os.path.join(folder, name))
    with flare_lock:
        prof["avatar_url"] = "/api/avatar/" + name
    save_profiles()
    admin_log(f"Игрок {prof.get('nick') or prof.get('name')} поставил анимированный аватар.", tg=False)
    return jsonify({"ok": True, "profile": profile_public(prof)})


# ------------------------------------------------------- история и карточка матча
@flare_bp.route("/api/matches/history", methods=["GET"])
def api_matches_history():
    uid = str(resolve_uid() or "")
    helper = is_helper(uid)
    items = []
    for entry in reversed(history[-200:]):
        if helper or any(str(p.get("id")) == uid for p in entry.get("players") or []):
            items.append(entry)
    return jsonify({"ok": True, "history": items[:50], "all": helper})


@flare_bp.route("/api/match/info", methods=["GET"])
def api_match_info():
    mid = str(request.args.get("match_id") or "")
    uid = str(resolve_uid() or "")
    with flare_lock:
        live = matches.get(mid)
    if live and live.get("phase") != "done":
        return jsonify({"ok": True, "match": public_match(live, uid), "live": True})
    for entry in reversed(history):
        if str(entry.get("id")) == mid:
            return jsonify({"ok": True, "match": entry, "live": False})
    if live:
        return jsonify({"ok": True, "match": public_match(live, uid), "live": False})
    return jsonify({"ok": False, "error": "no_match"}), 404


@flare_bp.route("/api/player/stats", methods=["GET"])
def api_player_stats():
    """KD и статистика по картам для игрока из истории матчей."""
    uid = str(resolve_uid() or "")
    if not uid:
        return jsonify({"ok": False, "error": "no_user_id"}), 400
    prof = get_profile(uid)
    wins = int(prof.get("wins") or 0)
    losses = int(prof.get("losses") or 0)
    games = int(prof.get("games") or 0)
    kd = (wins / losses) if losses else float(wins)
    # per-map stats
    by_map = {}
    for entry in history:
        players = entry.get("players") or []
        me = None
        for p in players:
            if str(p.get("id")) == uid:
                me = p
                break
        if not me:
            continue
        mname = entry.get("map") or "—"
        side = me.get("side") or ("a" if players.index(me) < 5 else "b")
        winner = entry.get("winner") or ""
        won = (side == "a" and winner == "win") or (side == "b" and winner == "lose")
        if winner == "cancel":
            won = None
        rec = by_map.setdefault(mname, {"map": mname, "games": 0, "wins": 0, "losses": 0})
        rec["games"] += 1
        if won is True:
            rec["wins"] += 1
        elif won is False:
            rec["losses"] += 1
    maps_list = sorted(by_map.values(), key=lambda x: x["games"], reverse=True)
    return jsonify({
        "ok": True,
        "uid": uid,
        "wins": wins,
        "losses": losses,
        "games": games,
        "kd": round(kd, 2),
        "calib": int(prof.get("calib") or 0),
        "maps": maps_list,
    })


# ------------------------------------------------------- хелперы
@flare_bp.route("/api/helper/state", methods=["GET"])
def api_helper_state():
    uid = str(resolve_uid() or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    with flare_lock:
        chat = list(helper_chat[-60:])
        log = list(admin_log_items[-60:])
        live = [public_match(m, uid) for m in matches.values() if m.get("phase") != "done"]
    return jsonify({"ok": True, "chat": chat, "log": log, "matches": live})


@flare_bp.route("/api/helper/chat", methods=["POST"])
def api_helper_chat_send():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    text = str(data.get("text") or "").strip()[:400]
    if not text:
        return jsonify({"ok": False, "error": "empty"}), 400
    prof = profiles.get(uid) or {}
    with flare_lock:
        helper_chat.append({
            "ts": time.time(),
            "user_id": uid,
            "name": prof.get("nick") or prof.get("name") or "Хелпер",
            "text": text,
        })
        del helper_chat[:-200]
    return jsonify({"ok": True, "chat": list(helper_chat[-60:])})


@flare_bp.route("/api/helper/grant", methods=["POST"])
def api_helper_grant():
    data = request.get_json(force=True, silent=True) or {}
    if str(resolve_uid(data)) != str(core.ADMIN_ID):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    target = str(data.get("target_id") or "").strip()
    prof = get_profile(target)
    if not prof:
        return jsonify({"ok": False, "error": "no_profile"}), 400
    with flare_lock:
        prof["helper"] = not bool(prof.get("helper"))
        state = bool(prof["helper"])
    save_profiles()
    admin_log(f"Хелпер {'выдан' if state else 'снят'}: {prof.get('nick') or prof.get('name')} (ID {target}).")
    push_notif(target, "Тебе выдан доступ хелпера." if state else "Доступ хелпера снят.")
    return jsonify({"ok": True, "helper": state})


@flare_bp.route("/api/match/intervene", methods=["POST"])
def api_match_intervene():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    match = matches.get(str(data.get("match_id") or ""))
    if not match:
        return jsonify({"ok": False, "error": "no_match"}), 404
    prof = profiles.get(uid) or {}
    name = prof.get("nick") or prof.get("name") or "Хелпер"
    match["helper_in"] = name
    match["helper"] = f"Хелпер {name} зашёл к вам и проверяет ваш матч."
    save_matches()
    for p in match["players"]:
        if not p.get("is_bot"):
            push_notif(p["id"], f"🛡 Хелпер {name} зашёл к вам и проверяет ваш матч. Не выходите из игры.",
                       match_id=match.get("id"), kind="helper", tg=False)
    admin_log(f"Хелпер {name} вмешался в матч {match.get('id')}.")
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/reopen", methods=["POST"])
def api_match_reopen():
    """Хелпер переоткрывает завершённый матч для изменения итога."""
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    match = matches.get(str(data.get("match_id") or ""))
    if not match:
        return jsonify({"ok": False, "error": "no_match"}), 404
    with flare_lock:
        if match.get("phase") != "done":
            return jsonify({"ok": True, "match": public_match(match, uid)})
        # откатываем эло по предыдущему итогу
        winner = match.get("winner")
        winning_side = None
        if winner == "win" and int(match.get("rounds_a") or 0) == 13:
            winning_side = "a"
        elif winner == "win" and int(match.get("rounds_b") or 0) == 13:
            winning_side = "b"
        elif winner == "lose" and int(match.get("rounds_b") or 0) == 13:
            winning_side = "b"
        elif winner == "lose" and int(match.get("rounds_a") or 0) == 13:
            winning_side = "a"
        if winner in ("win", "lose"):
            for index, p in enumerate(match["players"]):
                if p.get("is_bot"):
                    continue
                prof = profiles.get(str(p.get("id")))
                if not prof:
                    continue
                my_side = "a" if index < 5 else "b"
                if winning_side in ("a", "b"):
                    won = my_side == winning_side
                else:
                    won = winner == "win"
                delta = 25 if won else -25
                # откат: обратный дельта
                prof["elo"] = max(100, int(prof.get("elo") or 1000) - delta)
                prof["games"] = max(0, int(prof.get("games") or 0) - 1)
                prof["calib"] = max(0, int(prof.get("calib") or 0) - 1)
                if won:
                    prof["wins"] = max(0, int(prof.get("wins") or 0) - 1)
                else:
                    prof["losses"] = max(0, int(prof.get("losses") or 0) - 1)
                save_profiles()
        match["phase"] = "helper"
        match["phase_at"] = time.time()
        match["winner"] = None
        match["rounds_a"] = 0
        match["rounds_b"] = 0
        prof = profiles.get(uid) or {}
        helper = prof.get("nick") or prof.get("name") or "Хелпер"
        match["helper"] = f"Хелпер — {helper}, проверяет ваш матч, ожидайте."
        save_matches()
    return jsonify({"ok": True, "match": public_match(match, uid)})


@flare_bp.route("/api/match/dodge", methods=["POST"])
def api_match_dodge():
    """Выйти из матча. Четыре выхода — матч отменяется для всех."""
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    with flare_lock:
        for name, queue in queues.items():
            queues[name] = [q for q in queue if str(q["id"]) != uid]
    match = matches.get(str(data.get("match_id") or "")) or find_match_of(uid)
    if not match:
        return jsonify({"ok": True, "cancelled": False, "dodged": 0})
    player = player_of(match, uid)
    if player:
        player["dodged"] = True
        player["confirmed"] = False
    dodged = sum(1 for p in match["players"] if p.get("dodged"))
    cancelled = False
    if dodged >= 4 and match.get("phase") != "done":
        cancel_match(match, f"Игру покинули {dodged} игрока", by="додж")
        cancelled = True
    else:
        save_matches()
        admin_log(f"Игрок {player.get('name') if player else uid} вышел из матча {match['id']} ({dodged}/4).", tg=False)
    return jsonify({"ok": True, "cancelled": cancelled, "dodged": dodged,
                    "match": public_match(match, uid)})


# ------------------------------------------------------- модерация и жалобы
@flare_bp.route("/api/mod/search", methods=["GET"])
def api_mod_search():
    uid = str(resolve_uid() or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    q = str(request.args.get("q") or "").strip().lower()
    if not q:
        return jsonify({"ok": True, "players": []})
    with flare_lock:
        found = [p for p in profiles.values()
                 if q in str(p.get("nick") or "").lower()
                 or q in str(p.get("name") or "").lower()
                 or q in str(p.get("game_id") or "").lower()
                 or q == str(p.get("id"))]
    found.sort(key=lambda p: int(p.get("elo") or 0), reverse=True)
    return jsonify({"ok": True, "players": [profile_public(p) for p in found[:25]]})


HOURS_DAY = 24 * 60 * 60


@flare_bp.route("/api/mod/bans", methods=["GET"])
def api_mod_bans():
    uid = str(resolve_uid() or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    with flare_lock:
        banned = []
        for p in profiles.values():
            b = p.get("ban")
            if b:
                banned.append({
                    "id": p.get("id"),
                    "name": p.get("nick") or p.get("name") or p.get("id"),
                    "elo": p.get("elo") or 1000,
                    "level": p.get("level") or 1,
                    "reason": b.get("reason") or "",
                    "by": b.get("by") or "",
                    "until": b.get("until") or 0,
                    "ts": b.get("ts") or 0,
                })
    banned.sort(key=lambda x: x.get("ts") or 0, reverse=True)
    return jsonify({"ok": True, "bans": banned})


@flare_bp.route("/api/mod/action", methods=["POST"])
def api_mod_action():
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    target = str(data.get("target_id") or "").strip()
    prof = get_profile(target)
    if not prof:
        return jsonify({"ok": False, "error": "no_profile"}), 404
    action = str(data.get("action") or "")
    if action == "check" and find_match_of(target):
        return jsonify({"ok": False, "error": "player_in_match"}), 409
    reason = str(data.get("reason") or "Нарушение правил")[:200]
    hours = int(data.get("hours") or 0)
    by = profiles.get(uid, {})
    by_name = by.get("nick") or by.get("name") or "Хелпер"
    until = time.time() + hours * HOURS_DAY if hours > 0 else 0
    with flare_lock:
        if action == "ban":
            prof["ban"] = {"until": until, "reason": reason, "by": by_name, "ts": time.time()}
            prof.pop("mute", None)
        elif action == "mute":
            prof["mute"] = {"until": until, "reason": reason, "by": by_name, "ts": time.time()}
        elif action == "unban":
            prof.pop("ban", None)
        elif action == "unmute":
            prof.pop("mute", None)
        elif action == "check":
            pass
        else:
            return jsonify({"ok": False, "error": "bad_action"}), 400
    save_profiles()
    term = f"до {time.strftime('%d.%m.%Y %H:%M', time.localtime(until))}" if until else "навсегда"
    if action == "ban":
        push_notif(target, f"Вы забанены. Причина: {reason}. Срок: {term}.", kind="mod")
    elif action == "mute":
        push_notif(target, f"Вам выдан мут. Причина: {reason}. Срок: {term}. В чатах писать нельзя, в поддержку можно.", kind="mod")
    elif action == "check":
        push_notif(target, "Вас вызвали на проверку читов. Откройте матч и ждите хелпера.", kind="mod")
    admin_log(f"Модерация: {by_name} -> {prof.get('nick') or prof.get('name')} (ID {target}): {action}, причина: {reason}, срок: {term}.", tg=action in ("ban", "check"))
    return jsonify({"ok": True, "profile": profile_public(prof)})


@flare_bp.route("/api/report", methods=["POST"])
def api_report():
    data = request.form.to_dict() if request.content_type and "multipart/form-data" in request.content_type else (request.get_json(force=True, silent=True) or {})
    uid = str(resolve_uid(data) or "")
    target = str(data.get("target_id") or "")
    reason = str(data.get("reason") or "")[:120]
    note = str(data.get("note") or "")[:600]
    if not uid or not target or not reason:
        return jsonify({"ok": False, "error": "bad_request"}), 400
    saved = ""
    file = request.files.get("evidence")
    if file and file.filename:
        ext = os.path.splitext(file.filename)[1].lower()
        if ext not in (".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".webm", ".mov"):
            return jsonify({"ok": False, "error": "bad_type"}), 400
        name = f"{uuid.uuid4().hex[:10]}{ext}"
        path = os.path.join(REPORT_DIR, name)
        file.save(path)
        if os.path.getsize(path) > 20 * 1024 * 1024:
            os.remove(path)
            return jsonify({"ok": False, "error": "too_big"}), 413
        saved = name
    if not saved:
        return jsonify({"ok": False, "error": "evidence_required"}), 400
    reporter = profiles.get(uid) or {}
    victim = get_profile(target) or {}
    reporter_name = reporter.get("nick") or reporter.get("name") or uid
    victim_name = victim.get("nick") or victim.get("name") or target
    item = {
        "id": uuid.uuid4().hex[:10],
        "ts": time.time(),
        "reporter_id": uid,
        "reporter": reporter_name,
        "target_id": target,
        "target": victim_name,
        "target_level": level_for((victim or {}).get("elo")),
        "target_elo": int((victim or {}).get("elo") or 1000),
        "reason": reason,
        "note": note,
        "file": saved,
        "status": "open",
        "closed_by": "",
        "close_reason": "",
        "closed_ts": 0,
    }
    with flare_lock:
        reports.append(item)
        del reports[:-500]
        helper_chat.append({
            "ts": time.time(),
            "user_id": "report",
            "name": "Жалобы",
            "text": f"🚩 Новая жалоба #{item['id']}: {reporter_name} → {victim_name}. Причина: {reason}.",
        })
        del helper_chat[:-200]
    _write_json(REPORT_FILE, reports[-500:])
    save_state()
    admin_log(
        f"🚩 Жалоба #{item['id']} от {reporter_name} "
        f"на {victim_name} (ID {target}).\n"
        f"Причина: {reason}.\nДоказательство: {saved}\nКомментарий: {note}",
        tg=True,
    )
    return jsonify({"ok": True, "file": saved, "report": item})


@flare_bp.route("/api/reports/file/<name>")
def api_report_file(name):
    return send_from_directory(REPORT_DIR, name)


@flare_bp.route("/api/match/screen/<name>")
def api_match_screen(name):
    return send_from_directory(SCREEN_DIR, name)


@flare_bp.route("/api/mod/reports", methods=["GET"])
def api_mod_reports():
    """Жалобы для хелперов: активные, закрытые и архив."""
    uid = str(resolve_uid() or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    status = str(request.args.get("status") or "open")
    with flare_lock:
        items = [dict(r) for r in reports if r.get("status") == status]
        counts = {s: sum(1 for r in reports if r.get("status") == s)
                  for s in ("open", "closed", "archived")}
    items.sort(key=lambda r: r.get("ts") or 0, reverse=True)
    return jsonify({"ok": True, "reports": items[:80], "counts": counts})


@flare_bp.route("/api/mod/reports/close", methods=["POST"])
def api_mod_reports_close():
    """Закрыть жалобу с причиной или убрать в архив. Жалоба не удаляется."""
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    action = str(data.get("action") or "close")
    if action not in ("close", "archive"):
        return jsonify({"ok": False, "error": "bad_action"}), 400
    rid = str(data.get("report_id") or "")
    reason = str(data.get("reason") or "").strip()[:400]
    prof = profiles.get(uid) or {}
    default_name = prof.get("nick") or prof.get("name") or "Хелпер"
    helper_name = str(data.get("helper_name") or "").strip()[:40] or default_name
    if action == "close" and not reason:
        return jsonify({"ok": False, "error": "reason_required"}), 400
    with flare_lock:
        item = next((r for r in reports if r.get("id") == rid), None)
        if not item:
            return jsonify({"ok": False, "error": "no_report"}), 404
        item["status"] = "closed" if action == "close" else "archived"
        item["closed_by"] = helper_name
        item["close_reason"] = reason
        item["closed_ts"] = time.time()
        snapshot = dict(item)
    _write_json(REPORT_FILE, reports[-500:])
    save_state()
    # уведомление автору жалобы
    reporter_id = str(snapshot.get("reporter_id") or "")
    if reporter_id and reporter_id != "report":
        status_text = "Жалоба рассмотрена" if action == "close" else "Жалоба отправлена в архив"
        push_notif(reporter_id, f"{status_text}.\n{reason or 'Без дополнительного описания.'}", match_id=None, kind="report")
    admin_log(
        f"Жалоба #{snapshot['id']} {'закрыта' if action == 'close' else 'в архиве'}: "
        f"хелпер {helper_name}. Причина: {reason or 'без причины'}.",
        tg=False,
    )
    return jsonify({"ok": True, "report": snapshot})


@flare_bp.route("/api/mod/reports/reopen", methods=["POST"])
def api_mod_reports_reopen():
    """Вернуть жалобу в активные (продолжить диалог)."""
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    if not is_helper(uid):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    rid = str(data.get("report_id") or "")
    with flare_lock:
        item = next((r for r in reports if r.get("id") == rid), None)
        if not item:
            return jsonify({"ok": False, "error": "no_report"}), 404
        item["status"] = "open"
        item["closed_by"] = ""
        item["close_reason"] = ""
        item["closed_ts"] = 0
        snapshot = dict(item)
    _write_json(REPORT_FILE, reports[-500:])
    save_state()
    admin_log(f"Жалоба #{rid} снова открыта хелпером {snapshot.get('closed_by') or uid}.", tg=False)
    return jsonify({"ok": True, "report": snapshot})


# ------------------------------------------------------- эло от админа / хелпера
@flare_bp.route("/api/admin/elo", methods=["POST"])
def api_admin_elo():
    """Начислить эло игроку (админ или хелпер). amount — число эло (может быть отрицательным)."""
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    if not (uid == str(getattr(core, "ADMIN_ID", "")) or is_helper(uid)):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    target = str(data.get("target_id") or "").strip()
    prof = get_profile(target)
    if not prof:
        return jsonify({"ok": False, "error": "no_profile"}), 404
    try:
        amount = int(data.get("amount") or 0)
    except (TypeError, ValueError):
        amount = 0
    if amount == 0:
        return jsonify({"ok": False, "error": "bad_amount"}), 400
    with flare_lock:
        prof["elo"] = max(0, int(prof.get("elo") or 1000) + amount)
        prof["level"] = level_for(prof["elo"])
        snapshot = {"id": target, "elo": prof["elo"], "level": prof["level"]}
    save_profiles()
    push_notif(target, f"Админ начислил {amount:+d} эло. Теперь у тебя {snapshot['elo']} эло (ур. {snapshot['level']}).", kind="mod")
    admin_log(f"Эло: {uid} -> {target} {amount:+d}. Итог {snapshot['elo']} (ур. {snapshot['level']}).", tg=False)
    return jsonify({"ok": True, "profile": profile_public(prof)})


@flare_bp.route("/api/admin/decor", methods=["POST"])
def api_admin_decor():
    """Выдать украшение игроку бесплатно (по ID и названию)."""
    data = request.get_json(force=True, silent=True) or {}
    uid = str(resolve_uid(data) or "")
    if uid != str(getattr(core, "ADMIN_ID", "")):
        return jsonify({"ok": False, "error": "forbidden"}), 403
    target = str(data.get("target_id") or "").strip()
    prof = get_profile(target)
    if not prof:
        return jsonify({"ok": False, "error": "no_profile"}), 404
    name = str(data.get("decor_name") or data.get("decor_id") or "").strip()
    if not name:
        return jsonify({"ok": False, "error": "no_decor"}), 400
    # resolve decor id by id or name (case-insensitive)
    decor_id = None
    if name in {d["id"] for d in DECOR}:
        decor_id = name
    else:
        for d in DECOR:
            if d["name"].strip().lower() == name.lower():
                decor_id = d["id"]
                break
    if not decor_id:
        # partial match
        for d in DECOR:
            if name.lower() in d["name"].lower():
                decor_id = d["id"]
                break
    if not decor_id:
        return jsonify({"ok": False, "error": "decor_not_found"}), 404
    with flare_lock:
        owned = list(prof.get("owned_decors") or [])
        if decor_id not in owned:
            owned.append(decor_id)
        prof["owned_decors"] = owned
        snapshot = {"id": target, "decor": decor_id}
    save_profiles()
    push_notif(target, f"🎁 Тебе выдано украшение: {next((d['name'] for d in DECOR if d['id']==decor_id),'')}. Его можно поставить в профиле.", kind="mod")
    admin_log(f"Украшение {decor_id} выдано игроку {prof.get('name')} (ID {target}).", tg=False)
    return jsonify({"ok": True, "profile": profile_public(prof)})


@flare_bp.route("/api/rating", methods=["GET"])
def api_rating():
    """Топ-100 игроков по эло (для категории Рейтинг)."""
    limit = int(request.args.get("limit") or 100)
    limit = max(1, min(200, limit))
    with flare_lock:
        items = sorted(profiles.values(), key=lambda p: int(p.get("elo") or 0), reverse=True)
        out = []
        for p in items[:limit]:
            if int(p.get("level") or 1) < 7:
                continue
            out.append(profile_public(p))
    return jsonify({"ok": True, "players": out})


# ------------------------------------------------------- демки
@flare_bp.route("/api/demos", methods=["GET"])
def api_demos_list():
    return jsonify({"ok": True, "demos": list(demos)[-60:][::-1]})


@flare_bp.route("/api/demos", methods=["POST"])
def api_demos_upload():
    uid = str(resolve_uid(data) or "")
    prof = get_profile(uid)
    if not prof:
        return jsonify({"ok": False, "error": "no_profile"}), 400
    title = str(request.form.get("title") or "Хайлайт")[:60]
    file = request.files.get("file")
    if not file or not file.filename:
        return jsonify({"ok": False, "error": "no_file"}), 400
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in (".mp4", ".webm", ".mov", ".dem", ".rar", ".zip"):
        return jsonify({"ok": False, "error": "bad_type"}), 400
    name = f"{uuid.uuid4().hex[:12]}{ext}"
    path = os.path.join(DEMO_DIR, name)
    file.save(path)
    size = os.path.getsize(path)
    if size > 30 * 1024 * 1024:
        os.remove(path)
        return jsonify({"ok": False, "error": "too_big"}), 413
    item = {
        "id": uuid.uuid4().hex[:8],
        "title": title,
        "file": name,
        "size": size,
        "ts": time.time(),
        "user_id": uid,
        "nick": prof.get("nick") or prof.get("name") or "Игрок",
        "level": level_for(prof.get("elo")),
    }
    with flare_lock:
        demos.append(item)
        del demos[:-200]
    _write_json(DEMO_FILE, demos[-200:])
    admin_log(f"Демка: {item['nick']} залил «{title}» ({round(size / 1048576, 1)} МБ).", tg=False)
    return jsonify({"ok": True, "demo": item})


@flare_bp.route("/api/demos/file/<name>")
def api_demo_file(name):
    return send_from_directory(DEMO_DIR, name, as_attachment=True)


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
    loaded = _read_json(DEMO_FILE, [])
    if isinstance(loaded, list):
        demos.extend(loaded)
    loaded_reports = _read_json(REPORT_FILE, [])
    if isinstance(loaded_reports, list) and not reports:
        reports.extend(loaded_reports)
    start_worker()
    core.log.info("flare: профилей %s, матчей %s", len(profiles), len(matches))

