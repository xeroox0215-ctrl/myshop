# -*- coding: utf-8 -*-
"""Flare Faceit — серверная логика (Blueprint)."""
import os
import json
import time
import hmac
import hashlib
import sqlite3
import threading
import uuid
import random
import logging
from flask import Blueprint, request, jsonify, send_file, g

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

log = logging.getLogger("flare")

DATA_DIR = os.environ.get("FLARE_DATA_DIR") or os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "flare_data"
)
DB_PATH = os.path.join(DATA_DIR, "flare.db")
UPLOAD_DIR = os.path.join(DATA_DIR, "uploads")
SCREENS_DIR = os.path.join(DATA_DIR, "screens")
REPORTS_DIR = os.path.join(DATA_DIR, "reports")
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(SCREENS_DIR, exist_ok=True)
os.makedirs(REPORTS_DIR, exist_ok=True)

DEFAULT_MAP_POOL = ["Dust2", "Mirage", "Vertigo", "Inferno"]

BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
ADMIN_ID = int(os.environ.get("ADMIN_ID", "0") or 0)
DEVELOPER_ID = int(os.environ.get("DEVELOPER_ID", "0") or 0)

# ---- config defaults (0.4) ----
CONFIG_DEFAULTS = {
    "confirm_timeout": "30",
    "noconfirm_cooldown": "300",
    "map_vote_timeout": "30",
    "side_vote_timeout": "30",
    "host_code_timeout": "180",
    "results_open_delay": "600",
    "helper_transfer_delay": "900",
    "cheat_check_time": "180",
    "cheat_check_extra": "60",
    "elo_k": "30",
    "queue_size": "10",
    "max_open_tickets": "5",
    "rating_cache_ttl": "45",
    "msg_rate_limit_sec": "1",
    "msg_rate_limit_min": "20",
    "ticket_rate_limit_hour": "5",
    "max_upload_mb": "10",
    "max_anim_mb": "15",
    "max_anim_sec": "10",
    "premium_days": "30",
    "premium_price_stars": "499",
    "map_pool": '["Dust2", "Mirage", "Vertigo", "Inferno"]',
    "bot_delay_min": "1",
    "bot_delay_max": "8",
    "bot_results_delay": "5",
    "chsp_roles": "admin,developer",
    "chsp_appeal_cooldown_days": "30",
    "stuck_minutes": "15",
    "ocr_enabled": "false",
    "developer_ids": "1494459013",
    "tg_channel_url": "https://t.me/flarefaceit",
    "result_delay_minutes": "8",
    "host_start_delay_sec": "120",
}

_db_lock = threading.Lock()


def get_db():
    if "db" not in g:
        conn = sqlite3.connect(DB_PATH, timeout=30)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA busy_timeout=10000")
        g.db = conn
    return g.db


def close_db(e=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def _mark_test_users(conn):
    """Помечает тестовые аккаунты (Test*, боты и фикстуры тестов). Идемпотентно, ничего не удаляет."""
    for cond in (
        "nick LIKE 'Test%'",
        "is_bot = 1",
        "telegram_id IN (201,301,302,501,502,503,500001,500002,500003,500004,601,602,603,604,605,606,607,608,609,610,611,612,613,614,615,616,617,618,619,620,701,702,703,704,705,711,712,713,714,715,716,717,718,719,720,801,802,811,831,841,910001,921641,927880,979481,981166,989453,999001,999002)",
    ):
        conn.execute("UPDATE users SET is_test=1 WHERE " + cond)


def _test_filter(alias="u"):
    """Условие «не тестовый пользователь» для запросов к users."""
    return f"COALESCE({alias}.is_test,0)=0"


def init_db():
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=30)
    try:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA busy_timeout=10000")
    except Exception:
        pass
    conn.executescript(SCHEMA_SQL)
    conn.commit()
    # migrations (add columns if missing)
    for col, typ in (("map_vote_at", "INTEGER"), ("side_vote_at", "INTEGER"), ("host_deadline_at", "INTEGER"), ("found_at", "INTEGER"), ("queued_at", "TEXT"), ("is_test", "INTEGER"), ("started_at", "INTEGER"), ("vote_map_team", "INTEGER")):
        try:
            conn.execute(f"ALTER TABLE matches ADD COLUMN {col} {typ}")
            conn.commit()
        except Exception:
            pass
    try:
        conn.execute("ALTER TABLE chsp_entries ADD COLUMN allow_appeal INTEGER DEFAULT 1")
        conn.commit()
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE users ADD COLUMN is_bot INTEGER DEFAULT 0")
        conn.commit()
    except Exception:
        pass
    for _col, _typ in (("deleted", "INTEGER"), ("archived_at", "INTEGER")):
        try:
            conn.execute(f"ALTER TABLE tickets ADD COLUMN {_col} {_typ} DEFAULT 0")
            conn.commit()
        except Exception:
            pass
    try:
        conn.execute("ALTER TABLE dm_messages ADD COLUMN hidden INTEGER DEFAULT 0")
        conn.commit()
    except Exception:
        pass
    for _tbl, _col, _typ in (("match_players", "stats_text", "TEXT"), ("match_players", "flagged", "INTEGER DEFAULT 0"), ("audit_log", "device", "TEXT")):
        try:
            conn.execute(f"ALTER TABLE {_tbl} ADD COLUMN {_col} {_typ}")
            conn.commit()
        except Exception:
            pass
    try:
        conn.execute("ALTER TABLE users ADD COLUMN is_test INTEGER DEFAULT 0")
        conn.commit()
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE users ADD COLUMN balance_f INTEGER DEFAULT 0")
        conn.commit()
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE users ADD COLUMN time_milestones INTEGER DEFAULT 0")
        conn.commit()
    except Exception:
        pass
    # помечаем тестовые аккаунты (идемпотентно) — без удаления данных
    try:
        _mark_test_users(conn)
        conn.commit()
    except Exception:
        pass
    conn.close()


SCHEMA_SQL = r"""
CREATE TABLE IF NOT EXISTS users (
  telegram_id INTEGER PRIMARY KEY,
  short_id INTEGER UNIQUE,
  nick TEXT,
  avatar TEXT,
  banner TEXT,
  role TEXT DEFAULT 'player',
  elo INTEGER DEFAULT 1000,
  level INTEGER DEFAULT 1,
  lang TEXT DEFAULT 'ru',
  theme TEXT DEFAULT 'dark',
  created_at INTEGER,
  updated_at INTEGER,
  premium_until INTEGER DEFAULT 0,
  equipped_deco TEXT DEFAULT '',
  equipped_frame_color TEXT DEFAULT '',
  equipped_bg TEXT DEFAULT '',
  is_banned INTEGER DEFAULT 0,
  is_muted INTEGER DEFAULT 0,
  is_bot INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS user_stats (
  user_id INTEGER PRIMARY KEY,
  matches INTEGER DEFAULT 0,
  wins INTEGER DEFAULT 0,
  losses INTEGER DEFAULT 0,
  kills INTEGER DEFAULT 0,
  deaths INTEGER DEFAULT 0,
  calibrated_matches INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS map_stats (
  user_id INTEGER,
  map TEXT,
  matches INTEGER DEFAULT 0,
  wins INTEGER DEFAULT 0,
  PRIMARY KEY (user_id, map)
);
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode TEXT,
  status TEXT DEFAULT 'searching',
  created_at INTEGER,
  team1_ids TEXT DEFAULT '[]',
  team2_ids TEXT DEFAULT '[]',
  confirmed_ids TEXT DEFAULT '[]',
  map_votes TEXT DEFAULT '{}',
  side_votes TEXT DEFAULT '{}',
  map TEXT,
  side TEXT,
  host_id INTEGER,
  room_code TEXT,
  code_at INTEGER,
  results_open_at INTEGER,
  started_at INTEGER,
  vote_map_team INTEGER DEFAULT 1,
  helper_transfer_at INTEGER,
  winner_team INTEGER,
  elo_applied INTEGER DEFAULT 0,
  cancel_reason TEXT,
  helper_id INTEGER,
  helper_result INTEGER,
  helper_comment TEXT,
  helper_changed_at INTEGER,
  queued_at TEXT DEFAULT '{}',
  is_test INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS match_players (
  match_id INTEGER,
  user_id INTEGER,
  team INTEGER,
  confirmed INTEGER DEFAULT 0,
  vote_map TEXT,
  vote_side TEXT,
  kills INTEGER,
  deaths INTEGER,
  submitted_result INTEGER,
  screenshot_path TEXT,
  submitted_at INTEGER,
  PRIMARY KEY (match_id, user_id)
);
CREATE TABLE IF NOT EXISTS match_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER,
  type TEXT,
  payload TEXT,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS elo_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER,
  user_id INTEGER,
  before_elo INTEGER,
  after_elo INTEGER,
  delta INTEGER,
  reason TEXT,
  changed_by INTEGER,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS bans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  reason TEXT,
  duration TEXT,
  expires_at INTEGER DEFAULT 0,
  issued_by INTEGER,
  status TEXT DEFAULT 'active',
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS mutes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  reason TEXT,
  expires_at INTEGER DEFAULT 0,
  issued_by INTEGER,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  target TEXT,
  category TEXT,
  title TEXT,
  status TEXT DEFAULT 'open',
  assigned_to INTEGER,
  created_at INTEGER,
  updated_at INTEGER,
  reopened_until INTEGER DEFAULT 0,
  closed_by INTEGER,
  close_reason TEXT,
  deleted INTEGER DEFAULT 0,
  archived_at INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER,
  sender_id INTEGER,
  role TEXT,
  text TEXT,
  attachment TEXT,
  ts INTEGER,
  hidden INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ticket_reads (
  ticket_id INTEGER,
  user_id INTEGER,
  last_read_ts INTEGER DEFAULT 0,
  PRIMARY KEY (ticket_id, user_id)
);
CREATE TABLE IF NOT EXISTS complaint_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_id INTEGER,
  sender_id INTEGER,
  role TEXT,
  text TEXT,
  attachment TEXT,
  ts INTEGER
);
CREATE INDEX IF NOT EXISTS idx_complaint_messages ON complaint_messages(complaint_id, id);
CREATE TABLE IF NOT EXISTS complaints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER,
  target_id INTEGER,
  match_id INTEGER,
  reason TEXT,
  comment TEXT,
  screenshot TEXT,
  status TEXT DEFAULT 'active',
  taken_by INTEGER,
  resolution TEXT,
  resolver_id INTEGER,
  ts INTEGER,
  resolved_at INTEGER
);
CREATE TABLE IF NOT EXISTS cheat_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  helper_id INTEGER,
  target_id INTEGER,
  discord TEXT,
  started_at INTEGER,
  expires_at INTEGER,
  status TEXT DEFAULT 'active',
  resolution TEXT,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS dm_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_a INTEGER,
  user_b INTEGER,
  created_at INTEGER,
  UNIQUE(user_a, user_b)
);
CREATE TABLE IF NOT EXISTS dm_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER,
  sender_id INTEGER,
  text TEXT,
  attachment TEXT,
  ts INTEGER,
  read INTEGER DEFAULT 0,
  hidden INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS blocks (
  blocker_id INTEGER,
  blocked_id INTEGER,
  ts INTEGER,
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  type TEXT,
  title TEXT,
  body TEXT,
  data_json TEXT,
  clickable INTEGER DEFAULT 1,
  read INTEGER DEFAULT 0,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  item TEXT,
  price_stars INTEGER,
  status TEXT DEFAULT 'pending',
  created_at INTEGER,
  paid_at INTEGER,
  paid_by INTEGER
);
CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  type TEXT,
  item TEXT,
  expires_at INTEGER,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  type TEXT,
  value TEXT,
  limit_total INTEGER DEFAULT 0,
  limit_per_user INTEGER DEFAULT 0,
  expires_at INTEGER DEFAULT 0,
  enabled INTEGER DEFAULT 1,
  created_by INTEGER,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS promo_uses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT,
  user_id INTEGER,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER,
  action TEXT,
  target_id INTEGER,
  old_value TEXT,
  new_value TEXT,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS match_chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER,
  sender_id INTEGER,
  role TEXT,
  text TEXT,
  system INTEGER DEFAULT 0,
  ts INTEGER
);
CREATE INDEX IF NOT EXISTS idx_match_chat ON match_chat(match_id, id);
CREATE TABLE IF NOT EXISTS queue_cooldowns (
  user_id INTEGER PRIMARY KEY,
  until INTEGER,
  reason TEXT,
  ts INTEGER
);
CREATE TABLE IF NOT EXISTS chsp_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE,
  reason TEXT,
  issued_by INTEGER,
  status TEXT DEFAULT 'active',
  ts INTEGER,
  lifted_by INTEGER,
  lifted_ts INTEGER,
  allow_appeal INTEGER DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_bans_user ON bans(user_id, status);
"""

# ---- auth ----

def _verify_init_data(init_data):
    """Verify Telegram initData. Returns dict user or None."""
    if not init_data or not BOT_TOKEN:
        return None
    try:
        params = {}
        # parse query string preserving order not needed
        from urllib.parse import parse_qsl
        pairs = parse_qsl(init_data, keep_blank_values=True)
        hash_val = None
        data_check = []
        for k, v in pairs:
            if k == "hash":
                hash_val = v
            else:
                data_check.append(f"{k}={v}")
        if not hash_val:
            return None
        data_check.sort()
        data_check_str = "\n".join(data_check)
        secret_key = hmac.new(b"WebAppData", BOT_TOKEN.encode(), hashlib.sha256).digest()
        calc = hmac.new(secret_key, data_check_str.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(calc, hash_val):
            return None
        # check auth_date freshness (24h); Telegram always sends auth_date,
        # so a missing one means the payload cannot be trusted
        auth_date = 0
        for k, v in pairs:
            if k == "auth_date":
                auth_date = int(v)
        now_ts = int(time.time())
        if not auth_date or auth_date > now_ts + 300 or (now_ts - auth_date) > 86400:
            return None
        # extract user
        user_json = None
        for k, v in pairs:
            if k == "user":
                user_json = v
        if not user_json:
            return None
        user = json.loads(user_json)
        return user
    except Exception as e:
        log.warning("initData verify error: %s", e)
        return None


def _test_session_secret():
    return (BOT_TOKEN or "flare-test-session-fallback").encode()


def _test_session_token(admin_tid, bot_tid, exp):
    msg = f"{admin_tid}:{bot_tid}:{exp}".encode()
    sig = hmac.new(_test_session_secret(), msg, hashlib.sha256).hexdigest()
    return f"{admin_tid}:{bot_tid}:{exp}:{sig}"


def _verify_test_session(token):
    """Токен входа за тестового бота: выдаётся только реальному admin/developer (см. admin_testbot_session),
    живёт 1 час, подпись — HMAC от токена бота. Возвращает telegram_id бота или None."""
    if not token:
        return None
    try:
        admin_s, bot_s, exp_s, sig = token.split(":", 3)
        admin_tid, bot_tid, exp = int(admin_s), int(bot_s), int(exp_s)
        if exp < int(time.time()):
            return None
        expected = hmac.new(_test_session_secret(), f"{admin_tid}:{bot_tid}:{exp}".encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, sig):
            return None
        db = get_db()
        arow = db.execute("SELECT role FROM users WHERE telegram_id=?", (admin_tid,)).fetchone()
        if not arow or not is_developer_id(admin_tid, arow["role"]):
            return None
        brow = db.execute("SELECT telegram_id FROM users WHERE telegram_id=?", (bot_tid,)).fetchone()
        if not brow:
            return None
        return bot_tid
    except Exception:
        return None


def get_current_user():
    """Returns (telegram_id, role, user_row) or None if invalid."""
    # demo mode: allow ?demo=1 or header X-Demo
    if request.args.get("demo") == "1" or request.headers.get("X-Demo") == "1":
        return None  # handled separately
    # Test mode for sim scripts (only when TEST_MODE=1)
    if os.environ.get("TEST_MODE") == "1":
        tu = request.headers.get("X-Test-User")
        if tu:
            tg_user = {"id": int(tu), "first_name": f"Test{tu}", "username": f"test{tu}"}
            # bypass verify; handle below by treating as verified
            request._test_user = tg_user
    # Вход за тестового бота по сессии админа (без TEST_MODE): токен выдаёт только admin/developer.
    if not getattr(request, "_test_user", None):
        bot_tid = _verify_test_session(request.headers.get("X-Test-Session") or "")
        if bot_tid:
            request._test_user = {"id": bot_tid, "first_name": "FlareBot", "username": "flarebot"}
    init_data = request.headers.get("X-Telegram-Init-Data") or request.args.get("initData") or ""
    # also support body
    if not init_data and request.is_json:
        init_data = (request.get_json(silent=True) or {}).get("initData", "")
    tg_user = getattr(request, "_test_user", None) or _verify_init_data(init_data)
    if not tg_user:
        return None
    tid = int(tg_user.get("id"))
    db = get_db()
    row = db.execute("SELECT * FROM users WHERE telegram_id=?", (tid,)).fetchone()
    if not row:
        # auto-create
        short_id = _gen_short_id(db)
        nick = tg_user.get("first_name") or tg_user.get("username") or "Player"
        if tg_user.get("last_name"):
            nick = nick + " " + tg_user.get("last_name")
        avatar = tg_user.get("photo_url") or ""
        role = "player"
        if tid == ADMIN_ID:
            role = "admin"
        if tid == DEVELOPER_ID:
            role = "developer"
        now = int(time.time())
        db.execute(
            "INSERT INTO users(telegram_id,short_id,nick,avatar,role,elo,level,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
            (tid, short_id, nick, avatar, role, 1000, elo_to_level(1000), now, now),
        )
        db.execute("INSERT OR IGNORE INTO user_stats(user_id) VALUES(?)", (tid,))
        db.commit()
        row = db.execute("SELECT * FROM users WHERE telegram_id=?", (tid,)).fetchone()
        try:
            audit(tid, "register", tid, None, {"nick": nick, "short_id": short_id})
        except Exception:
            pass
    # ban/mute expiry check
    _expire_bans_mutes(db, tid)
    return tid, row["role"], row


def _gen_short_id(db):
    import random
    while True:
        sid = random.randint(100000, 999999)
        if not db.execute("SELECT 1 FROM users WHERE short_id=?", (sid,)).fetchone():
            return sid


def elo_to_level(elo):
    # FACEIT 1-10 thresholds (approx)
    thresholds = [0, 500, 700, 900, 1100, 1300, 1500, 1700, 1900, 2100, 99999]
    for i in range(10, 0, -1):
        if elo >= thresholds[i-1]:
            return i
    return 1


def _expire_bans_mutes(db, uid):
    now = int(time.time())
    db.execute("UPDATE bans SET status='expired' WHERE user_id=? AND status='active' AND expires_at>0 AND expires_at<=?", (uid, now))
    db.execute("DELETE FROM mutes WHERE user_id=? AND expires_at>0 AND expires_at<=?", (uid, now))
    # sync user flags
    active_ban = db.execute("SELECT 1 FROM bans WHERE user_id=? AND status='active'", (uid,)).fetchone()
    db.execute("UPDATE users SET is_banned=? WHERE telegram_id=?", (1 if active_ban else 0, uid))
    active_mute = db.execute("SELECT 1 FROM mutes WHERE user_id=? AND (expires_at=0 OR expires_at>?)", (uid, now)).fetchone()
    db.execute("UPDATE users SET is_muted=? WHERE telegram_id=?", (1 if active_mute else 0, uid))
    db.commit()


def _developer_ids():
    raw = cfg("developer_ids", "") or ""
    out = set()
    for part in str(raw).replace(";", ",").split(","):
        part = part.strip()
        if part.isdigit():
            out.add(int(part))
    return out


def is_developer_id(tid, role):
    """Главный разработчик: роль developer ИЛИ telegram_id в config developer_ids."""
    try:
        return role == "developer" or int(tid) in _developer_ids()
    except Exception:
        return role == "developer"


def has_role(role, minimum):
    order = {"player": 0, "helper": 1, "admin": 2, "developer": 3}
    return order.get(role, 0) >= order.get(minimum, 0)


def cfg(key, default=None):
    try:
        db = get_db()
        close = False
    except RuntimeError:
        db = sqlite3.connect(DB_PATH, timeout=30)
        db.row_factory = sqlite3.Row
        close = True
    row = db.execute("SELECT value FROM config WHERE key=?", (key,)).fetchone()
    val = row["value"] if row else (default if default is not None else CONFIG_DEFAULTS.get(key))
    if close:
        db.close()
    return val


def cfg_int(key, default=0):
    try:
        return int(cfg(key, default))
    except (ValueError, TypeError):
        return default


def get_map_pool():
    """Пул карт из config (JSON-список). Один источник для поиска и голосования."""
    raw = cfg("map_pool", None)
    try:
        pool = json.loads(raw) if isinstance(raw, str) else raw
        if isinstance(pool, list) and pool and all(isinstance(x, str) and x for x in pool):
            return pool
    except Exception:
        pass
    return list(DEFAULT_MAP_POOL)


def _detect_device(ua):
    ua = (ua or "").lower()
    if not ua:
        return "unknown"
    if "ipad" in ua or "tablet" in ua or ("android" in ua and "mobile" not in ua):
        return "tablet"
    if "mobi" in ua or "iphone" in ua or "android" in ua:
        return "phone"
    return "computer"


def audit(actor_id, action, target_id=None, old=None, new=None, device=None):
    db = get_db()
    if device is None:
        try:
            device = _detect_device(request.headers.get("User-Agent", ""))
        except Exception:
            device = "unknown"
    db.execute(
        "INSERT INTO audit_log(actor_id,action,target_id,old_value,new_value,ts,device) VALUES(?,?,?,?,?,?,?)",
        (actor_id, action, target_id, json.dumps(old) if old is not None else None, json.dumps(new) if new is not None else None, int(time.time()), device),
    )
    db.commit()


def notify(user_id, ntype, title, body="", data=None, clickable=1):
    try:
        db = get_db(); close=False
    except RuntimeError:
        db = sqlite3.connect(DB_PATH, timeout=30); db.row_factory=sqlite3.Row; close=True
    db.execute(
        "INSERT INTO notifications(user_id,type,title,body,data_json,clickable,read,ts) VALUES(?,?,?,?,?,?,0,?)",
        (user_id, ntype, title, body, json.dumps(data) if data else None, clickable, int(time.time())),
    )
    db.commit()
    if close: db.close()


def is_banned(uid):
    db = get_db()
    _expire_bans_mutes(db, uid)
    row = db.execute("SELECT is_banned FROM users WHERE telegram_id=?", (uid,)).fetchone()
    return bool(row and row["is_banned"])


def is_muted(uid):
    db = get_db()
    _expire_bans_mutes(db, uid)
    row = db.execute("SELECT is_muted FROM users WHERE telegram_id=?", (uid,)).fetchone()
    return bool(row and row["is_muted"])


# ---- rate limit (in-memory simple) ----
_rate = {}
_rate_lock = threading.Lock()


def rate_limit(key, window_sec, max_count):
    now = time.time()
    with _rate_lock:
        arr = _rate.get(key, [])
        arr = [t for t in arr if now - t < window_sec]
        if len(arr) >= max_count:
            _rate[key] = arr
            return False
        arr.append(now)
        _rate[key] = arr
        return True


# ---- blueprint ----
bp = Blueprint("flare", __name__)

CODE_VERSION = "v39"


@bp.route("/api/version")
def api_version():
    """Версия кода: клиент сверяет и при расхождении сбрасывает кеш (reload)."""
    return _json(True, version=CODE_VERSION, ts=int(time.time()))


def _json(ok=True, **kw):
    d = {"ok": ok}
    d.update(kw)
    return jsonify(d)


def _require_auth():
    """Returns (tid, role, row) or (None, response)."""
    # demo
    if request.args.get("demo") == "1":
        return ("demo", "player", None)
    res = get_current_user()
    if res is None:
        return (None, (_json(False, error="auth_required"), 401))
    return (res, None)


def _require_role(minimum):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth
    tid, role, row = auth[0]
    if tid == "demo":
        return auth  # demo has no real perms; handle separately
    if not has_role(role, minimum):
        return (None, (_json(False, error="forbidden"), 403))
    return auth


# ---- ЧСП (чёрный список проекта) ----
CHSP_CATEGORY = "Обжалование ЧСП"


def _chsp_roles():
    raw = cfg("chsp_roles", "admin,developer") or "admin,developer"
    return [x.strip() for x in str(raw).split(",") if x.strip()]


def can_issue_chsp(role):
    return any(has_role(role, r) for r in _chsp_roles())


def _chsp_row(db, uid):
    try:
        return db.execute("SELECT * FROM chsp_entries WHERE user_id=? AND status='active'", (uid,)).fetchone()
    except Exception:
        return None


def _chsp_info(db, uid):
    r = _chsp_row(db, uid)
    if not r:
        return {"active": False, "reason": None, "appeal_ticket_id": None, "appeal_status": None, "can_appeal": False, "allow_appeal": True}
    allow_appeal = True
    try:
        allow_appeal = bool(r["allow_appeal"] if "allow_appeal" in r.keys() and r["allow_appeal"] is not None else 1)
    except Exception:
        allow_appeal = True
    appeal = db.execute("SELECT id,status,updated_at FROM tickets WHERE user_id=? AND category=? ORDER BY id DESC LIMIT 1", (uid, CHSP_CATEGORY)).fetchone()
    can = False
    if not allow_appeal:
        can = False
    elif not appeal:
        can = True
    elif appeal["status"] in ("open", "in_progress"):
        can = False
    else:
        cooldown = cfg_int("chsp_appeal_cooldown_days", 30) * 86400
        can = int(time.time()) - int(appeal["updated_at"] or 0) >= cooldown
    return {"active": True, "reason": r["reason"], "appeal_ticket_id": appeal["id"] if appeal else None,
            "appeal_status": appeal["status"] if appeal else None, "can_appeal": can, "allow_appeal": allow_appeal}


@bp.before_request
def _chsp_gate():
    """Игрок в ЧСП: все запросы, кроме разрешённых, отвечают chsp_blocked."""
    path = request.path or ""
    if path in ("/api/health", "/api/me"):
        return None
    if path == "/api/tickets" and request.method in ("GET", "POST"):
        return None
    import re as _re
    if _re.match(r"^/api/tickets/\d+/(messages|reply)$", path):
        return None
    try:
        cur = get_current_user()
    except Exception:
        return None
    if not cur:
        return None
    tid = cur[0]
    try:
        db = get_db()
        if _chsp_row(db, tid):
            return _json(False, error="chsp_blocked"), 403
    except Exception:
        return None
    return None


def _chsp_eject(db, tid):
    """Безопасная обработка активного матча при выдаче ЧСП:
    searching — убрать из очереди; found/confirming — убрать и вернуть матч в searching;
    поздние стадии — матч отменён (cancel_reason='chsp_player'), остальные уведомлены."""
    rows = db.execute("SELECT * FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall()
    for m in rows:
        t1 = json.loads(m["team1_ids"] or "[]"); t2 = json.loads(m["team2_ids"] or "[]")
        if tid not in t1 and tid not in t2:
            continue
        others = [u for u in t1 + t2 if u != tid]
        if m["status"] in ("searching", "found", "confirming"):
            queued = json.loads(m["queued_at"] or "{}")
            queued.pop(str(tid), None)
            nt1 = [x for x in t1 if x != tid]; nt2 = [x for x in t2 if x != tid]
            if m["status"] == "searching":
                db.execute("UPDATE matches SET team1_ids=?,team2_ids=?,queued_at=? WHERE id=?",
                           (json.dumps(nt1), json.dumps(nt2), json.dumps(queued), m["id"]))
            else:
                db.execute("UPDATE matches SET status='searching', found_at=NULL, confirmed_ids='[]', team1_ids=?,team2_ids=?,queued_at=? WHERE id=?",
                           (json.dumps(nt1), json.dumps(nt2), json.dumps(queued), m["id"]))
        else:
            db.execute("UPDATE matches SET status='cancelled', cancel_reason='chsp_player' WHERE id=?", (m["id"],))
            for u in others:
                try:
                    notify(u, "match_cancelled", "Матч отменён", "Игрок вашей команды внесён в ЧСП", {"match_id": m["id"]}, 1)
                except Exception:
                    pass
    db.commit()


@bp.route("/api/chsp", methods=["POST"])
def chsp_issue():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo_readonly"), 403
    if not can_issue_chsp(role):
        return _json(False, error="forbidden"), 403
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    reason = str(data.get("reason") or "").strip()
    if not target:
        return _json(False, error="bad_target"), 400
    if len(reason) < 10:
        return _json(False, error="reason_too_short"), 400
    db = get_db()
    trow = db.execute("SELECT role FROM users WHERE telegram_id=?", (target,)).fetchone()
    if not trow:
        return _json(False, error="not_found"), 404
    # админа/разработчика может внести в ЧСП только разработчик
    if trow["role"] in ("admin", "developer") and role != "developer":
        return _json(False, error="forbidden"), 403
    existing = _chsp_row(db, target)
    if existing:
        return _json(True, unchanged=True)
    now = int(time.time())
    allow_appeal = 0 if data.get("allow_appeal") is False else 1
    db.execute("INSERT INTO chsp_entries(user_id,reason,issued_by,status,ts,allow_appeal) VALUES(?,?,?,'active',?,?) ON CONFLICT(user_id) DO UPDATE SET reason=excluded.reason, issued_by=excluded.issued_by, status='active', ts=excluded.ts, lifted_by=NULL, lifted_ts=NULL, allow_appeal=excluded.allow_appeal",
               (target, reason, tid, now, allow_appeal))
    db.commit()
    _chsp_eject(db, target)
    audit(tid, "chsp_issue", target, None, {"reason": reason})
    notify(target, "chsp", "ЧСП", "Вас занесли в чёрный список проекта. Причина: " + reason, {"chsp": 1}, 1)
    return _json(True)


@bp.route("/api/chsp/<int:uid>/lift", methods=["POST"])
def chsp_lift(uid):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo_readonly"), 403
    # Снять ЧСП может только главный разработчик (developer_ids)
    if not is_developer_id(tid, role):
        return _json(False, error="no_rights"), 403
    db = get_db()
    r = _chsp_row(db, uid)
    if not r:
        return _json(True, unchanged=True)
    now = int(time.time())
    db.execute("UPDATE chsp_entries SET status='lifted', lifted_by=?, lifted_ts=? WHERE user_id=?", (tid, now, uid))
    db.commit()
    audit(tid, "chsp_lift", uid, {"reason": r["reason"]}, {"decision": (request.get_json(silent=True) or {}).get("decision")})
    notify(uid, "chsp_lifted", "ЧСП снят", "Чёрный список проекта для вашего аккаунта снят.", {"chsp_lifted": 1}, 1)
    return _json(True)


@bp.route("/api/chsp/<int:uid>", methods=["GET"])
def chsp_status(uid):
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    db = get_db()
    return _json(True, chsp=_chsp_info(db, uid))


# ---- endpoints: config/health ----
@bp.route("/api/health")
def health():
    return _json(True, status="ok", time=int(time.time()))


@bp.route("/api/config")
def get_config():
    db = get_db()
    rows = db.execute("SELECT key,value FROM config").fetchall()
    cfg = {r["key"]: r["value"] for r in rows}
    cfg["map_pool"] = get_map_pool()
    cfg["chsp_roles"] = _chsp_roles()
    cfg["developer_ids"] = sorted(_developer_ids())
    return _json(True, config=cfg)


@bp.route("/api/me")
def me():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, demo=True, user={"name": "xeroox", "id": "377382", "elo": 1842, "level": 10})
    # stats
    db = get_db()
    st = db.execute("SELECT * FROM user_stats WHERE user_id=?", (tid,)).fetchone()
    ms = db.execute("SELECT map,matches,wins FROM map_stats WHERE user_id=?", (tid,)).fetchall()
    notif_count = db.execute("SELECT COUNT(*) c FROM notifications WHERE user_id=? AND read=0", (tid,)).fetchone()["c"]
    search_count = db.execute("SELECT COUNT(*) c FROM matches WHERE status IN ('searching','found') AND is_test=0").fetchone()["c"]
    # активные бан/мут — для серой кнопки «Играть» и деталей на главном экране
    ban_row = db.execute("SELECT reason,duration,expires_at,ts FROM bans WHERE user_id=? AND status='active' ORDER BY ts DESC LIMIT 1", (tid,)).fetchone()
    mute_row = db.execute("SELECT reason,expires_at,ts FROM mutes WHERE user_id=? AND (expires_at=0 OR expires_at>?) ORDER BY ts DESC LIMIT 1", (tid, int(time.time()))).fetchone()
    active_ban = {"reason": ban_row["reason"], "duration": ban_row["duration"], "expires_at": ban_row["expires_at"]} if ban_row else None
    active_mute = {"reason": mute_row["reason"], "expires_at": mute_row["expires_at"]} if mute_row else None
    cheat_row = db.execute("SELECT id,expires_at,discord,helper_id FROM cheat_checks WHERE target_id=? AND status='active' ORDER BY started_at DESC LIMIT 1", (tid,)).fetchone()
    active_cheat = {"id": cheat_row["id"], "expires_at": cheat_row["expires_at"], "discord": cheat_row["discord"] or "", "helper_id": cheat_row["helper_id"]} if cheat_row else None
    uret = _user_to_dict(row, st, ms)
    uret["rating_rank"] = _rating_rank(db, tid)
    try:
        peak_elo = db.execute(
            "SELECT COALESCE(MAX(el.after_elo),0) p FROM elo_log el LEFT JOIN matches m ON m.id=el.match_id "
            "WHERE el.user_id=? AND (m.id IS NULL OR COALESCE(m.is_test,0)=0)",
            (tid,),
        ).fetchone()["p"]
        uret["peak_elo"] = max(peak_elo, row["elo"])
        # Пиковый K/D — только завершённые реальные матчи и только по сдачам с реальными смертями:
        # матчи с deaths=0 (недоигранные/битые) больше не дают завышенный «10.00».
        pkd = db.execute(
            "SELECT COALESCE(MAX(mp.kills*1.0/mp.deaths),0) p FROM match_players mp "
            "JOIN matches m ON m.id=mp.match_id "
            "WHERE mp.user_id=? AND m.status='finished' AND COALESCE(m.is_test,0)=0 "
            "AND mp.kills IS NOT NULL AND mp.deaths IS NOT NULL AND mp.deaths>0",
            (tid,),
        ).fetchone()["p"]
        uret["peak_kd"] = round(pkd, 2)
        if row["created_at"]:
            uret["play_days"] = max(0, int((int(time.time()) - row["created_at"]) / 86400))
        online = 0
        for mrow in db.execute("SELECT team1_ids,team2_ids FROM matches WHERE status IN ('running','found','mapvote','side','host') AND COALESCE(is_test,0)=0").fetchall():
            try:
                online += len(json.loads(mrow["team1_ids"] or "[]")) + len(json.loads(mrow["team2_ids"] or "[]"))
            except Exception:
                pass
        uret["online"] = online
    except Exception as e:
        log.warning("me extras error: %s", e)
    try:
        # время на проекте (часы с регистрации) + авто-награда 10 F за вехи 24/42/62/72/82/100 часов
        if row["created_at"]:
            hours = max(0.0, (int(time.time()) - row["created_at"]) / 3600.0)
            uret["play_hours"] = round(hours, 1)
            milestones = [24, 42, 62, 72, 82, 100]
            tm = row["time_milestones"] if "time_milestones" in row.keys() else 0
            tm = tm or 0
            granted_now = 0
            for i, m in enumerate(milestones):
                bit = 1 << i
                if hours >= m and not (tm & bit):
                    tm |= bit
                    granted_now += 10
            if granted_now:
                db.execute("UPDATE users SET balance_f=COALESCE(balance_f,0)+?, time_milestones=? WHERE telegram_id=?", (granted_now, tm, tid))
                db.commit()
                notify(tid, "time_reward", "Награда за время на проекте", "Вы достигли вехи времени — +" + str(granted_now) + " F на баланс!", {}, 1)
                row = db.execute("SELECT * FROM users WHERE telegram_id=?", (tid,)).fetchone()
                uret["balanceF"] = uret["balance_f"] = row["balance_f"]
            uret["time_milestones"] = tm
        lp = db.execute(
            "SELECT mp.kills,mp.deaths FROM match_players mp JOIN matches m ON m.id=mp.match_id "
            "WHERE mp.user_id=? AND m.status='finished' ORDER BY m.id DESC, mp.submitted_at DESC LIMIT 1",
            (tid,),
        ).fetchone()
        if lp:
            uret["last_match_kills"] = lp["kills"] or 0
            uret["last_match_deaths"] = lp["deaths"] or 0
    except Exception as e:
        log.warning("me time extras error: %s", e)
    return _json(True, user=uret, notif_count=notif_count, search_count=search_count, role=role, is_developer=is_developer_id(tid, role), active_ban=active_ban, active_mute=active_mute, active_cheat=active_cheat, chsp=_chsp_info(db, tid), my_match=_my_match(db, tid))


def _user_to_dict(row, st=None, ms=None):
    d = {
        "telegram_id": row["telegram_id"],
        "short_id": row["short_id"],
        "nick": row["nick"],
        "avatar": row["avatar"],
        "banner": row["banner"],
        "role": row["role"],
        "elo": row["elo"],
        "level": row["level"],
        "lang": row["lang"],
        "theme": row["theme"],
        "premium_until": row["premium_until"],
        "equipped_deco": row["equipped_deco"],
        "equipped_frame_color": row["equipped_frame_color"],
        "equipped_bg": row["equipped_bg"],
        "is_banned": row["is_banned"],
        "is_muted": row["is_muted"],
        "balance_f": row["balance_f"] if "balance_f" in row.keys() else 0,
    }
    if st:
        d["stats"] = {"matches": st["matches"], "wins": st["wins"], "losses": st["losses"], "kills": st["kills"], "deaths": st["deaths"], "calibrated": min(10, max(st["calibrated_matches"] or 0, 10 if (st["matches"] or 0) >= 10 else 0))}
        d["kd"] = round(st["kills"] / max(st["deaths"], 1), 2)
        d["winrate"] = round(st["wins"] / max(st["matches"], 1) * 100, 1) if st["matches"] else 0
    if ms:
        d["map_stats"] = [{"map": r["map"], "matches": r["matches"], "wins": r["wins"], "winrate": round(r["wins"]/max(r["matches"],1)*100,1)} for r in ms]
    return d


@bp.route("/api/user/<int:uid>")
def user_profile(uid):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid = auth[0][0]
    db = get_db()
    row = db.execute("SELECT * FROM users WHERE telegram_id=?", (uid,)).fetchone()
    if not row or row["is_test"]:
        return _json(False, error="not_found"), 404
    st = db.execute("SELECT * FROM user_stats WHERE user_id=?", (uid,)).fetchone()
    ms = db.execute("SELECT map,matches,wins FROM map_stats WHERE user_id=?", (uid,)).fetchall()
    ban_row = db.execute("SELECT reason,duration,expires_at FROM bans WHERE user_id=? AND status='active' ORDER BY ts DESC LIMIT 1", (uid,)).fetchone()
    active_ban = {"reason": ban_row["reason"], "duration": ban_row["duration"], "expires_at": ban_row["expires_at"]} if ban_row else None
    blocked_by_me = bool(db.execute("SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?", (tid, uid)).fetchone())
    uret = _user_to_dict(row, st, ms)
    uret["rating_rank"] = _rating_rank(db, uid)
    return _json(True, user=uret, active_ban=active_ban, blocked_by_me=blocked_by_me, chsp=_chsp_info(db, uid))


FRAME_CATALOG = [
    {"key": "orange", "name": "Оранжевый", "premium": False},
    {"key": "white", "name": "Белый", "premium": False},
    {"key": "gray", "name": "Серый", "premium": False},
    {"key": "green", "name": "Зелёный", "premium": False},
    {"key": "blue", "name": "Синий", "premium": False},
    {"key": "red", "name": "Красный", "premium": False},
    {"key": "aurora", "name": "Аврора", "premium": True},
    {"key": "phoenix", "name": "Феникс", "premium": True},
    {"key": "dragon", "name": "Дракон", "premium": True},
    {"key": "diamond", "name": "Алмаз", "premium": True},
    {"key": "imperial", "name": "Империал", "premium": True},
]
FRAME_KEYS = {f["key"]: f["premium"] for f in FRAME_CATALOG}
# Украшения: assets/decorations/decorations.json (из коммита 266080d, файлы assets/decor/*).
def _load_deco_catalog():
    try:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "decorations", "decorations.json")
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, list):
            return data
    except Exception:
        pass
    return []


DECO_CATALOG = _load_deco_catalog()
BG_PRESETS = ["default", "neon", "fire", "aurora", "ice"]


def _has_premium(db, tid, role):
    if has_role(role, "admin"):
        return True
    urow = db.execute("SELECT premium_until FROM users WHERE telegram_id=?", (tid,)).fetchone()
    return bool(urow and urow["premium_until"] and urow["premium_until"] > int(time.time()))


def _owned_items(db, tid):
    try:
        rows = db.execute("SELECT item FROM purchases WHERE user_id=?", (tid,)).fetchall()
        return {r["item"] for r in rows}
    except Exception:
        return set()


@bp.route("/api/profile/catalog")
def profile_catalog():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, frames=FRAME_CATALOG, decos=[], backgrounds=[{"key": k, "name": k, "premium": False} for k in BG_PRESETS], premium=False, owned=[])
    db = get_db()
    return _json(True, frames=FRAME_CATALOG, decos=DECO_CATALOG,
                 backgrounds=[{"key": k, "name": k, "premium": False} for k in BG_PRESETS],
                 premium=_has_premium(db, tid, role), owned=sorted(_owned_items(db, tid)))


def _is_animated(data, kind):
    if kind == "gif":
        return data.count(b"\x21\xf9") >= 2
    if kind == "webp":
        return b"ANMF" in data[:4096]
    if kind == "mp4":
        return True
    return False


def _mp4_duration(data):
    """Длительность из mvhd (timescale/duration), None если не нашлась."""
    import struct as _st
    idx = data.find(b"mvhd")
    if idx < 0:
        return None
    try:
        ver = data[idx + 4]
        if ver == 1:
            timescale, duration = _st.unpack(">II", data[idx + 4 + 4 + 8 + 8: idx + 4 + 4 + 8 + 8 + 8])
        else:
            timescale, duration = _st.unpack(">II", data[idx + 4 + 4 + 4 + 4: idx + 4 + 4 + 4 + 4 + 8])
        if timescale:
            return duration / timescale
    except Exception:
        pass
    return None


def _upload_media(kind_want):
    """Загрузка аватара (kind_want='avatar') или своего фона ('bg') с проверками по содержимому."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo_readonly"), 403
    if "file" not in request.files:
        return _json(False, error="no_file"), 400
    data = request.files["file"].read()
    kind = _detect_image_type(data)
    ext = None
    if data[4:8] == b"ftyp":
        kind = "mp4"; ext = "mp4"
    if not kind:
        return _json(False, error="bad_type"), 400
    ext = ext or kind
    animated = _is_animated(data, kind)
    db = get_db()
    premium = _has_premium(db, tid, role)
    if kind_want == "bg":
        # анимированный баннер/фон профиля — только для топ-50 (вход в топы: 6–10 лвл)
        rank = _rating_rank(db, tid)
        if rank is None or rank > 50:
            return _json(False, error="top50_required"), 403
    if animated and not premium:
        return _json(False, error="premium_required"), 403
    if animated:
        if len(data) > cfg_int("max_anim_mb", 15) * 1024 * 1024:
            return _json(False, error="too_large"), 400
        if kind == "mp4":
            dur = _mp4_duration(data)
            if dur is None or dur > cfg_int("max_anim_sec", 10):
                return _json(False, error="anim_too_long"), 400
    else:
        if len(data) > cfg_int("max_upload_mb", 10) * 1024 * 1024:
            return _json(False, error="too_large"), 400
    name = uuid.uuid4().hex + "." + ext
    with open(os.path.join(UPLOAD_DIR, name), "wb") as fh:
        fh.write(data)
    audit(tid, "media_upload", None, {"kind": kind_want, "ext": ext}, {"url": "/uploads/" + name, "animated": animated})
    return _json(True, url="/uploads/" + name, animated=animated)


@bp.route("/api/avatar/upload", methods=["POST"])
def avatar_upload():
    return _upload_media("avatar")


@bp.route("/api/bg/upload", methods=["POST"])
def bg_upload():
    return _upload_media("bg")


@bp.route("/api/user/update", methods=["POST"])
def user_update():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo_readonly"), 403
    data = request.get_json(silent=True) or {}
    db = get_db()
    fields = {}
    for k in ("nick", "avatar", "banner", "lang", "theme", "equipped_deco", "equipped_frame_color", "equipped_bg"):
        if k in data:
            fields[k] = data[k]
    if not fields:
        return _json(True)
    premium = _has_premium(db, tid, role)
    owned = _owned_items(db, tid)
    # --- проверки по полям (сервер — источник правды) ---
    if "lang" in fields and fields["lang"] not in ("ru", "en"):
        return _json(False, error="invalid_lang"), 400
    if "avatar" in fields:
        av = str(fields["avatar"] or "")
        if av and not (av.startswith("/uploads/") or av.startswith("https://t.me/") or av.startswith("https://") and "telegram" in av):
            # аватар из Telegram уже лежит в users.avatar при входе; сюда принимаем только серверные загрузки
            if not av.startswith("/uploads/"):
                return _json(False, error="bad_avatar"), 400
        fields["avatar"] = av
    if "equipped_frame_color" in fields:
        v = str(fields["equipped_frame_color"] or "")
        if v and v not in FRAME_KEYS:
            return _json(False, error="invalid_frame"), 400
        if v and FRAME_KEYS.get(v) and not (premium or v in owned or any(o in FRAME_KEYS and FRAME_KEYS.get(o) for o in owned)):
            return _json(False, error="premium_required"), 403
        fields["equipped_frame_color"] = v
    if "equipped_deco" in fields:
        v = str(fields["equipped_deco"] or "")
        catalog_by_key = {}
        for d in DECO_CATALOG:
            if d.get("id"):
                catalog_by_key[d["id"]] = d
            if d.get("name"):
                catalog_by_key[d["name"]] = d
        if v and v not in catalog_by_key and v not in owned:
            return _json(False, error="invalid_deco"), 400
        _deco_entry = catalog_by_key.get(v) or {}
        if v and _deco_entry.get("premium") and not (premium or v in owned or _deco_entry.get("name") in owned):
            return _json(False, error="premium_required"), 403
        fields["equipped_deco"] = v
    if "equipped_bg" in fields:
        v = str(fields["equipped_bg"] or "")
        if v and v not in BG_PRESETS and not v.startswith("/uploads/"):
            return _json(False, error="invalid_bg"), 400
        if v.startswith("/uploads/"):
            rank = _rating_rank(db, tid)
            if rank is None or rank > 50:
                return _json(False, error="top50_required"), 403
        fields["equipped_bg"] = v
    if "nick" in fields:
        fields["nick"] = str(fields["nick"]).strip()[:40] or (row["nick"] if row else "Player")
    sets = ", ".join(f"{k}=?" for k in fields)
    vals = list(fields.values()) + [int(time.time()), tid]
    db.execute(f"UPDATE users SET {sets}, updated_at=? WHERE telegram_id=?", vals)
    db.commit()
    audit(tid, "profile_update", tid, None, {"fields": sorted(fields.keys())})
    return _json(True)


# ---- rating ----
def _rating_rank(db, tid):
    """Место в топе (1 = лучший). Учитываются обычные игроки с уровнем 6–10."""
    u = db.execute("SELECT elo, level FROM users WHERE telegram_id=?", (tid,)).fetchone()
    if not u:
        return None
    if not (6 <= (u["level"] or 0) <= 10):
        return None
    better = db.execute("SELECT COUNT(*) c FROM users WHERE COALESCE(is_bot,0)=0 AND COALESCE(is_test,0)=0 AND level BETWEEN 6 AND 10 AND elo>?", (u["elo"],)).fetchone()["c"]
    return better + 1


@bp.route("/api/rating")
def rating():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    db = get_db()
    rows = db.execute("SELECT * FROM users WHERE COALESCE(is_bot,0)=0 AND COALESCE(is_test,0)=0 AND level BETWEEN 6 AND 10 ORDER BY elo DESC LIMIT 50").fetchall()
    out = []
    for r in rows:
        st = db.execute("SELECT matches,wins,kills,deaths FROM user_stats WHERE user_id=?", (r["telegram_id"],)).fetchone()
        out.append({
            "telegram_id": r["telegram_id"],
            "short_id": r["short_id"],
            "nick": r["nick"],
            "avatar": r["avatar"],
            "level": r["level"],
            "elo": r["elo"],
            "equipped_frame_color": r["equipped_frame_color"],
            "equipped_deco": r["equipped_deco"],
            "equipped_bg": r["equipped_bg"],
            "matches": st["matches"] if st else 0,
            "wins": st["wins"] if st else 0,
            "kd": round((st["kills"] or 0) / max(st["deaths"] or 1, 1), 2) if st else 0,
        })
    return _json(True, players=out)


# ---- notifications ----
@bp.route("/api/notifications")
def notifications_list():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    rows = db.execute("SELECT * FROM notifications WHERE user_id=? ORDER BY ts DESC LIMIT 50", (tid,)).fetchall()
    items = [{"id": r["id"], "type": r["type"], "title": r["title"], "body": r["body"], "data": json.loads(r["data_json"]) if r["data_json"] else None, "clickable": r["clickable"], "read": r["read"], "ts": r["ts"]} for r in rows]
    count = db.execute("SELECT COUNT(*) c FROM notifications WHERE user_id=? AND read=0", (tid,)).fetchone()["c"]
    return _json(True, items=items, unread=count)


@bp.route("/api/notifications/read", methods=["POST"])
def notifications_read():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    db = get_db()
    # пустое тело = «прочитать все»: так вызывает фронтенд при открытии экрана.
    # Раньше без флага all ничего не помечалось, и бейдж воскресал после поллинга /api/me.
    if data.get("all") or not data:
        db.execute("UPDATE notifications SET read=1 WHERE user_id=?", (tid,))
    elif data.get("id"):
        db.execute("UPDATE notifications SET read=1 WHERE user_id=? AND id=?", (tid, data["id"]))
    db.commit()
    return _json(True)


@bp.route("/api/notifications/<int:nid>", methods=["DELETE"])
def notification_delete(nid):
    auth = _require_role("developer")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    db.execute("DELETE FROM notifications WHERE id=?", (nid,))
    db.commit()
    return _json(True)


def support_ticket_of(db, mid, uid):
    if not uid:
        return None
    try:
        r = db.execute("SELECT id FROM tickets WHERE user_id=? AND category='Матч' AND title=? ORDER BY id DESC LIMIT 1", (uid, "Матч #" + str(mid))).fetchone()
        return r["id"] if r else None
    except Exception:
        return None


def helper_nick_of(db, hid):
    if not hid:
        return None
    r = db.execute("SELECT nick FROM users WHERE telegram_id=?", (hid,)).fetchone()
    return r["nick"] if r else None


def _pick_host(db, allp):
    """Хост: игрок с максимальным ELO (опытный), при равенстве — случайный из лидеров."""
    import random as _rnd
    best = None; leaders = []
    for uid in allp:
        r = db.execute("SELECT elo FROM users WHERE telegram_id=?", (uid,)).fetchone()
        elo = r["elo"] if r else 0
        if best is None or elo > best:
            best = elo; leaders = [uid]
        elif elo == best:
            leaders.append(uid)
    return _rnd.choice(leaders) if leaders else None


def _vote_teams(m):
    """(номер команды карты, ids команды карты, ids команды стороны)"""
    t1 = json.loads(m["team1_ids"] or "[]"); t2 = json.loads(m["team2_ids"] or "[]")
    mt = m["vote_map_team"] if "vote_map_team" in m.keys() and m["vote_map_team"] else 1
    if mt == 2:
        return 2, t2, t1
    return 1, t1, t2


def _start_delay(m):
    return 5 if ("is_test" in m.keys() and m["is_test"]) else cfg_int("host_start_delay_sec", 120)


def _return_to_queue(db, uid, mode, now=None):
    """Вернуть игрока в поиск: в существующий searching того же режима или новый."""
    now = now or int(time.time())
    m = db.execute("SELECT * FROM matches WHERE status='searching' AND mode=? ORDER BY id DESC LIMIT 1", (mode,)).fetchone()
    if not m:
        db.execute("INSERT INTO matches(mode,status,created_at,team1_ids,team2_ids,queued_at) VALUES(?,?,?,?,?,?)",
                   (mode, "searching", now, "[]", "[]", "{}"))
        db.commit()
        m = db.execute("SELECT * FROM matches WHERE status='searching' AND mode=? ORDER BY id DESC LIMIT 1", (mode,)).fetchone()
    t1 = json.loads(m["team1_ids"] or "[]"); t2 = json.loads(m["team2_ids"] or "[]")
    if uid in t1 or uid in t2:
        return m["id"]
    if len(t1) <= len(t2) and len(t1) < 5:
        t1.append(uid)
    elif len(t2) < 5:
        t2.append(uid)
    else:
        db.execute("INSERT INTO matches(mode,status,created_at,team1_ids,team2_ids,queued_at) VALUES(?,?,?,?,?,?)",
                   (mode, "searching", now, json.dumps([uid]), "[]", json.dumps({str(uid): now})))
        db.commit()
        return db.execute("SELECT last_insert_rowid()").fetchone()[0]
    queued = json.loads(m["queued_at"] or "{}")
    queued[str(uid)] = now
    db.execute("UPDATE matches SET team1_ids=?,team2_ids=?,queued_at=? WHERE id=?", (json.dumps(t1), json.dumps(t2), json.dumps(queued), m["id"]))
    if len(t1) + len(t2) >= cfg_int("queue_size", 10):
        db.execute("UPDATE matches SET status='found', found_at=? WHERE id=?", (now, m["id"]))
    db.commit()
    return m["id"]


def _my_match(db, tid):
    """Текущий активный матч/очередь игрока (источник правды для кнопки «Вернуться в матч»)."""
    rows = db.execute("SELECT * FROM matches WHERE status NOT IN ('finished','cancelled') ORDER BY id DESC").fetchall()
    for m in rows:
        t1 = json.loads(m["team1_ids"] or "[]"); t2 = json.loads(m["team2_ids"] or "[]")
        if tid in t1 or tid in t2:
            return {"id": m["id"], "status": m["status"], "mode": m["mode"]}
    return None


# ---- search/match (Step 2) ----
def _match_to_dict(m, db, viewer_id=None):
    t1 = json.loads(m["team1_ids"] or "[]")
    t2 = json.loads(m["team2_ids"] or "[]")
    confirmed = json.loads(m["confirmed_ids"] or "[]")
    def detail(ids):
        out = []
        for uid in ids:
            u = db.execute("SELECT nick,elo,level,avatar,is_bot,equipped_bg,equipped_deco,equipped_frame_color FROM users WHERE telegram_id=?", (uid,)).fetchone()
            out.append({
                "telegram_id": uid,
                "nick": u["nick"] if u else "?",
                "elo": u["elo"] if u else 0,
                "level": u["level"] if u else 1,
                "avatar": (u["avatar"] if u else "") or "",
                "is_bot": bool(u["is_bot"]) if u and "is_bot" in u.keys() else False,
                "equipped_bg": (u["equipped_bg"] if u and "equipped_bg" in u.keys() else "") or "",
                "equipped_deco": (u["equipped_deco"] if u and "equipped_deco" in u.keys() else "") or "",
                "equipped_frame_color": (u["equipped_frame_color"] if u and "equipped_frame_color" in u.keys() else "") or "",
            })
        return out
    _code_at = m["code_at"] if "code_at" in m.keys() else None
    queued_at_map = json.loads(m["queued_at"] or "{}")
    viewer_queued_at = None
    if viewer_id is not None:
        viewer_queued_at = queued_at_map.get(str(viewer_id))
    return {
        "teams_detail": {"team1": detail(t1), "team2": detail(t2)},
        "map_pool": get_map_pool(),
        "server_now": int(time.time()),
        "id": m["id"],
        "mode": m["mode"],
        "status": m["status"],
        "team1": t1,
        "team2": t2,
        "confirmed": confirmed,
        "map": m["map"],
        "side": m["side"],
        "host_id": m["host_id"],
        "room_code": m["room_code"],
        "code_at": m["code_at"],
        "results_open_at": m["results_open_at"],
        "started_at": m["started_at"] if "started_at" in m.keys() else None,
        "vote_map_team": (m["vote_map_team"] if "vote_map_team" in m.keys() and m["vote_map_team"] else 1),
        "start_available_at": (_code_at + _start_delay(m)) if _code_at else None,
        "helper_transfer_at": m["helper_transfer_at"],
        "map_vote_at": m["map_vote_at"] if "map_vote_at" in m.keys() else None,
        "side_vote_at": m["side_vote_at"] if "side_vote_at" in m.keys() else None,
        "submitted_count": db.execute("SELECT COUNT(*) c FROM match_players WHERE match_id=?", (m["id"],)).fetchone()["c"] if m["id"] else 0,
        "verify_at": ((m["results_open_at"] + (5 if ("is_test" in m.keys() and m["is_test"]) else 120)) if ("results_open_at" in m.keys() and m["results_open_at"]) else None),
        "my_submitted": bool(db.execute("SELECT 1 FROM match_players WHERE match_id=? AND user_id=?", (m["id"], viewer_id)).fetchone()) if viewer_id else False,
        "my_elo_delta": (db.execute("SELECT COALESCE(SUM(delta),0) s FROM elo_log WHERE match_id=? AND user_id=?", (m["id"], viewer_id)).fetchone()["s"] if viewer_id else 0),
        "support_ticket_id": support_ticket_of(db, m["id"], viewer_id),
        "map_votes": json.loads(m["map_votes"] or "{}"),
        "side_votes": json.loads(m["side_votes"] or "{}"),
        "winner_team": m["winner_team"],
        "elo_applied": m["elo_applied"],
        "cancel_reason": m["cancel_reason"],
        "helper_id": m["helper_id"],
        "helper_nick": helper_nick_of(db, m["helper_id"]),
        "helper_result": m["helper_result"],
        "helper_comment": m["helper_comment"],
        "created_at": m["created_at"],
        "found_at": m["found_at"] if "found_at" in m.keys() else None,
        "confirm_deadline_at": (m["found_at"] + cfg_int("confirm_timeout", 30)) if ("found_at" in m.keys() and m["found_at"]) else None,
        "queued_at": viewer_queued_at,
        "is_test": bool(m["is_test"]) if "is_test" in m.keys() and m["is_test"] is not None else False,
    }


@bp.route("/api/match/join", methods=["POST"])
def match_join():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, demo=True)
    # ТЗ: поиск/матчи блокирует бан. Admin/developer не блокируются.
    if not has_role(role, "admin") and is_banned(tid):
        return _json(False, error="banned"), 403
    data = request.get_json(silent=True) or {}
    mode = data.get("mode", "Обычная")
    db = get_db()
    # кулдаун за неподтверждение прошлого матча
    if not has_role(role, "admin"):
        cd = db.execute("SELECT until FROM queue_cooldowns WHERE user_id=?", (tid,)).fetchone()
        if cd and int(cd["until"] or 0) > int(time.time()):
            return _json(False, error="queue_cooldown"), 403
    # cannot be in queue and match
    active = db.execute("SELECT 1 FROM matches WHERE status NOT IN ('finished','cancelled') AND (team1_ids LIKE ? OR team2_ids LIKE ?)", (f"%{tid}%", f"%{tid}%")).fetchone()
    if active:
        return _json(False, error="already_in_match"), 409
    # find existing searching (not test) match with same mode and space
    m = db.execute("SELECT * FROM matches WHERE status='searching' AND mode=? AND is_test=0 ORDER BY id DESC LIMIT 1", (mode,)).fetchone()
    if not m:
        db.execute("INSERT INTO matches(mode,status,created_at,team1_ids,team2_ids,is_test) VALUES(?,?,?,?,?,0)", (mode, "searching", int(time.time()), "[]", "[]"))
        db.commit()
        m = db.execute("SELECT * FROM matches WHERE status='searching' AND mode=? AND is_test=0 ORDER BY id DESC LIMIT 1", (mode,)).fetchone()
    t1 = json.loads(m["team1_ids"] or "[]")
    t2 = json.loads(m["team2_ids"] or "[]")
    if tid in t1 or tid in t2:
        queued0 = json.loads(m["queued_at"] or "{}")
        if str(tid) not in queued0:
            queued0[str(tid)] = int(time.time())
            db.execute("UPDATE matches SET queued_at=? WHERE id=?", (json.dumps(queued0), m["id"]))
            db.commit()
            m = db.execute("SELECT * FROM matches WHERE id=?", (m["id"],)).fetchone()
        return _json(True, match=_match_to_dict(m, db, tid))
    # add to smaller team
    if len(t1) <= len(t2) and len(t1) < 5:
        t1.append(tid)
    elif len(t2) < 5:
        t2.append(tid)
    else:
        # create new match
        db.execute("INSERT INTO matches(mode,status,created_at,team1_ids,team2_ids,is_test) VALUES(?,?,?,?,?,0)", (mode, "searching", int(time.time()), json.dumps([tid]), "[]"))
        db.commit()
        m = db.execute("SELECT * FROM matches WHERE status='searching' AND mode=? AND is_test=0 ORDER BY id DESC LIMIT 1", (mode,)).fetchone()
    now = int(time.time())
    queued = json.loads(m["queued_at"] or "{}")
    if str(tid) not in queued:
        queued[str(tid)] = now
    db.execute("UPDATE matches SET team1_ids=?, team2_ids=?, queued_at=? WHERE id=?", (json.dumps(t1), json.dumps(t2), json.dumps(queued), m["id"]))
    # if 10 players -> found
    if len(t1) + len(t2) >= cfg_int("queue_size", 10):
        db.execute("UPDATE matches SET status='found', found_at=? WHERE id=?", (now, m["id"]))
    db.commit()
    try:
        audit(tid, "match_join", m["id"], None, {"mode": mode, "team": 1 if tid in t1 else 2})
    except Exception:
        pass
    m = db.execute("SELECT * FROM matches WHERE id=?", (m["id"],)).fetchone()
    return _json(True, match=_match_to_dict(m, db, tid))


@bp.route("/api/match/leave", methods=["POST"])
def match_leave():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    mid = data.get("match_id")
    db = get_db()
    if not mid:
        # find active match
        m = db.execute("SELECT * FROM matches WHERE status NOT IN ('finished','cancelled') AND (team1_ids LIKE ? OR team2_ids LIKE ?)", (f"%{tid}%", f"%{tid}%")).fetchone()
        if m:
            mid = m["id"]
    if not mid:
        return _json(True)
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m or m["status"] in ("finished", "cancelled"):
        return _json(False, error="cannot_leave"), 409
    t1all = json.loads(m["team1_ids"] or "[]"); t2all = json.loads(m["team2_ids"] or "[]")
    if tid not in t1all and tid not in t2all:
        return _json(True)
    t1 = [x for x in t1all if x != tid]
    t2 = [x for x in t2all if x != tid]
    queued = json.loads(m["queued_at"] or "{}")
    if str(tid) in queued:
        del queued[str(tid)]
    others = [u for u in t1all + t2all if u != tid]
    # Отмена полностью очищает состояние игрока на любой стадии до running:
    # searching — убрать (пустой матч удалить); found/confirming — откат в searching;
    # mapvote/side/host — матч отменён, остальные (подтвердившие) возвращаются в очередь.
    if m["status"] == "searching" and not t1 and not t2:
        db.execute("DELETE FROM matches WHERE id=?", (mid,))
    elif m["status"] in ("found", "confirming"):
        db.execute("UPDATE matches SET status='searching', found_at=NULL, confirmed_ids='[]', team1_ids=?,team2_ids=?,queued_at=? WHERE id=?", (json.dumps(t1), json.dumps(t2), json.dumps(queued), mid))
    elif m["status"] in ("mapvote", "side", "host", "running"):
        # Выход после старта/выбора: бан 15 минут (не админам и не ботам), матч отменён
        banned_until = None
        is_bot_row = db.execute("SELECT is_bot FROM users WHERE telegram_id=?", (tid,)).fetchone()
        if not has_role(role, "admin") and not (is_bot_row and is_bot_row["is_bot"]):
            banned_until = int(time.time()) + 900
            db.execute("INSERT INTO bans(user_id,reason,duration,expires_at,issued_by,status,ts) VALUES(?,?,?,?,?,?,?)",
                       (tid, "Вышел из матча", "15m", banned_until, tid, "active", int(time.time())))
            db.execute("UPDATE users SET is_banned=1 WHERE telegram_id=?", (tid,))
        db.execute("UPDATE matches SET status='cancelled', cancel_reason='player_left' WHERE id=?", (mid,))
        db.commit()
        confirmed = json.loads(m["confirmed_ids"] or "[]")
        for u in others:
            if u in confirmed or m["status"] == "running":
                _return_to_queue(db, u, m["mode"])
            try:
                notify(u, "match_cancelled", "Матч отменён", "Матч отменён: один из игроков покинул матч и получил своё наказание.", {"match_id": mid, "player_left": True}, 1)
            except Exception:
                pass
        _match_chat_system(db, mid, "Матч отменён: игрок покинул матч")
        audit(tid, "match_leave", mid, {"status": m["status"]}, {"cancelled": True, "banned_until": banned_until})
        if banned_until:
            try:
                notify(tid, "banned", "Бан за выход из матча", "Вы покинули матч и получили бан на 15 минут.", {"support": 1}, 1)
            except Exception:
                pass
        return _json(True, banned_until=banned_until)
    else:
        db.execute("UPDATE matches SET team1_ids=?,team2_ids=?,queued_at=? WHERE id=?", (json.dumps(t1), json.dumps(t2), json.dumps(queued), mid))
    db.commit()
    audit(tid, "match_leave", mid, {"status": m["status"]}, None)
    return _json(True)


@bp.route("/api/match/state")
def match_state():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, match=None)
    mid = request.args.get("match_id")
    db = get_db()
    if mid:
        m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    else:
        m = db.execute("SELECT * FROM matches WHERE status NOT IN ('finished','cancelled') AND (team1_ids LIKE ? OR team2_ids LIKE ?) ORDER BY id DESC LIMIT 1", (f"%{tid}%", f"%{tid}%")).fetchone()
        if m is None and request.args.get("active") != "1":
            # без active=1 отдаём и последний завершённый (экран «Итоги матча»)
            m = db.execute("SELECT * FROM matches WHERE status!='cancelled' AND (team1_ids LIKE ? OR team2_ids LIKE ?) ORDER BY id DESC LIMIT 1", (f"%{tid}%", f"%{tid}%")).fetchone()
    if not m:
        return _json(True, match=None)
    return _json(True, match=_match_to_dict(m, db, tid))


@bp.route("/api/match/confirm", methods=["POST"])
def match_confirm():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    # ТЗ: матчи блокирует бан. Admin/developer не блокируются.
    if not has_role(role, "admin") and is_banned(tid):
        return _json(False, error="banned"), 403
    data = request.get_json(silent=True) or {}
    mid = data.get("match_id")
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m or m["status"] not in ("found", "confirming"):
        return _json(False, error="bad_state"), 409
    confirmed = json.loads(m["confirmed_ids"] or "[]")
    if tid not in confirmed:
        confirmed.append(tid)
    t1 = json.loads(m["team1_ids"]); t2 = json.loads(m["team2_ids"])
    allp = t1 + t2
    new_status = "confirming"
    if len(confirmed) >= len(allp) and len(allp) > 0:
        new_status = "mapvote"
        now = int(time.time())
        db.execute("UPDATE matches SET map_vote_at=? WHERE id=? AND map_vote_at IS NULL", (now, mid))
        # assign host: максимальный ELO (опытный игрок), при равенстве — случайно
        if m["host_id"] is None:
            host = _pick_host(db, allp)
            db.execute("UPDATE matches SET host_id=? WHERE id=?", (host, mid))
            _hnick = db.execute("SELECT nick FROM users WHERE telegram_id=?", (host,)).fetchone()
            _match_chat_system(db, mid, "Хост выбран: " + ((_hnick["nick"] if _hnick else "?") or "?"))
    db.execute("UPDATE matches SET status=?, confirmed_ids=? WHERE id=?", (new_status, json.dumps(confirmed), mid))
    db.commit()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    return _json(True, match=_match_to_dict(m, db, tid))


def _match_chat_system(db, mid, text):
    try:
        db.execute("INSERT INTO match_chat(match_id,sender_id,role,text,system,ts) VALUES(?,?,?, ?,1,?)",
                   (mid, 0, "system", text, int(time.time())))
        db.commit()
    except Exception:
        pass


def _match_access(db, m, tid, role):
    if has_role(role, "helper"):
        return True
    t1 = json.loads(m["team1_ids"] or "[]"); t2 = json.loads(m["team2_ids"] or "[]")
    return tid in t1 or tid in t2


@bp.route("/api/match/<int:mid>/chat", methods=["GET"])
def match_chat_list(mid):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    if not _match_access(db, m, tid, role):
        return _json(False, error="forbidden"), 403
    try:
        since = int(request.args.get("since") or 0)
    except Exception:
        since = 0
    rows = db.execute("SELECT * FROM match_chat WHERE match_id=? AND id>? ORDER BY id ASC LIMIT 200", (mid, since)).fetchall()
    items = []
    for r in rows:
        nick = "Система"
        avatar = ""; frame_color = ""
        if r["sender_id"]:
            u = db.execute("SELECT nick,avatar,equipped_frame_color FROM users WHERE telegram_id=?", (r["sender_id"],)).fetchone()
            nick = u["nick"] if u else "?"
            avatar = (u["avatar"] if u else "") or ""
            frame_color = (u["equipped_frame_color"] if u else "") or ""
        items.append({"id": r["id"], "sender_id": r["sender_id"], "role": r["role"], "nick": nick, "avatar": avatar, "equipped_frame_color": frame_color, "text": r["text"], "system": int(r["system"] or 0), "ts": r["ts"]})
    return _json(True, items=items)


@bp.route("/api/match/<int:mid>/chat", methods=["POST"])
def match_chat_send(mid):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    if not has_role(role, "admin") and is_muted(tid):
        return _json(False, error="banned_or_muted"), 403
    data = request.get_json(silent=True) or {}
    text = str(data.get("text") or "")
    if not text.strip():
        return _json(False, error="empty"), 400
    if len(text) > 500:
        return _json(False, error="too_long"), 400
    if not rate_limit(f"msgsec:{tid}", 1, 1):
        return _json(False, error="rate_limit"), 429
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    if not _match_access(db, m, tid, role):
        return _json(False, error="forbidden"), 403
    db.execute("INSERT INTO match_chat(match_id,sender_id,role,text,system,ts) VALUES(?,?,?,?,0,?)",
               (mid, tid, role, text.strip(), int(time.time())))
    db.commit()
    return _json(True)


@bp.route("/api/match/vote_map", methods=["POST"])
def match_vote_map():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    mid = data.get("match_id"); vote = data.get("map")
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m or m["status"] != "mapvote":
        return _json(False, error="bad_state"), 409
    if vote not in get_map_pool():
        return _json(False, error="invalid_map"), 400
    _mt, _map_team, _side_team = _vote_teams(m)
    if tid not in _map_team:
        return _json(False, error="forbidden"), 403
    votes = json.loads(m["map_votes"] or "{}")
    votes[str(tid)] = vote
    db.execute("UPDATE matches SET map_votes=? WHERE id=?", (json.dumps(votes), mid))
    db.commit()
    # resolve if all map-team voted
    t1 = _map_team
    if all(str(u) in votes for u in t1) and len(t1) > 0:
        # pick map
        from collections import Counter
        c = Counter(votes[str(u)] for u in t1)
        if c:
            top = max(c.values())
            leaders = [mp for mp, n in c.items() if n == top]
            import random
            chosen = random.choice(leaders) if len(leaders) > 1 else leaders[0]
        else:
            import random
            pool = get_map_pool()
            chosen = random.choice(pool) if pool else "Dust2"
        now = int(time.time())
        db.execute("UPDATE matches SET map=?, status='side', side_vote_at=? WHERE id=?", (chosen, now, mid))
        db.commit()
    return _json(True)


@bp.route("/api/match/vote_side", methods=["POST"])
def match_vote_side():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    mid = data.get("match_id"); vote = data.get("side")
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m or m["status"] != "side":
        return _json(False, error="bad_state"), 409
    if vote not in ("КТ", "Т"):
        return _json(False, error="invalid_side"), 400
    _mt2, _map_team2, _side_team2 = _vote_teams(m)
    if tid not in _side_team2:
        return _json(False, error="forbidden"), 403
    votes = json.loads(m["side_votes"] or "{}")
    votes[str(tid)] = vote
    db.execute("UPDATE matches SET side_votes=? WHERE id=?", (json.dumps(votes), mid))
    db.commit()
    t2 = _side_team2
    if all(str(u) in votes for u in t2) and len(t2) > 0:
        from collections import Counter
        c = Counter(votes[str(u)] for u in t2)
        if c:
            top = max(c.values())
            leaders = [s for s, n in c.items() if n == top]
            import random
            chosen = random.choice(leaders) if len(leaders) > 1 else leaders[0]
        else:
            import random
            chosen = random.choice(["КТ", "Т"])
        now = int(time.time())
        deadline = now + cfg_int("host_code_timeout", 180)
        db.execute("UPDATE matches SET side=?, status='host', host_deadline_at=? WHERE id=?", (chosen, deadline, mid))
        db.commit()
    return _json(True)


@bp.route("/api/match/submit_code", methods=["POST"])
def match_submit_code():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    mid = data.get("match_id"); code = data.get("code")
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    # Код вводит только хост матча (A5). Админ-хост своих матчей — тоже хост, ему можно.
    if tid != m["host_id"]:
        return _json(False, error="not_host"), 403
    code = (str(code or "")).strip()
    if not code:
        return _json(False, error="code_required"), 400
    now = int(time.time())
    # Код введён: матч остаётся на стадии хоста до нажатия «Начать матч» (started_at ставит старт).
    db.execute("UPDATE matches SET room_code=?, code_at=?, host_deadline_at=NULL WHERE id=?", (code, now, mid))
    db.commit()
    # notify players
    for uid in json.loads(m["team1_ids"]) + json.loads(m["team2_ids"]):
        notify(uid, "match_code", "Код комнаты", code, {"match_id": mid}, 0)
    _match_chat_system(db, mid, "Код введён")
    return _json(True)


@bp.route("/api/match/start", methods=["POST"])
def match_start():
    """Хост нажимает «Начать матч»: started_at=now, итоги откроются через result_delay_minutes."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    mid = data.get("match_id")
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    if tid != m["host_id"]:
        return _json(False, error="not_host"), 403
    if m["status"] == "running" and "started_at" in m.keys() and m["started_at"]:
        return _json(True, unchanged=True)
    if m["status"] != "host" or not m["room_code"]:
        return _json(False, error="bad_state"), 409
    now = int(time.time())
    avail_at = (m["code_at"] or now) + _start_delay(m)
    if now < avail_at:
        return _json(False, error="start_locked", wait_sec=avail_at - now), 409
    delay = cfg_int("bot_results_delay", 5) if ("is_test" in m.keys() and m["is_test"]) else cfg_int("result_delay_minutes", 8) * 60
    db.execute("UPDATE matches SET status='running', started_at=?, results_open_at=? WHERE id=?", (now, now + delay, mid))
    db.commit()
    _match_chat_system(db, mid, "Матч начался")
    for uid in json.loads(m["team1_ids"]) + json.loads(m["team2_ids"]):
        notify(uid, "match_started", "Матч начался", "Карта: " + (m["map"] or "—"), {"match_id": mid}, 1)
    audit(tid, "match_start", mid, None, {"started_at": now})
    return _json(True)


@bp.route("/api/match/results", methods=["POST"])
def match_results():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    mid = data.get("match_id")
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    # Строго по серверному времени: раньше started_at+result_delay_minutes итоги не принимаются.
    if m["status"] != "running" or ("started_at" in m.keys() and not m["started_at"]):
        return _json(False, error="results_not_open"), 409
    if int(time.time()) < (m["results_open_at"] or 0):
        return _json(False, error="results_not_open"), 409
    if data.get("result") not in ("win", "lose"):
        return _json(False, error="invalid_result"), 400
    def _kd(v):
        if isinstance(v, bool):
            return None
        try:
            iv = int(v)
        except (TypeError, ValueError):
            return None
        return iv if 0 <= iv <= 99 else None
    stats_text = str(data.get("stats_text") or "").strip()[:2000]
    kills = _kd(data.get("kills")); deaths = _kd(data.get("deaths"))
    # Авторазбор вставленной статистики: K/D можно не вводить вручную
    if stats_text:
        try:
            import re as _re
            _s = stats_text.replace(",", ".")
            _km = _re.search(r"(?:убийств\w*|kills?|фраги?|\bk\b)\s*[:=\-]?\s*(\d{1,3})", _s, _re.I)
            _dm = _re.search(r"(?:смерт\w*|deaths?|смерти?|\bd\b)\s*[:=\-]?\s*(\d{1,3})", _s, _re.I)
            _pk = _pd = None
            if _km: _pk = int(_km.group(1))
            if _dm: _pd = int(_dm.group(1))
            if _pk is None or _pd is None:
                _pair = _re.search(r"\b(\d{1,3})\s*[/:;\-]\s*(\d{1,3})\b", _s)
                if _pair:
                    if _pk is None: _pk = int(_pair.group(1))
                    if _pd is None: _pd = int(_pair.group(2))
            if kills is None and _pk is not None and 0 <= _pk <= 99: kills = _pk
            if deaths is None and _pd is not None and 0 <= _pd <= 99: deaths = _pd
        except Exception:
            pass
    if kills is None or deaths is None:
        return _json(False, error="invalid_kd"), 400
    screenshot = data.get("screenshot")
    is_test_m = "is_test" in m.keys() and m["is_test"]
    if not is_test_m:
        if not screenshot:
            return _json(False, error="screenshot_required"), 400
        if not str(screenshot).startswith("/uploads/"):
            return _json(False, error="invalid_screenshot"), 400
    # Антифрод: невозможная/подозрительная статистика или расхождение с текстом → ручная проверка хелпером
    flagged = 0
    _reasons = []
    if stats_text:
        try:
            _st_parsed = None
            import re as _re2
            _km2 = _re2.search(r"(?:убийств\w*|kills?|фраги?|\bk\b)\s*[:=\-]?\s*(\d{1,3})", stats_text, _re.I)
            _dm2 = _re2.search(r"(?:смерт\w*|deaths?|смерти?|\bd\b)\s*[:=\-]?\s*(\d{1,3})", stats_text, _re.I)
            if _km2 and _dm2:
                if int(_km2.group(1)) != kills or int(_dm2.group(1)) != deaths:
                    flagged = 1; _reasons.append("kd_mismatch_text")
        except Exception:
            pass
    if kills + deaths > 150: flagged = 1; _reasons.append("too_many_rounds")
    if deaths == 0 and kills >= 30: flagged = 1; _reasons.append("zero_deaths_high_kills")
    if deaths > 0 and (kills / deaths) > 8: flagged = 1; _reasons.append("extreme_kd")
    if is_test_m: flagged = 0
    db.execute("""INSERT INTO match_players(match_id,user_id,team,kills,deaths,submitted_result,screenshot_path,submitted_at,stats_text,flagged)
                  VALUES(?,?,?,?,?,?,?,?,?,?)
                  ON CONFLICT(match_id,user_id) DO UPDATE SET kills=excluded.kills, deaths=excluded.deaths, submitted_result=excluded.submitted_result, screenshot_path=excluded.screenshot_path, submitted_at=excluded.submitted_at, stats_text=excluded.stats_text, flagged=excluded.flagged""",
              (mid, tid, 1 if tid in json.loads(m["team1_ids"]) else 2, kills, deaths, 1 if data.get("result") == "win" else 0, screenshot, int(time.time()), stats_text, flagged))
    db.commit()
    if flagged:
        try:
            audit(tid, "match_result_antifraud", mid, None, {"reasons": _reasons, "kills": kills, "deaths": deaths})
        except Exception:
            pass
    return _json(True, flagged=bool(flagged))


@bp.route("/api/match/<int:mid>/helper", methods=["POST"])
def match_helper_resolve(mid):
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    winner = data.get("winner_team")  # 1 or 2
    comment = data.get("comment", "")
    # apply elo if not applied
    if not m["elo_applied"]:
        _apply_match_elo(db, m, winner, tid, "helper")
    db.execute("UPDATE matches SET status='finished', winner_team=?, helper_id=?, helper_result=?, helper_comment=?, helper_changed_at=? WHERE id=?",
               (winner, tid, winner, comment, int(time.time()), mid))
    db.commit()
    # notify players
    for uid in json.loads(m["team1_ids"]) + json.loads(m["team2_ids"]):
        try:
            _d2 = db.execute("SELECT COALESCE(SUM(delta),0) s FROM elo_log WHERE match_id=? AND user_id=?", (mid, uid)).fetchone()["s"]
        except Exception:
            _d2 = 0
        _win2 = (winner == 1 and uid in json.loads(m["team1_ids"] or "[]")) or (winner == 2 and uid in json.loads(m["team2_ids"] or "[]"))
        _map2 = m["map"] or "—"
        notify(uid, "match_result", ("Выиграли" if _win2 else "Проиграли") + " · " + _map2, "Матч #%d · ELO %+d%s" % (mid, int(_d2 or 0), (" · Хелпер: " + comment) if comment else " · Вердикт хелпера"), {"match_id": mid, "win": _win2, "elo_delta": int(_d2 or 0), "map": m["map"]}, 1)
    return _json(True)


@bp.route("/api/match/<int:mid>/helper/take", methods=["POST"])
def match_helper_take(mid):
    """Хелпер берёт матч «на проверке» себе (status остаётся helper)."""
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    if m["helper_id"] and m["helper_id"] != tid:
        return _json(False, error="already_taken"), 409
    db.execute("UPDATE matches SET helper_id=? WHERE id=?", (tid, mid))
    db.commit()
    audit(tid, "match_take", mid, None, {"helper_id": tid})
    return _json(True)


@bp.route("/api/match/<int:mid>/cancel", methods=["POST"])
def match_helper_cancel(mid):
    """Хелпер отменяет матч с причиной: ELO +0, всем уведомление с причиной и подсказкой про обжалование."""
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo_readonly"), 403
    data = request.get_json(silent=True) or {}
    reason = str(data.get("reason") or "").strip()
    if not reason:
        return _json(False, error="reason_required"), 400
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    if m["status"] == "cancelled":
        return _json(False, error="bad_state"), 409
    # Завершённый матч: сначала откатить уже начисленное ELO по elo_log (игрокам в итоге +0)
    if m["status"] == "finished" and m["elo_applied"]:
        _t1 = json.loads(m["team1_ids"] or "[]"); _t2 = json.loads(m["team2_ids"] or "[]")
        for lg in db.execute("SELECT user_id,delta FROM elo_log WHERE match_id=?", (mid,)).fetchall():
            urow = db.execute("SELECT elo FROM users WHERE telegram_id=?", (lg["user_id"],)).fetchone()
            if not urow:
                continue
            db.execute("UPDATE users SET elo=?, level=? WHERE telegram_id=?", (urow["elo"] - lg["delta"], elo_to_level(urow["elo"] - lg["delta"]), lg["user_id"]))
            db.execute("UPDATE user_stats SET matches=max(matches-1,0), wins=max(wins-?,0) WHERE user_id=?",
                       (1 if (m["winner_team"] == 1 and lg["user_id"] in _t1) or (m["winner_team"] == 2 and lg["user_id"] in _t2) else 0, lg["user_id"]))
        db.execute("DELETE FROM elo_log WHERE match_id=?", (mid,))
        db.execute("UPDATE matches SET elo_applied=0 WHERE id=?", (mid,))
    db.execute("UPDATE matches SET status='cancelled', cancel_reason=?, helper_id=COALESCE(helper_id,?) WHERE id=?",
               ("helper_cancel: " + reason, tid, mid))
    db.commit()
    audit(tid, "match_cancel", mid, {"status": m["status"]}, {"reason": reason})
    _match_chat_system(db, mid, "Матч отменён хелпером: " + reason)
    for uid in json.loads(m["team1_ids"] or "[]") + json.loads(m["team2_ids"] or "[]"):
        notify(uid, "match_cancelled", "Матч отменён",
               "Матч отменён по вердикту хелперов. Причина: " + reason + ". Думаете, это ошибка? Вы можете это обжаловать в поддержке. ELO за этот матч: +0.",
               {"match_id": mid, "support": 1}, 1)
    return _json(True)


@bp.route("/api/me/history")
def me_history():
    """История завершённых матчей игрока (включая тестовые — для проверки)."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    # Берём только матчи этого игрока (раньше LIMIT 80 применялся ко всем игрокам и резал историю).
    rows = db.execute(
        "SELECT * FROM matches m WHERE m.status='finished' AND ("
        "EXISTS (SELECT 1 FROM match_players mp WHERE mp.match_id=m.id AND mp.user_id=?) OR "
        "EXISTS (SELECT 1 FROM elo_log el WHERE el.match_id=m.id AND el.user_id=?)"
        ") ORDER BY m.id DESC LIMIT 80",
        (tid, tid),
    ).fetchall()
    items = []
    for m in rows:
        try:
            t1 = json.loads(m["team1_ids"] or "[]")
            t2 = json.loads(m["team2_ids"] or "[]")
        except Exception:
            continue
        team = 1 if tid in t1 else (2 if tid in t2 else None)
        mp = db.execute("SELECT team,kills,deaths FROM match_players WHERE match_id=? AND user_id=?", (m["id"], tid)).fetchone()
        if team is None:
            if not mp:
                continue
            team = mp["team"]
        logs = db.execute(
            "SELECT delta,before_elo,after_elo FROM elo_log WHERE match_id=? AND user_id=? ORDER BY id",
            (m["id"], tid),
        ).fetchall()
        delta = sum((lg["delta"] or 0) for lg in logs)
        after_elo = logs[-1]["after_elo"] if logs and logs[-1]["after_elo"] is not None else None
        before_elo = logs[0]["before_elo"] if logs and logs[0]["before_elo"] is not None else None
        won = None
        if m["winner_team"] in (1, 2, "1", "2"):
            won = int(m["winner_team"]) == team
        items.append({
            "id": m["id"], "mode": m["mode"], "map": m["map"], "is_test": bool(m["is_test"]),
            "won": won, "elo_delta": delta,
            "elo_before": before_elo, "after_elo": after_elo,
            "kills": (mp["kills"] if mp and mp["kills"] is not None else None),
            "deaths": (mp["deaths"] if mp and mp["deaths"] is not None else None),
            "finished_at": m["created_at"],
        })
    return _json(True, items=items)


@bp.route("/api/admin/match/delete", methods=["POST"])
def admin_match_delete():
    """Удаление завершённого матча (только developer): полный откат результатов —
    эло по elo_log, статистика, K/D, карта, записи match_players и elo_log, уведомления."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo" or not is_developer_id(tid, role):
        return _json(False, error="forbidden"), 403
    data = request.get_json(silent=True) or {}
    mid = data.get("match_id")
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    if m["status"] not in ("finished", "cancelled"):
        return _json(False, error="bad_state"), 409
    # откат эло и статистики по elo_log (реальные матчи писали туда даже при калибровке с delta=0)
    for lg in db.execute("SELECT user_id,delta,after_elo,before_elo FROM elo_log WHERE match_id=?", (mid,)).fetchall():
        uid = lg["user_id"]
        urow = db.execute("SELECT elo FROM users WHERE telegram_id=?", (uid,)).fetchone()
        if urow:
            new_before = max(100, lg["before_elo"] or 0)
            db.execute("UPDATE users SET elo=?, level=? WHERE telegram_id=?", (new_before, elo_to_level(new_before), uid))
        st = db.execute("SELECT matches,wins FROM user_stats WHERE user_id=?", (uid,)).fetchone()
        if st:
            was_win = 1 if (lg["delta"] or 0) > 0 else 0
            db.execute("UPDATE user_stats SET matches=MAX(matches-1,0), wins=MAX(wins-?,0), calibrated_matches=MAX(calibrated_matches-1,0) WHERE user_id=?", (was_win, uid))
    mrow = db.execute("SELECT map FROM matches WHERE id=?", (mid,)).fetchone()
    if mrow and mrow["map"]:
        for p in db.execute("SELECT user_id,team FROM match_players WHERE match_id=?", (mid,)).fetchall():
            won = 1 if (m["winner_team"] in (1, 2, "1", "2") and int(m["winner_team"]) == p["team"]) else 0
            db.execute("UPDATE map_stats SET matches=MAX(matches-1,0), wins=MAX(wins-?,0) WHERE user_id=? AND map=?", (won, p["user_id"], mrow["map"]))
    # откат K/D из match_players
    for p in db.execute("SELECT user_id,kills,deaths FROM match_players WHERE match_id=?", (mid,)).fetchall():
        db.execute("UPDATE user_stats SET kills=MAX(kills-?,0), deaths=MAX(deaths-?,0) WHERE user_id=?", (p["kills"] or 0, p["deaths"] or 0, p["user_id"]))
    db.execute("DELETE FROM match_players WHERE match_id=?", (mid,))
    db.execute("DELETE FROM elo_log WHERE match_id=?", (mid,))
    db.execute("DELETE FROM notifications WHERE data_json LIKE ?", ('%"match_id":' + str(mid) + '%',))
    db.execute("DELETE FROM matches WHERE id=?", (mid,))
    db.commit()
    audit(tid, "match_delete", mid, {"status": m["status"]}, {"deleted": True})
    return _json(True)


@bp.route("/api/matches/history")
def matches_history():
    """История матчей для хелпера: активные + завершённые (без тестовых в завершённых)."""
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    rows = db.execute("SELECT * FROM matches WHERE status!='cancelled' ORDER BY id DESC LIMIT 100").fetchall()
    items = []
    for m in rows:
        pass  # тестовые матчи в истории показываем (помечены «Тест»)
        d = _match_to_dict(m, db, tid)
        items.append({k: d[k] for k in ("id", "mode", "status", "map", "side", "host_id", "winner_team", "helper_id", "helper_nick", "started_at", "created_at", "is_test", "submitted_count") if k in d})
        items[-1]["teams_detail"] = d["teams_detail"]
        items[-1]["confirmed_count"] = len(json.loads(m["confirmed_ids"] or "[]"))
    return _json(True, items=items)


def _elo_delta(before_elo, won):
    """ELO по уровню игрока (независимо от K/D): ур. 1-7 победа +45..60 / поражение -20..30;
    ур. 8-10 победа +15..30 / поражение -20..35. Значение внутри диапазона случайно."""
    import random as _rnd
    lvl = elo_to_level(before_elo)
    if lvl <= 7:
        return _rnd.randint(45, 60) if won else -_rnd.randint(20, 30)
    return _rnd.randint(15, 30) if won else -_rnd.randint(20, 35)


def _in_calib(db_or_conn, uid):
    r = db_or_conn.execute("SELECT calibrated_matches,matches FROM user_stats WHERE user_id=?", (uid,)).fetchone()
    if r is None:
        return True
    return (r["calibrated_matches"] or 0) < 10 and (r["matches"] or 0) < 10


def _apply_match_elo(db, m, winner_team, changed_by, reason):
    # Тестовые матчи теперь тоже регистрируются (статистика/эло/калибровка) — помечены «Тест» в истории.
    t1 = json.loads(m["team1_ids"]); t2 = json.loads(m["team2_ids"])
    def _apply(uid, team):
        before = db.execute("SELECT elo FROM users WHERE telegram_id=?", (uid,)).fetchone()["elo"]
        in_calib = _in_calib(db, uid)
        won = (team == winner_team)
        delta = 0 if in_calib else _elo_delta(before, won)
        after = max(100, before + delta)
        if not in_calib:
            db.execute("UPDATE users SET elo=?, level=? WHERE telegram_id=?", (after, elo_to_level(after), uid))
        db.execute("INSERT INTO elo_log(match_id,user_id,before_elo,after_elo,delta,reason,changed_by,ts) VALUES(?,?,?,?,?,?,?,?)",
                   (m["id"], uid, before, after, delta, reason, changed_by, int(time.time())))
        db.execute("INSERT OR IGNORE INTO user_stats(user_id) VALUES(?)", (uid,))
        if _in_calib(db, uid):
            db.execute("UPDATE user_stats SET matches=matches+1, wins=wins+?, calibrated_matches=MIN(calibrated_matches+1,10) WHERE user_id=?", (1 if won else 0, uid))
        else:
            db.execute("UPDATE user_stats SET matches=matches+1, wins=wins+? WHERE user_id=?", (1 if won else 0, uid))
        # K/D и карта: забираем из сдачи результатов (match_players) и map_stats
        mp = db.execute("SELECT kills,deaths FROM match_players WHERE match_id=? AND user_id=?", (m["id"], uid)).fetchone()
        if mp:
            db.execute("UPDATE user_stats SET kills=kills+?, deaths=deaths+? WHERE user_id=?", (mp["kills"] or 0, mp["deaths"] or 0, uid))
        if m["map"]:
            db.execute("INSERT OR IGNORE INTO map_stats(user_id,map,matches,wins) VALUES(?,?,0,0)", (uid, m["map"]))
            db.execute("UPDATE map_stats SET matches=matches+1, wins=wins+? WHERE user_id=? AND map=?", (1 if won else 0, uid, m["map"]))
    for uid in t1:
        _apply(uid, 1)
    for uid in t2:
        _apply(uid, 2)
    db.execute("UPDATE matches SET elo_applied=1 WHERE id=?", (m["id"],))
    db.commit()


def _cancel_player_matches(db, target, reason="player_banned"):
    """При бане навсегда все активные матчи игрока отменяются, остальные получают уведомление."""
    rows = db.execute("SELECT * FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall()
    cancelled = 0
    for m in rows:
        t1 = json.loads(m["team1_ids"] or "[]"); t2 = json.loads(m["team2_ids"] or "[]")
        if target not in t1 and target not in t2:
            continue
        db.execute("UPDATE matches SET status='cancelled', cancel_reason=? WHERE id=?", (reason, m["id"]))
        cancelled += 1
        for uid in t1 + t2:
            if uid != target:
                notify(uid, "match_cancelled", "Матч отменён", "Игрок вашей команды забанен навсегда", {"match_id": m["id"]}, 1)
    if cancelled:
        db.commit()
    return cancelled


@bp.route("/api/matches/active")
def matches_active():
    """Активные матчи для админ-панели матча (live-статус, голоса, хост)."""
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    rows = db.execute("SELECT * FROM matches WHERE status NOT IN ('finished','cancelled') ORDER BY id DESC LIMIT 20").fetchall()
    items = []
    for m in rows:
        d = _match_to_dict(m, db, None)
        items.append({k: d[k] for k in ("id", "mode", "status", "map", "side", "host_id", "room_code", "winner_team", "created_at", "found_at", "map_pool", "is_test") if k in d})
        items[-1]["teams_detail"] = d["teams_detail"]
        items[-1]["confirmed_count"] = len(json.loads(m["confirmed_ids"] or "[]"))
        items[-1]["map_votes"] = json.loads(m["map_votes"] or "{}")
        items[-1]["side_votes"] = json.loads(m["side_votes"] or "{}")
        items[-1]["host_deadline_at"] = m["host_deadline_at"] if "host_deadline_at" in m.keys() else None
        items[-1]["results_open_at"] = m["results_open_at"]
    return _json(True, items=items)


@bp.route("/api/matches/archive")
def matches_archive():
    """Архив завершённых матчей для хелпера (смена результата — отдельным эндпоинтом ниже)."""
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    rows = db.execute("SELECT * FROM matches WHERE status='finished' AND COALESCE(is_test,0)=0 ORDER BY id DESC LIMIT 50").fetchall()
    items = []
    for m in rows:
        def players(ids_json):
            out = []
            for uid in json.loads(ids_json or "[]"):
                u = db.execute("SELECT nick,elo FROM users WHERE telegram_id=?", (uid,)).fetchone()
                out.append({"telegram_id": uid, "nick": u["nick"] if u else "?", "elo": u["elo"] if u else 0})
            return out
        items.append({"id": m["id"], "mode": m["mode"], "map": m["map"], "side": m["side"],
                      "winner_team": m["winner_team"], "created_at": m["created_at"],
                      "elo_applied": m["elo_applied"],
                      "team1": players(m["team1_ids"]), "team2": players(m["team2_ids"])})
    return _json(True, items=items)


@bp.route("/api/matches/<int:mid>/result", methods=["POST"])
def match_change_result(mid):
    """Хелпер меняет результат матча из архива: откат старого ELO (по elo_log delta), начисление нового — один раз."""
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    try:
        winner = int(data.get("winner_team"))
    except (TypeError, ValueError):
        return _json(False, error="bad_state"), 400
    if winner not in (1, 2):
        return _json(False, error="bad_state"), 400
    db = get_db()
    m = db.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    if m["status"] != "finished":
        return _json(False, error="bad_state"), 409
    old_winner = m["winner_team"]
    if old_winner == winner:
        return _json(True, unchanged=True)
    t1 = json.loads(m["team1_ids"] or "[]"); t2 = json.loads(m["team2_ids"] or "[]")
    if m["elo_applied"]:
        logs = db.execute("SELECT user_id,delta FROM elo_log WHERE match_id=?", (mid,)).fetchall()
        for lg in logs:
            urow = db.execute("SELECT elo FROM users WHERE telegram_id=?", (lg["user_id"],)).fetchone()
            if not urow:
                continue
            new_elo = urow["elo"] - lg["delta"]
            db.execute("UPDATE users SET elo=?, level=? WHERE telegram_id=?", (new_elo, elo_to_level(new_elo), lg["user_id"]))
            db.execute("UPDATE user_stats SET matches=max(matches-1,0), wins=max(wins-?,0) WHERE user_id=?",
                       (1 if (old_winner == 1 and lg["user_id"] in t1) or (old_winner == 2 and lg["user_id"] in t2) else 0, lg["user_id"]))
        db.execute("DELETE FROM elo_log WHERE match_id=?", (mid,))
        db.execute("UPDATE matches SET elo_applied=0 WHERE id=?", (mid,))
        db.commit()
    _apply_match_elo(db, m, winner, tid, "helper_change")
    db.execute("UPDATE matches SET winner_team=?, helper_id=?, helper_result=?, helper_comment=?, helper_changed_at=? WHERE id=?",
               (winner, tid, winner, data.get("comment", ""), int(time.time()), mid))
    db.commit()
    audit(tid, "match_result_change", mid, {"winner_team": old_winner}, {"winner_team": winner})
    for uid in t1 + t2:
        try:
            _winm = (winner == 1 and uid in t1) or (winner == 2 and uid in t2)
            _dm = db.execute("SELECT COALESCE(SUM(delta),0) s FROM elo_log WHERE match_id=? AND user_id=?", (mid, uid)).fetchone()["s"]
        except Exception:
            _winm = False; _dm = 0
        _mapm = m["map"] or "—"
        notify(uid, "match_result", ("Выиграли" if _winm else "Проиграли") + " · " + _mapm, "Матч #%d · ELO %+d · Вердикт хелпера" % (mid, int(_dm or 0)), {"match_id": mid, "win": _winm, "elo_delta": int(_dm or 0), "map": m["map"]}, 1)
    return _json(True)


# ---- complaints ----
@bp.route("/api/complaints", methods=["POST"])
def complaint_create():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    # ТЗ: жалобы блокируют бан и мут. Admin/developer не блокируются.
    if not has_role(role, "admin") and (is_banned(tid) or is_muted(tid)):
        return _json(False, error="banned_or_muted"), 403
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    match_id = data.get("match_id")
    db = get_db()
    # one active complaint per pair
    existing = db.execute("SELECT 1 FROM complaints WHERE reporter_id=? AND target_id=? AND match_id IS ? AND status='active'", (tid, target, match_id)).fetchone()
    if existing:
        return _json(False, error="duplicate"), 409
    db.execute("INSERT INTO complaints(reporter_id,target_id,match_id,reason,comment,screenshot,status,ts) VALUES(?,?,?,?,?,?,?,?)",
               (tid, target, match_id, data.get("reason"), data.get("comment"), data.get("screenshot"), "active", int(time.time())))
    db.commit()
    return _json(True)


@bp.route("/api/complaints")
def complaints_list():
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    status = request.args.get("status", "active")
    db = get_db()
    rows = db.execute("SELECT * FROM complaints WHERE status=? ORDER BY ts DESC LIMIT 100", (status,)).fetchall()
    items = [{"id": r["id"], "reporter_id": r["reporter_id"], "target_id": r["target_id"], "match_id": r["match_id"], "reason": r["reason"], "comment": r["comment"], "screenshot": r["screenshot"], "status": r["status"], "taken_by": r["taken_by"], "resolution": r["resolution"], "ts": r["ts"]} for r in rows]
    return _json(True, items=items)


@bp.route("/api/complaints/<int:cid>/take", methods=["POST"])
def complaint_take(cid):
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    c = db.execute("SELECT * FROM complaints WHERE id=?", (cid,)).fetchone()
    if not c:
        return _json(False, error="not_found"), 404
    if c["taken_by"] and c["taken_by"] != tid and not has_role(role, "admin"):
        return _json(False, error="already_taken"), 409
    if c["status"] != "active":
        return _json(False, error="bad_state"), 409
    db.execute("UPDATE complaints SET taken_by=? WHERE id=?", (tid, cid))
    db.commit()
    audit(tid, "complaint_take", cid, None, None)
    return _json(True)


def _complaint_access(db, c, tid, role):
    return c["reporter_id"] == tid or has_role(role, "helper")


@bp.route("/api/complaints/<int:cid>/messages", methods=["GET"])
def complaint_messages(cid):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[], complaint=None)
    db = get_db()
    c = db.execute("SELECT * FROM complaints WHERE id=?", (cid,)).fetchone()
    if not c:
        return _json(False, error="not_found"), 404
    if not _complaint_access(db, c, tid, role):
        return _json(False, error="forbidden"), 403
    rep = db.execute("SELECT nick,avatar,equipped_frame_color FROM users WHERE telegram_id=?", (c["reporter_id"],)).fetchone()
    tgt = db.execute("SELECT nick,avatar,equipped_frame_color FROM users WHERE telegram_id=?", (c["target_id"],)).fetchone()
    rows = db.execute("SELECT * FROM complaint_messages WHERE complaint_id=? ORDER BY id ASC LIMIT 300", (cid,)).fetchall()
    items = []
    for r in rows:
        u = db.execute("SELECT nick,avatar,equipped_frame_color FROM users WHERE telegram_id=?", (r["sender_id"],)).fetchone()
        items.append({"id": r["id"], "sender_id": r["sender_id"], "role": r["role"], "text": r["text"], "attachment": r["attachment"], "ts": r["ts"],
                      "sender": {"id": r["sender_id"], "nick": (u["nick"] if u else "?"), "avatar": (u["avatar"] if u else "") or "", "equipped_frame_color": (u["equipped_frame_color"] if u else "") or "", "role": r["role"]}})
    complaint = {"id": c["id"], "reporter_id": c["reporter_id"], "target_id": c["target_id"], "match_id": c["match_id"],
                 "reason": c["reason"], "comment": c["comment"], "screenshot": c["screenshot"], "status": c["status"],
                 "taken_by": c["taken_by"], "taken_nick": helper_nick_of(db, c["taken_by"]), "resolution": c["resolution"],
                 "resolver_id": c["resolver_id"], "ts": c["ts"], "resolved_at": c["resolved_at"],
                 "reporter": {"id": c["reporter_id"], "nick": rep["nick"] if rep else "?", "avatar": (rep["avatar"] if rep else "") or "", "equipped_frame_color": (rep["equipped_frame_color"] if rep else "") or ""},
                 "target": {"id": c["target_id"], "nick": tgt["nick"] if tgt else "?", "avatar": (tgt["avatar"] if tgt else "") or "", "equipped_frame_color": (tgt["equipped_frame_color"] if tgt else "") or ""}}
    return _json(True, items=items, complaint=complaint)


@bp.route("/api/complaints/<int:cid>/messages", methods=["POST"])
def complaint_message_send(cid):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    c = db.execute("SELECT * FROM complaints WHERE id=?", (cid,)).fetchone()
    if not c:
        return _json(False, error="not_found"), 404
    if not _complaint_access(db, c, tid, role):
        return _json(False, error="forbidden"), 403
    if c["status"] != "active":
        return _json(False, error="bad_state"), 409
    # автору сообщения блокируют бан/мут (как в жалобах); хелперу — нет
    if c["reporter_id"] == tid and not has_role(role, "admin") and (is_banned(tid) or is_muted(tid)):
        return _json(False, error="banned_or_muted"), 403
    data = request.get_json(silent=True) or {}
    text = str(data.get("text") or "")
    if not text.strip() and not data.get("attachment"):
        return _json(False, error="empty"), 400
    if len(text) > 2000:
        return _json(False, error="too_long"), 400
    if not rate_limit(f"msgsec:{tid}", 1, 1):
        return _json(False, error="rate_limit"), 429
    att = data.get("attachment")
    if att and not str(att).startswith("/uploads/"):
        return _json(False, error="bad_type"), 400
    db.execute("INSERT INTO complaint_messages(complaint_id,sender_id,role,text,attachment,ts) VALUES(?,?,?,?,?,?)",
               (cid, tid, role, text.strip(), att, int(time.time())))
    db.commit()
    # уведомляем вторую сторону
    other = c["reporter_id"] if tid != c["reporter_id"] else None
    if other:
        notify(other, "complaint_message", "Жалоба #" + str(cid), "Новое сообщение по вашей жалобе.", {"complaint_id": cid}, 1)
    return _json(True)


@bp.route("/api/complaints/<int:cid>/resolve", methods=["POST"])
def complaint_resolve(cid):
    """Решения: Одобрить (наказание+срок+причина), Отклонить (причина), Закрыть. Берёт/закрывает хелпер или admin."""
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    db = get_db()
    c = db.execute("SELECT * FROM complaints WHERE id=?", (cid,)).fetchone()
    if not c:
        return _json(False, error="not_found"), 404
    if c["taken_by"] and c["taken_by"] != tid and not has_role(role, "admin"):
        return _json(False, error="forbidden"), 403
    if c["status"] != "active":
        if c["resolver_id"] == tid:
            return _json(True, unchanged=True)
        return _json(False, error="bad_state"), 409
    decision = data.get("decision")
    reason = str(data.get("reason") or "").strip()
    resolution = None
    if decision == "approve":
        punishment = data.get("punishment")
        if punishment not in ("ban", "mute", "warn"):
            return _json(False, error="bad_punishment"), 400
        if not reason:
            return _json(False, error="reason_required"), 400
        duration = data.get("duration") or "day"
        if punishment in ("ban", "mute") and duration not in DURATION_MAP:
            return _json(False, error="bad_duration"), 400
        target = c["target_id"]
        # админа/разработчика может наказать только разработчик
        trow = db.execute("SELECT role FROM users WHERE telegram_id=?", (target,)).fetchone()
        if trow and trow["role"] in ("admin", "developer") and role != "developer":
            return _json(False, error="forbidden"), 403
        now = int(time.time())
        if punishment == "ban":
            expires = 0 if duration == "permanent" else now + DURATION_MAP[duration]
            db.execute("INSERT INTO bans(user_id,reason,duration,expires_at,issued_by,status,ts) VALUES(?,?,?,?,?,?,?)",
                       (target, "Жалоба #" + str(cid) + ": " + reason, duration, expires, tid, "active", now))
            db.execute("UPDATE users SET is_banned=1 WHERE telegram_id=?", (target,))
            if duration == "permanent":
                _cancel_player_matches(db, target)
            resolution = f"Жалоба одобрена. Наказание: бан ({duration}). Причина: {reason}"
            notify(target, "banned", "Вы забанены", "Причина: Жалоба #" + str(cid) + ": " + reason, {"support": 1}, 1)
        elif punishment == "mute":
            expires = 0 if duration == "permanent" else now + DURATION_MAP[duration]
            db.execute("INSERT INTO mutes(user_id,reason,expires_at,issued_by,ts) VALUES(?,?,?,?,?)",
                       (target, "Жалоба #" + str(cid) + ": " + reason, expires, tid, now))
            db.execute("UPDATE users SET is_muted=1 WHERE telegram_id=?", (target,))
            resolution = f"Жалоба одобрена. Наказание: мут ({duration}). Причина: {reason}"
            notify(target, "muted", "Вы замучены", "Причина: Жалоба #" + str(cid) + ": " + reason, {"support": 1}, 1)
        else:
            resolution = f"Жалоба одобрена. Наказание: предупреждение. Причина: {reason}"
            notify(target, "warned", "Предупреждение", "По жалобе #" + str(cid) + ": " + reason, {"support": 1}, 1)
        audit(tid, "complaint_approve", cid, None, {"punishment": punishment, "duration": duration, "reason": reason, "target_id": target})
    elif decision == "reject":
        if not reason:
            return _json(False, error="reason_required"), 400
        resolution = f"Жалоба отклонена. Причина: {reason}"
        audit(tid, "complaint_reject", cid, None, {"reason": reason})
    elif decision == "close":
        resolution = ("Жалоба закрыта. " + reason).strip()
        audit(tid, "complaint_close", cid, None, {"reason": reason})
    else:
        # обратная совместимость со старым вызовом {resolution: "..."}
        resolution = data.get("resolution") or "Жалоба закрыта"
        audit(tid, "complaint_close", cid, None, {"resolution": resolution})
    db.execute("UPDATE complaints SET status='closed', resolution=?, resolver_id=?, resolved_at=?, taken_by=COALESCE(taken_by,?) WHERE id=?",
               (resolution, tid, int(time.time()), tid, cid))
    db.commit()
    notify(c["reporter_id"], "complaint_resolved", "Жалоба рассмотрена", resolution, {"complaint_id": cid}, 1)
    return _json(True)


# ---- bans/mutes ----
DURATION_MAP = {"15m": 900, "hour": 3600, "day": 86400, "7d": 604800, "30d": 2592000, "permanent": 0}


@bp.route("/api/bans", methods=["POST"])
def ban_create():
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    reason = (data.get("reason", "") or "").strip()
    if not reason:
        return _json(False, error="reason_required"), 400
    duration = data.get("duration", "day")
    # helper cannot ban admin/developer
    trow = get_db().execute("SELECT role FROM users WHERE telegram_id=?", (target,)).fetchone()
    if trow and trow["role"] in ("admin", "developer") and role != "developer":
        return _json(False, error="forbidden"), 403
    if trow and trow["role"] == "admin" and role != "developer":
        return _json(False, error="forbidden"), 403
    expires = 0 if duration == "permanent" else int(time.time()) + DURATION_MAP.get(duration, 86400)
    db = get_db()
    db.execute("INSERT INTO bans(user_id,reason,duration,expires_at,issued_by,status,ts) VALUES(?,?,?,?,?,?,?)",
               (target, reason, duration, expires, tid, "active", int(time.time())))
    db.execute("UPDATE users SET is_banned=1 WHERE telegram_id=?", (target,))
    db.commit()
    if duration == "permanent":
        _cancel_player_matches(db, target)
    audit(tid, "ban", target, None, {"reason": reason, "duration": duration})
    dur_text = {"15m": "15 минут", "hour": "1 час", "day": "1 день", "7d": "7 дней", "30d": "30 дней", "permanent": "навсегда"}.get(duration, duration)
    notify(target, "banned", "Вы забанены",
           "Причина: " + (reason or "не указана") + ". Срок: " + dur_text + ". Обжалование — в поддержке.",
           {"support": 1}, 1)
    return _json(True)


@bp.route("/api/bans")
def bans_list():
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    rows = db.execute("SELECT * FROM bans WHERE status='active' ORDER BY ts DESC LIMIT 200").fetchall()
    items = []
    for r in rows:
        u = db.execute("SELECT nick,short_id FROM users WHERE telegram_id=?", (r["user_id"],)).fetchone()
        items.append({"id": r["id"], "user_id": r["user_id"], "nick": u["nick"] if u else "?", "short_id": u["short_id"] if u else None, "reason": r["reason"], "duration": r["duration"], "expires_at": r["expires_at"], "issued_by": r["issued_by"], "ts": r["ts"], "type": "ban"})
    # ЧСП тоже попадает в «Активные баны» с типом «ЧСП»
    try:
        for r in db.execute("SELECT * FROM chsp_entries WHERE status='active' ORDER BY ts DESC").fetchall():
            u = db.execute("SELECT nick,short_id FROM users WHERE telegram_id=?", (r["user_id"],)).fetchone()
            items.append({"id": "chsp" + str(r["user_id"]), "user_id": r["user_id"], "nick": u["nick"] if u else "?", "short_id": u["short_id"] if u else None, "reason": r["reason"], "duration": "permanent", "expires_at": 0, "issued_by": r["issued_by"], "ts": r["ts"], "type": "chsp"})
    except Exception:
        pass
    return _json(True, items=items)


@bp.route("/api/bans/<int:bid>/lift", methods=["POST"])
def ban_lift(bid):
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    b = db.execute("SELECT * FROM bans WHERE id=?", (bid,)).fetchone()
    if not b:
        return _json(False, error="not_found"), 404
    db.execute("UPDATE bans SET status='lifted' WHERE id=?", (bid,))
    # recompute banned flag
    active = db.execute("SELECT 1 FROM bans WHERE user_id=? AND status='active'", (b["user_id"],)).fetchone()
    db.execute("UPDATE users SET is_banned=? WHERE telegram_id=?", (1 if active else 0, b["user_id"]))
    db.commit()
    audit(tid, "unban", b["user_id"], None, None)
    return _json(True)


@bp.route("/api/mutes", methods=["POST"])
def mute_create():
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    reason = (data.get("reason", "") or "").strip()
    if not reason:
        return _json(False, error="reason_required"), 400
    duration = data.get("duration", "day")
    expires = 0 if duration == "permanent" else int(time.time()) + DURATION_MAP.get(duration, 86400)
    db = get_db()
    db.execute("INSERT INTO mutes(user_id,reason,expires_at,issued_by,ts) VALUES(?,?,?,?,?)", (target, reason, expires, tid, int(time.time())))
    db.execute("UPDATE users SET is_muted=1 WHERE telegram_id=?", (target,))
    db.commit()
    audit(tid, "mute", target, None, {"reason": reason, "duration": duration})
    dur_text = {"hour": "1 час", "day": "1 день", "7d": "7 дней", "30d": "30 дней", "permanent": "навсегда"}.get(duration, duration)
    notify(target, "muted", "Вы замучены",
           "Причина: " + (reason or "не указана") + ". Срок: " + dur_text + ". Обжалование — в поддержке.",
           {"support": 1}, 1)
    return _json(True)


# ---- cheat checks ----
@bp.route("/api/cheat_checks", methods=["POST"])
def cheat_check_create():
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    db = get_db()
    trow = db.execute("SELECT role FROM users WHERE telegram_id=?", (target,)).fetchone()
    if not trow:
        return _json(False, error="not_found"), 404
    if trow["role"] in ("admin", "developer") and role != "developer":
        return _json(False, error="forbidden"), 403
    # cannot if in match
    in_match = db.execute("SELECT 1 FROM matches WHERE status NOT IN ('finished','cancelled') AND (team1_ids LIKE ? OR team2_ids LIKE ?)", (f"%{target}%", f"%{target}%")).fetchone()
    if in_match:
        return _json(False, error="player_in_match"), 409
    existing = db.execute("SELECT 1 FROM cheat_checks WHERE target_id=? AND status='active'", (target,)).fetchone()
    if existing:
        return _json(False, error="duplicate"), 409
    check_time = cfg_int("cheat_check_time", 180)
    cur = db.execute("INSERT INTO cheat_checks(helper_id,target_id,discord,started_at,expires_at,status,ts) VALUES(?,?,?,?,?,?,?)",
               (tid, target, data.get("discord", ""), int(time.time()), int(time.time()) + check_time, "active", int(time.time())))
    db.commit()
    notify(target, "cheat_check", "Вы вызваны на проверку читов", "Откройте приложение", {"cheat_check_id": cur.lastrowid, "helper_id": tid}, 1)
    return _json(True, cheat_check_id=cur.lastrowid)


def _cheat_check_item(r, db=None):
    item = {"id": r["id"], "helper_id": r["helper_id"], "target_id": r["target_id"], "discord": r["discord"] or "",
            "started_at": r["started_at"], "expires_at": r["expires_at"], "status": r["status"], "resolution": r["resolution"]}
    if db is not None:
        u = db.execute("SELECT nick FROM users WHERE telegram_id=?", (r["target_id"],)).fetchone()
        h = db.execute("SELECT nick FROM users WHERE telegram_id=?", (r["helper_id"],)).fetchone()
        item["target_nick"] = u["nick"] if u else "?"
        item["helper_nick"] = h["nick"] if h else "?"
    return item


@bp.route("/api/cheat_checks")
def cheat_checks_list():
    """?mine=1 — активная проверка текущего игрока; без параметра — список активных для хелпера."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    if request.args.get("mine") == "1":
        rows = db.execute("SELECT * FROM cheat_checks WHERE target_id=? AND status='active' ORDER BY started_at DESC", (tid,)).fetchall()
    else:
        if not has_role(role, "helper"):
            return _json(False, error="forbidden"), 403
        rows = db.execute("SELECT * FROM cheat_checks WHERE status='active' ORDER BY started_at DESC LIMIT 50").fetchall()
    return _json(True, items=[_cheat_check_item(r, db) for r in rows])


@bp.route("/api/cheat_checks/<int:ccid>/discord", methods=["POST"])
def cheat_check_discord(ccid):
    """Игрок отправляет свой Discord хелперу во время активной проверки."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    discord = (data.get("discord") or "").strip()[:200]
    if not discord:
        return _json(False, error="empty"), 400
    db = get_db()
    cc = db.execute("SELECT * FROM cheat_checks WHERE id=?", (ccid,)).fetchone()
    if not cc:
        return _json(False, error="not_found"), 404
    if cc["target_id"] != tid:
        return _json(False, error="forbidden"), 403
    if cc["status"] != "active":
        return _json(False, error="bad_state"), 409
    db.execute("UPDATE cheat_checks SET discord=? WHERE id=?", (discord, ccid))
    db.commit()
    notify(cc["helper_id"], "cheat_check", "Игрок отправил Discord", discord, {"cheat_check_id": ccid}, 1)
    return _json(True)


@bp.route("/api/cheat_checks/<int:ccid>/resolve", methods=["POST"])
def cheat_check_resolve(ccid):
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    action = data.get("action")  # ban_refused / ban_cheat / release
    db = get_db()
    cc = db.execute("SELECT * FROM cheat_checks WHERE id=?", (ccid,)).fetchone()
    if not cc:
        return _json(False, error="not_found"), 404
    status = "released"
    if action in ("ban_refused", "ban_cheat"):
        status = action
        # create ban
        expires = 0
        db.execute("INSERT INTO bans(user_id,reason,duration,expires_at,issued_by,status,ts) VALUES(?,?,?,?,?,?,?)",
                   (cc["target_id"], "Проверка читов: " + action, "permanent", 0, tid, "active", int(time.time())))
        db.execute("UPDATE users SET is_banned=1 WHERE telegram_id=?", (cc["target_id"],))
        _cancel_player_matches(db, cc["target_id"])
        audit(tid, "cheat_ban", cc["target_id"], None, {"action": action, "cheat_check_id": ccid})
    db.execute("UPDATE cheat_checks SET status=?, resolution=? WHERE id=?", (status, action, ccid))
    db.commit()
    notify(cc["target_id"], "cheat_check_result", "Результат проверки", action, {"cheat_check_id": ccid}, 1)
    return _json(True)


@bp.route("/api/cheat_checks/<int:ccid>/extend", methods=["POST"])
def cheat_check_extend(ccid):
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    extra = cfg_int("cheat_check_extra", 60)
    db = get_db()
    db.execute("UPDATE cheat_checks SET expires_at=expires_at+? WHERE id=?", (extra, ccid))
    db.commit()
    return _json(True)


# ---- tickets (support) ----
@bp.route("/api/tickets", methods=["POST"])
def ticket_create():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    # ТЗ: заявки поддержки ВСЕГДА доступны, даже при бане/муте (проверок is_banned/is_muted здесь нет).
    data = request.get_json(silent=True) or {}
    db = get_db()
    # ЧСП: разрешена только заявка обжалования; одна активная; кулдаун после отклонения
    _chsp_r = _chsp_row(db, tid)
    if _chsp_r:
        if data.get("category") != CHSP_CATEGORY:
            return _json(False, error="chsp_blocked"), 403
        _allow = True
        try:
            _allow = bool(_chsp_r["allow_appeal"] if "allow_appeal" in _chsp_r.keys() and _chsp_r["allow_appeal"] is not None else 1)
        except Exception:
            _allow = True
        if not _allow:
            return _json(False, error="chsp_no_appeal"), 403
        active_appeal = db.execute("SELECT 1 FROM tickets WHERE user_id=? AND category=? AND status IN ('open','in_progress')", (tid, CHSP_CATEGORY)).fetchone()
        if active_appeal:
            return _json(False, error="duplicate"), 409
        last_appeal = db.execute("SELECT updated_at FROM tickets WHERE user_id=? AND category=? ORDER BY id DESC LIMIT 1", (tid, CHSP_CATEGORY)).fetchone()
        if last_appeal and int(time.time()) - int(last_appeal["updated_at"] or 0) < cfg_int("chsp_appeal_cooldown_days", 30) * 86400:
            return _json(False, error="chsp_cooldown"), 403
        # адресат обжалования — только admin/developer (target='admin'), первое сообщение фиксировано
        data = dict(data)
        data["target"] = "admin"
        if not (data.get("message") or "").strip():
            data["message"] = "Прошу пересмотреть ЧСП"
    open_count = db.execute("SELECT COUNT(*) c FROM tickets WHERE user_id=? AND status IN ('open','in_progress')", (tid,)).fetchone()["c"]
    if open_count >= cfg_int("max_open_tickets", 5):
        return _json(False, error="too_many_open"), 409
    if not rate_limit(f"ticket:{tid}", 3600, cfg_int("ticket_rate_limit_hour", 5)):
        return _json(False, error="rate_limit"), 429
    now = int(time.time())
    cur = db.execute("INSERT INTO tickets(user_id,target,category,title,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
                     (tid, data.get("target", "helper"), data.get("category", "Другое"), (data.get("title") or data.get("subject") or ""), "open", now, now))
    tid_ticket = cur.lastrowid
    db.execute("INSERT INTO ticket_messages(ticket_id,sender_id,role,text,attachment,ts) VALUES(?,?,?,?,?,?)",
               (tid_ticket, tid, "player", data.get("message", ""), data.get("screenshot"), now))
    db.commit()
    # notify helpers
    helpers = db.execute("SELECT telegram_id FROM users WHERE role IN ('helper','admin','developer')").fetchall()
    for h in helpers:
        hrole = db.execute("SELECT role FROM users WHERE telegram_id=?", (h["telegram_id"],)).fetchone()["role"]
        if data.get("category") == CHSP_CATEGORY and not has_role(hrole, "admin"):
            continue
        if data.get("target") == "developer" and not has_role(hrole, "developer"):
            continue
        subj = data.get("title") or data.get("subject") or ""
        notify(h["telegram_id"], "new_ticket", "Новая заявка", subj, {"ticket_id": tid_ticket}, 1)
    return _json(True, ticket_id=tid_ticket)


@bp.route("/api/tickets")
def tickets_list():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    target_filter = request.args.get("target")
    status_filter = request.args.get("status")
    mine = request.args.get("mine") == "1"
    if mine:
        rows = db.execute("SELECT * FROM tickets WHERE user_id=? AND COALESCE(deleted,0)=0 ORDER BY updated_at DESC", (tid,)).fetchall()
    else:
        # helper/admin/developer
        if not has_role(role, "helper"):
            return _json(False, error="forbidden"), 403
        view = request.args.get("view")
        q = "SELECT * FROM tickets WHERE COALESCE(deleted,0)=0"
        params = []
        if target_filter in ("developer", "admin"):
            q += " AND target=?"
            params.append(target_filter)
        elif target_filter == "helper":
            q += " AND target='helper'"
        elif view in ("closed", "archive", "active"):
            q += " AND target IN ('helper','admin')"
        else:
            q += " AND target='helper'"
        if view == "archive":
            q += " AND status='archived'"
        elif view == "closed":
            q += " AND status='closed'"
        elif view == "active":
            q += " AND status IN ('open','in_progress')"
        elif status_filter:
            q += " AND status=?"
            params.append(status_filter)
        if role == "helper":
            # helpers: только helper-целевые, без апелляций ЧСП и архива
            q += " AND target='helper' AND category!='Обжалование ЧСП' AND status!='archived'"
        rows = db.execute(q + " ORDER BY updated_at DESC LIMIT 200", params).fetchall()
    items = []
    for r in rows:
        unread = 0
        tr = db.execute("SELECT last_read_ts FROM ticket_reads WHERE ticket_id=? AND user_id=?", (r["id"], tid)).fetchone()
        last_read = tr["last_read_ts"] if tr else 0
        last_msg = db.execute("SELECT ts FROM ticket_messages WHERE ticket_id=? ORDER BY ts DESC LIMIT 1", (r["id"],)).fetchone()
        if last_msg and last_msg["ts"] > last_read:
            unread = 1
        items.append({"id": r["id"], "user_id": r["user_id"], "target": r["target"], "category": r["category"], "title": r["title"], "subject": r["title"], "status": r["status"], "assigned_to": r["assigned_to"], "created_at": r["created_at"], "updated_at": r["updated_at"], "archived_at": r["archived_at"] if "archived_at" in r.keys() else 0, "unread": unread})
    return _json(True, items=items)


@bp.route("/api/tickets/<int:tik>/messages")
def ticket_messages(tik):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    t = db.execute("SELECT * FROM tickets WHERE id=?", (tik,)).fetchone()
    if not t or ("deleted" in t.keys() and t["deleted"]):
        return _json(False, error="not_found"), 404
    # permission: owner or helper/admin/developer (with target rules)
    if t["user_id"] != tid:
        if not has_role(role, "helper"):
            return _json(False, error="forbidden"), 403
        if t["category"] == CHSP_CATEGORY and not has_role(role, "admin"):
            return _json(False, error="forbidden"), 403
        if t["target"] == "developer" and not has_role(role, "developer"):
            return _json(False, error="forbidden"), 403
    # mark read
    db.execute("INSERT INTO ticket_reads(ticket_id,user_id,last_read_ts) VALUES(?,?,?) ON CONFLICT(ticket_id,user_id) DO UPDATE SET last_read_ts=excluded.last_read_ts",
               (tik, tid, int(time.time())))
    db.commit()
    rows = db.execute("SELECT * FROM ticket_messages WHERE ticket_id=? AND hidden=0 ORDER BY ts ASC", (tik,)).fetchall()
    items = []
    for r in rows:
        u = db.execute("SELECT telegram_id,nick,avatar,role FROM users WHERE telegram_id=?", (r["sender_id"],)).fetchone()
        items.append({"id": r["id"], "sender_id": r["sender_id"], "role": r["role"], "text": r["text"], "attachment": r["attachment"], "ts": r["ts"],
                     "sender": {"id": r["sender_id"], "nick": (u["nick"] if u else "?"), "avatar": (u["avatar"] if u else ""), "role": (u["role"] if u else r["role"])} })
    return _json(True, items=items, ticket={"id": t["id"], "user_id": t["user_id"], "status": t["status"], "assigned_to": t["assigned_to"], "title": t["title"], "category": t["category"], "target": t["target"], "reopened_until": t["reopened_until"], "updated_at": t["updated_at"]})


@bp.route("/api/tickets/<int:tik>/reply", methods=["POST"])
def ticket_reply(tik):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    # ТЗ: ответы в заявках (поддержка) доступны всегда, бан/мут не блокирует.
    # Admin/developer не блокируются в служебных действиях.
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "")[:2000]
    if not text and not data.get("attachment"):
        return _json(False, error="empty"), 400
    if not rate_limit(f"msg:{tid}", 60, cfg_int("msg_rate_limit_min", 20)):
        return _json(False, error="rate_limit"), 429
    # rate 1/sec
    if not rate_limit(f"msgsec:{tid}", 1, 1):
        return _json(False, error="rate_limit"), 429
    db = get_db()
    t = db.execute("SELECT * FROM tickets WHERE id=?", (tik,)).fetchone()
    if not t:
        return _json(False, error="not_found"), 404
    if "deleted" in t.keys() and t["deleted"]:
        return _json(False, error="not_found"), 404
    if t["status"] == "archived":
        return _json(False, error="ticket_archived"), 409
    reopening = False
    if t["status"] == "closed":
        # В течение 24ч после закрытия ответ открывает заявку заново.
        # Позже — ticket_closed (интерфейс предлагает создать новую).
        if not t["reopened_until"] or int(time.time()) > t["reopened_until"]:
            return _json(False, error="ticket_closed"), 409
        reopening = True
    # permission to write
    if t["user_id"] != tid:
        if not has_role(role, "helper"):
            return _json(False, error="forbidden"), 403
        if t["category"] == CHSP_CATEGORY and not has_role(role, "admin"):
            return _json(False, error="forbidden"), 403
        if t["target"] == "developer" and not has_role(role, "developer"):
            return _json(False, error="forbidden"), 403
        if t["assigned_to"] and t["assigned_to"] != tid and role == "helper":
            # only assigned helper or admin can write
            if not has_role(role, "admin"):
                return _json(False, error="forbidden"), 403
    now = int(time.time())
    db.execute("INSERT INTO ticket_messages(ticket_id,sender_id,role,text,attachment,ts) VALUES(?,?,?,?,?,?)",
               (tik, tid, role, text, data.get("attachment"), now))
    if reopening:
        db.execute("UPDATE tickets SET updated_at=?, status='in_progress', reopened_until=0 WHERE id=?", (now, tik))
    else:
        db.execute("UPDATE tickets SET updated_at=?, status=CASE WHEN status='open' THEN 'in_progress' ELSE status END WHERE id=?", (now, tik))
    db.commit()
    # notify
    if reopening and t["user_id"] == tid and t["assigned_to"] and t["assigned_to"] != tid:
        notify(t["assigned_to"], "ticket_reply", "Заявка открыта заново", t["title"] or "", {"ticket_id": tik}, 1)
    if t["user_id"] != tid:
        replier = db.execute("SELECT nick FROM users WHERE telegram_id=?", (tid,)).fetchone()
        replier_nick = replier["nick"] if replier else "Хелпер"
        notify(t["user_id"], "ticket_reply", "Ответ в заявке", replier_nick + ": " + text[:80], {"ticket_id": tik}, 1)
    return _json(True)


@bp.route("/api/tickets/<int:tik>/take", methods=["POST"])
def ticket_take(tik):
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    t = db.execute("SELECT * FROM tickets WHERE id=?", (tik,)).fetchone()
    if not t:
        return _json(False, error="not_found"), 404
    if t["target"] == "developer" and not has_role(role, "developer"):
        return _json(False, error="forbidden"), 403
    if t["category"] == CHSP_CATEGORY and not has_role(role, "admin"):
        return _json(False, error="forbidden"), 403
    db.execute("UPDATE tickets SET assigned_to=?, status='in_progress', updated_at=? WHERE id=?", (tid, int(time.time()), tik))
    db.commit()
    return _json(True)


@bp.route("/api/tickets/<int:tik>/release", methods=["POST"])
def ticket_release(tik):
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    db.execute("UPDATE tickets SET assigned_to=NULL, status='open', updated_at=? WHERE id=?", (int(time.time()), tik))
    db.commit()
    return _json(True)


@bp.route("/api/tickets/<int:tik>/close", methods=["POST"])
def ticket_close(tik):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    db = get_db()
    t = db.execute("SELECT * FROM tickets WHERE id=?", (tik,)).fetchone()
    if not t:
        return _json(False, error="not_found"), 404
    if t["user_id"] != tid and not has_role(role, "helper"):
        return _json(False, error="forbidden"), 403
    if t["target"] == "developer" and t["user_id"] != tid and not has_role(role, "developer"):
        return _json(False, error="forbidden"), 403
    if "deleted" in t.keys() and t["deleted"]:
        return _json(False, error="not_found"), 404
    if t["status"] == "archived":
        return _json(False, error="bad_state"), 409
    now = int(time.time())
    db.execute("UPDATE tickets SET status='closed', closed_by=?, close_reason=?, updated_at=?, reopened_until=? WHERE id=?",
               (tid, data.get("reason", ""), now, now + 86400, tik))
    # if closed by helper/admin/developer (not the owner), write a closing message
    if t["user_id"] != tid:
        closer = db.execute("SELECT nick FROM users WHERE telegram_id=?", (tid,)).fetchone()
        closer_nick = closer["nick"] if closer else "Хелпер"
        reason = data.get("reason", "")
        msg = closer_nick + ": ваша заявка закрыта" + (" (" + reason + ")" if reason else "")
        db.execute("INSERT INTO ticket_messages(ticket_id,sender_id,role,text,attachment,ts) VALUES(?,?,?,?,?,?)",
                   (tik, tid, role, msg, None, now))
        notify(t["user_id"], "ticket_closed", "Заявка закрыта", msg, {"ticket_id": tik}, 1)
    db.commit()
    return _json(True)


@bp.route("/api/tickets/<int:tik>/archive", methods=["POST"])
def ticket_archive(tik):
    """Закинуть закрытую заявку в архив: только admin/developer."""
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo_readonly"), 403
    db = get_db()
    t = db.execute("SELECT * FROM tickets WHERE id=?", (tik,)).fetchone()
    if not t or ("deleted" in t.keys() and t["deleted"]):
        return _json(False, error="not_found"), 404
    if t["status"] != "closed":
        return _json(False, error="bad_state"), 409
    now = int(time.time())
    db.execute("UPDATE tickets SET status='archived', archived_at=?, updated_at=? WHERE id=?", (now, now, tik))
    db.commit()
    audit(tid, "ticket_archive", tik, {"status": "closed"}, {"status": "archived"})
    return _json(True)


@bp.route("/api/tickets/<int:tik>/delete", methods=["POST"])
def ticket_delete(tik):
    """Мягкое удаление заявки: только главный разработчик (config developer_ids). Сообщения и audit_log остаются в базе."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo" or not is_developer_id(tid, role):
        return _json(False, error="forbidden"), 403
    db = get_db()
    t = db.execute("SELECT * FROM tickets WHERE id=?", (tik,)).fetchone()
    if not t:
        return _json(False, error="not_found"), 404
    if "deleted" in t.keys() and t["deleted"]:
        return _json(True, unchanged=True)
    db.execute("UPDATE tickets SET deleted=1 WHERE id=?", (tik,))
    # удаление тикета чистит его сообщения и связанные уведомления
    db.execute("DELETE FROM ticket_messages WHERE ticket_id=?", (tik,))
    db.execute("DELETE FROM notifications WHERE data_json LIKE ?", ('%"ticket_id":' + str(tik) + '%',))
    db.commit()
    audit(tid, "ticket_delete", tik, {"status": t["status"]}, {"deleted": True})
    return _json(True)


SHOP_PRICES = {"premium": 499, "deco": 100, "frame": 199}


@bp.route("/api/shop/buy", methods=["POST"])
def shop_buy():
    """Покупка за монеты F: списываем баланс, выдаём товар (украшение/обводка/премиум)."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo_readonly"), 403
    data = request.get_json(silent=True) or {}
    kind = str(data.get("kind") or "")
    item = str(data.get("item") or "").strip()
    if kind not in SHOP_PRICES:
        return _json(False, error="bad_kind"), 400
    db = get_db()
    price = SHOP_PRICES[kind]
    owned = _owned_items(db, tid)
    if kind == "deco":
        entry = next((d for d in DECO_CATALOG if d.get("id") == item or d.get("name") == item), None)
        if entry is None:
            return _json(False, error="bad_item"), 400
        if not entry.get("premium"):
            return _json(False, error="free_item"), 400
        if entry["id"] in owned or entry.get("name") in owned:
            return _json(True, already_owned=True)
        item = entry["id"]
    elif kind == "frame":
        entry = next((f for f in FRAME_CATALOG if f["key"] == item), None)
        if entry is None:
            return _json(False, error="bad_item"), 400
        if not entry.get("premium"):
            return _json(False, error="free_item"), 400
        if item in owned:
            return _json(True, already_owned=True)
    else:  # premium
        if _has_premium(db, tid, role):
            return _json(True, already_owned=True)
    bal_row = db.execute("SELECT balance_f FROM users WHERE telegram_id=?", (tid,)).fetchone()
    balance = (bal_row["balance_f"] if bal_row and bal_row["balance_f"] is not None else 0)
    if balance < price:
        return _json(False, error="not_enough_coins", balance_f=balance, price=price), 402
    db.execute("UPDATE users SET balance_f=balance_f-? WHERE telegram_id=?", (price, tid))
    if kind == "premium":
        now = int(time.time())
        base = max(row["premium_until"] or 0, now)
        until = base + 30 * 86400
        db.execute("UPDATE users SET premium_until=? WHERE telegram_id=?", (until, tid))
        db.execute("INSERT INTO purchases(user_id,type,item,expires_at,ts) VALUES(?,?,?,?,?)", (tid, "premium", "30d", until, now))
    else:
        db.execute("INSERT INTO purchases(user_id,type,item,expires_at,ts) VALUES(?,?,?,?,?)", (tid, kind, item, 0, int(time.time())))
    db.commit()
    audit(tid, "shop_buy", tid, None, {"kind": kind, "item": item, "price": price})
    after = db.execute("SELECT balance_f FROM users WHERE telegram_id=?", (tid,)).fetchone()
    return _json(True, item=item, kind=kind, price=price, balance_f=after["balance_f"])


@bp.route("/api/admin/tickets/purge", methods=["POST"])
def tickets_purge_deleted():
    """Полное удаление мягко-удалённых заявок. ТОЛЬКО вручную (confirm=true), автоматически не запускается."""
    auth = _require_role("developer")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    data = request.get_json(silent=True) or {}
    if data.get("confirm") is not True:
        return _json(False, error="bad_state"), 400
    db = get_db()
    ids = [r["id"] for r in db.execute("SELECT id FROM tickets WHERE COALESCE(deleted,0)=1").fetchall()]
    audit(tid, "ticket_purge", None, {"ticket_ids": ids}, {"count": len(ids)})
    for tik in ids:
        db.execute("DELETE FROM ticket_messages WHERE ticket_id=?", (tik,))
        db.execute("DELETE FROM ticket_reads WHERE ticket_id=?", (tik,))
        db.execute("DELETE FROM tickets WHERE id=?", (tik,))
    db.commit()
    return _json(True, purged=len(ids))


# ---- DMs ----
@bp.route("/api/dm/threads")
def dm_threads():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    rows = db.execute("SELECT * FROM dm_threads WHERE user_a=? OR user_b=? ORDER BY created_at DESC", (tid, tid)).fetchall()
    items = []
    for r in rows:
        other = r["user_b"] if r["user_a"] == tid else r["user_a"]
        u = db.execute("SELECT nick,avatar,level,short_id,is_banned,equipped_frame_color FROM users WHERE telegram_id=?", (other,)).fetchone()
        last = db.execute("SELECT text,ts FROM dm_messages WHERE thread_id=? AND hidden=0 ORDER BY ts DESC LIMIT 1", (r["id"],)).fetchone()
        unread = db.execute("SELECT COUNT(*) c FROM dm_messages WHERE thread_id=? AND sender_id!=? AND read=0 AND hidden=0", (r["id"], tid)).fetchone()["c"]
        items.append({"id": r["id"], "other_id": other, "other_nick": u["nick"] if u else "?", "other_avatar": (u["avatar"] if u else "") or "", "other_level": u["level"] if u else 1, "other_short_id": u["short_id"] if u else None, "other_is_banned": bool(u["is_banned"]) if u else False, "other_frame_color": (u["equipped_frame_color"] if u else "") or "", "last_text": last["text"] if last else "", "last_ts": last["ts"] if last else 0, "unread": unread})
    return _json(True, items=items)


@bp.route("/api/dm/open", methods=["POST"])
def dm_open():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, thread_id=1)
    data = request.get_json(silent=True) or {}
    other = data.get("user_id")
    db = get_db()
    # block check
    blocked = db.execute("SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?", (other, tid)).fetchone()
    if blocked:
        return _json(False, error="blocked"), 403
    # ТЗ: ЛС блокируется баном и мутом. Admin/developer не блокируются.
    if not has_role(role, "admin") and (is_banned(tid) or is_muted(tid)):
        return _json(False, error="banned_or_muted"), 403
    a, b = sorted([tid, other])
    row = db.execute("SELECT id FROM dm_threads WHERE user_a=? AND user_b=?", (a, b)).fetchone()
    if row:
        return _json(True, thread_id=row["id"])
    cur = db.execute("INSERT INTO dm_threads(user_a,user_b,created_at) VALUES(?,?,?)", (a, b, int(time.time())))
    db.commit()
    return _json(True, thread_id=cur.lastrowid)


@bp.route("/api/dm/<int:tid_thread>/messages")
def dm_messages(tid_thread):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    t = db.execute("SELECT * FROM dm_threads WHERE id=?", (tid_thread,)).fetchone()
    is_participant = bool(t) and (t["user_a"] == tid or t["user_b"] == tid)
    if not t or (not is_participant and not has_role(role, "helper")):
        return _json(False, error="forbidden"), 403
    # mark read (только для участника)
    if is_participant:
        db.execute("UPDATE dm_messages SET read=1 WHERE thread_id=? AND sender_id!=?", (tid_thread, tid))
    db.commit()
    is_staff = has_role(role, "helper")
    q = "SELECT * FROM dm_messages WHERE thread_id=?" + ("" if is_staff else " AND hidden=0") + " ORDER BY ts ASC LIMIT 200"
    rows = db.execute(q, (tid_thread,)).fetchall()
    items = [{"id": r["id"], "sender_id": r["sender_id"], "text": r["text"], "attachment": r["attachment"], "ts": r["ts"], "read": r["read"], "hidden": int(r["hidden"] or 0)} for r in rows]
    other_id = t["user_b"] if t["user_a"] == tid else t["user_a"]
    ou = db.execute("SELECT nick,is_banned,avatar,level FROM users WHERE telegram_id=?", (other_id,)).fetchone()
    return _json(True, items=items, other_id=other_id, other_nick=ou["nick"] if ou else "?", other_is_banned=bool(ou["is_banned"]) if ou else False, other_avatar=(ou["avatar"] if ou else "") or "", other_level=ou["level"] if ou else 1)


@bp.route("/api/dm/<int:tid_thread>/send", methods=["POST"])
def dm_send(tid_thread):
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    # ТЗ: ЛС блокируется баном и мутом. Admin/developer не блокируются.
    if not has_role(role, "admin") and (is_banned(tid) or is_muted(tid)):
        return _json(False, error="banned_or_muted"), 403
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "")[:2000]
    if not text and not data.get("attachment"):
        return _json(False, error="empty"), 400
    if not rate_limit(f"msg:{tid}", 60, cfg_int("msg_rate_limit_min", 20)):
        return _json(False, error="rate_limit"), 429
    if not rate_limit(f"msgsec:{tid}", 1, 1):
        return _json(False, error="rate_limit"), 429
    db = get_db()
    t = db.execute("SELECT * FROM dm_threads WHERE id=?", (tid_thread,)).fetchone()
    if not t or (t["user_a"] != tid and t["user_b"] != tid):
        return _json(False, error="forbidden"), 403
    other = t["user_b"] if t["user_a"] == tid else t["user_a"]
    # Собеседник забанен навсегда — чат аннулирован, писать ему нельзя (админ не блокируется).
    if not has_role(role, "admin") and is_banned(other):
        return _json(False, error="player_banned"), 403
    blocked = db.execute("SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?", (other, tid)).fetchone()
    if blocked:
        return _json(False, error="cannot_send"), 403
    db.execute("INSERT INTO dm_messages(thread_id,sender_id,text,attachment,ts) VALUES(?,?,?,?,?)", (tid_thread, tid, text, data.get("attachment"), int(time.time())))
    db.commit()
    return _json(True)


@bp.route("/api/dm/<int:tid_thread>/messages/<int:mid>/report", methods=["POST"])
def dm_report(tid_thread, mid):
    """Жалоба участника на сообщение в ЛС -> запись в complaints (match_id=0)."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    if not has_role(role, "admin") and (is_banned(tid) or is_muted(tid)):
        return _json(False, error="banned_or_muted"), 403
    db = get_db()
    t = db.execute("SELECT * FROM dm_threads WHERE id=?", (tid_thread,)).fetchone()
    if not t or (t["user_a"] != tid and t["user_b"] != tid):
        return _json(False, error="forbidden"), 403
    m = db.execute("SELECT * FROM dm_messages WHERE id=? AND thread_id=?", (mid, tid_thread)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    if m["sender_id"] == tid:
        return _json(False, error="forbidden"), 403
    existing = db.execute("SELECT 1 FROM complaints WHERE reporter_id=? AND target_id=? AND match_id=0 AND status='active'", (tid, m["sender_id"])).fetchone()
    if existing:
        return _json(False, error="duplicate"), 409
    data = request.get_json(silent=True) or {}
    db.execute("INSERT INTO complaints(reporter_id,target_id,match_id,reason,comment,screenshot,status,ts) VALUES(?,?,?,?,?,?,?,?)",
               (tid, m["sender_id"], 0, "Сообщение в ЛС", data.get("comment", ""), None, "active", int(time.time())))
    db.commit()
    return _json(True)


@bp.route("/api/dm/<int:tid_thread>/messages/<int:mid>/hide", methods=["POST"])
def dm_hide(tid_thread, mid):
    """Хелпер скрывает сообщение в ЛС; действие пишется в audit_log."""
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    m = db.execute("SELECT * FROM dm_messages WHERE id=? AND thread_id=?", (mid, tid_thread)).fetchone()
    if not m:
        return _json(False, error="not_found"), 404
    db.execute("UPDATE dm_messages SET hidden=1 WHERE id=?", (mid,))
    db.commit()
    audit(tid, "dm_hide", m["sender_id"], None, {"message_id": mid, "thread_id": tid_thread})
    return _json(True)


@bp.route("/api/users/search")
def users_search():
    """Поиск игрока: ник / short_id / telegram_id. До 10 результатов, себя исключаем (если не include_self=1)."""
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    q = (request.args.get("q") or "").strip()
    if q.startswith("@") or q.startswith("#"):
        q = q[1:].strip()
    if len(q) < 2:
        return _json(True, items=[])
    include_self = request.args.get("include_self") in ("1", "true", "yes")
    db = get_db()
    cols = "telegram_id,short_id,nick,avatar,level,role,elo,is_banned,is_muted,equipped_frame_color,equipped_bg,equipped_deco"
    self_cond = "" if include_self else "telegram_id!=? AND "
    params = ([tid] if not include_self else []) + [f"%{q}%", q, q]
    rows = db.execute(
        f"SELECT {cols} FROM users WHERE {self_cond}(nick LIKE ? OR CAST(short_id AS TEXT)=? OR CAST(telegram_id AS TEXT)=?) ORDER BY elo DESC LIMIT 10",
        tuple(params),
    ).fetchall()
    # Фолбэк: точное вхождение подстроки без учёта регистра (кириллица в LIKE регистрозависима) и частичные цифры ID.
    if not rows:
        ql = q.lower()
        all_rows = db.execute(
            f"SELECT {cols} FROM users" + ("" if include_self else " WHERE telegram_id!=?") + " ORDER BY elo DESC LIMIT 5000",
            () if include_self else (tid,),
        ).fetchall()
        found = []
        for r in all_rows:
            nick = (r["nick"] or "").lower()
            sid = str(r["short_id"] if r["short_id"] is not None else "")
            tgid = str(r["telegram_id"])
            if ql in nick or (sid and (q == sid or ql in sid)) or (tgid and (q == tgid or ql in tgid)):
                found.append(r)
                if len(found) >= 10:
                    break
        rows = found

    def _item(r):
        keys = r.keys()
        return {
            "telegram_id": r["telegram_id"], "short_id": r["short_id"], "nick": r["nick"],
            "avatar": r["avatar"] or "", "level": r["level"], "role": r["role"], "elo": r["elo"] or 0,
            "is_banned": bool(r["is_banned"]),
            "is_muted": bool(r["is_muted"]) if "is_muted" in keys else False,
            "equipped_frame_color": r["equipped_frame_color"] or "",
            "equipped_bg": r["equipped_bg"] or "",
            "equipped_deco": r["equipped_deco"] or "",
        }
    return _json(True, items=[_item(r) for r in rows])


@bp.route("/api/blocks", methods=["POST"])
def block_user():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    db = get_db()
    db.execute("INSERT OR IGNORE INTO blocks(blocker_id,blocked_id,ts) VALUES(?,?,?)", (tid, target, int(time.time())))
    db.commit()
    return _json(True)


@bp.route("/api/blocks/unblock", methods=["POST"])
def unblock_user():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    if not target or str(target) == str(tid):
        return _json(False, error="bad_target"), 400
    db = get_db()
    db.execute("DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?", (tid, target))
    db.commit()
    audit(tid, "unblock", target, None, None)
    return _json(True)


# ---- promo codes ----
@bp.route("/api/promo/apply", methods=["POST"])
def promo_apply():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, demo=True)
    data = request.get_json(silent=True) or {}
    code = (data.get("code") or "").strip().upper()
    db = get_db()
    pc = db.execute("SELECT * FROM promo_codes WHERE code=?", (code,)).fetchone()
    if not pc or not pc["enabled"]:
        return _json(False, error="invalid_code"), 404
    if pc["expires_at"] and int(time.time()) > pc["expires_at"]:
        return _json(False, error="expired"), 409
    if pc["limit_total"]:
        used_total = db.execute("SELECT COUNT(*) c FROM promo_uses WHERE code=?", (code,)).fetchone()["c"]
        if used_total >= pc["limit_total"]:
            return _json(False, error="limit_reached"), 409
    if pc["limit_per_user"]:
        used_user = db.execute("SELECT COUNT(*) c FROM promo_uses WHERE code=? AND user_id=?", (code, tid)).fetchone()["c"]
        if used_user >= pc["limit_per_user"]:
            return _json(False, error="user_limit"), 409
    db.execute("INSERT INTO promo_uses(code,user_id,ts) VALUES(?,?,?)", (code, tid, int(time.time())))
    db.commit()
    return _json(True, type=pc["type"], value=pc["value"])


@bp.route("/api/promo/mine")
def promo_mine():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    rows = db.execute("SELECT u.code, u.ts, p.type, p.value FROM promo_uses u LEFT JOIN promo_codes p ON p.code=u.code WHERE u.user_id=? ORDER BY u.id DESC LIMIT 50", (tid,)).fetchall()
    return _json(True, items=[{"code": r["code"], "type": r["type"], "value": r["value"], "ts": r["ts"]} for r in rows])


# ---- orders / shop ----
@bp.route("/api/orders", methods=["POST"])
def order_create():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, order_id=1)
    data = request.get_json(silent=True) or {}
    db = get_db()
    cur = db.execute("INSERT INTO orders(user_id,item,price_stars,status,created_at) VALUES(?,?,?,?,?)",
                     (tid, data.get("item"), data.get("price", 0), "pending", int(time.time())))
    db.commit()
    return _json(True, order_id=cur.lastrowid)


@bp.route("/api/orders")
def orders_list():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    mine = request.args.get("mine") == "1"
    db = get_db()
    if mine or not has_role(role, "admin"):
        rows = db.execute("SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC", (tid,)).fetchall()
    else:
        rows = db.execute("SELECT * FROM orders ORDER BY created_at DESC LIMIT 200").fetchall()
    items = [{"id": r["id"], "user_id": r["user_id"], "item": r["item"], "price_stars": r["price_stars"], "status": r["status"], "created_at": r["created_at"], "paid_at": r["paid_at"]} for r in rows]
    return _json(True, items=items)


@bp.route("/api/orders/<int:oid>/pay", methods=["POST"])
def order_pay(oid):
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    o = db.execute("SELECT * FROM orders WHERE id=?", (oid,)).fetchone()
    if not o or o["status"] != "pending":
        return _json(False, error="bad_state"), 409
    db.execute("UPDATE orders SET status='paid', paid_at=?, paid_by=? WHERE id=?", (int(time.time()), tid, oid))
    # grant item
    if "Premium" in (o["item"] or ""):
        days = cfg_int("premium_days", 30)
        until = int(time.time()) + days * 86400
        db.execute("UPDATE users SET premium_until=? WHERE telegram_id=?", (until, o["user_id"]))
        db.execute("INSERT INTO purchases(user_id,type,item,expires_at,ts) VALUES(?,?,?,?,?)", (o["user_id"], "premium", o["item"], until, int(time.time())))
    else:
        db.execute("INSERT INTO purchases(user_id,type,item,expires_at,ts) VALUES(?,?,?,?,?)", (o["user_id"], "deco", o["item"], 0, int(time.time())))
    db.commit()
    notify(o["user_id"], "order_done", "Заказ выполнен", o["item"], {"order_id": oid}, 1)
    audit(tid, "order_pay", o["user_id"], None, {"order_id": oid})
    return _json(True)


@bp.route("/api/orders/<int:oid>/cancel", methods=["POST"])
def order_cancel(oid):
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    db.execute("UPDATE orders SET status='cancelled' WHERE id=?", (oid,))
    db.commit()
    return _json(True)


# ---- admin: users search, role, elo adjust, config, audit ----
TEST_BOT_ADJ = ["Тихоня", "Багровый", "Ночной", "Снежный", "Тёмный", "Дикий", "Лунный", "Железный", "Рыжий", "Северный"]
TEST_BOT_NAMES = ["Волк", "Феникс", "Рейвен", "Снайпер", "Тайфун", "Барс", "Охотник", "Призрак", "Комета", "Ронин", "Сокол", "Гром"]


def _random_bot_identity(db):
    for _ in range(30):
        bot_tid = random.randint(910000, 989999)
        if not db.execute("SELECT 1 FROM users WHERE telegram_id=?", (bot_tid,)).fetchone():
            nick = random.choice(TEST_BOT_ADJ) + " " + random.choice(TEST_BOT_NAMES)
            if random.random() < 0.4:
                nick += str(random.randint(10, 99))
            return bot_tid, nick
    return None, None


@bp.route("/api/admin/testbot", methods=["POST"])
def admin_testbot():
    """Создать свежего тестового игрока-бота: случайный ник и ID каждый раз.
    Доступен только admin/developer (реальная авторизация Telegram). Проверка бана/мута/проверки читов — от его лица через сессию ниже."""
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, telegram_id=910001)
    db = get_db()
    bot_tid, nick = _random_bot_identity(db)
    if not bot_tid:
        return _json(False, error="limit_reached"), 409
    short_id = _gen_short_id(db)
    now = int(time.time())
    db.execute("INSERT INTO users(telegram_id,short_id,nick,role,elo,level,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
               (bot_tid, short_id, nick, "player", 1000, 1, now, now))
    db.execute("INSERT OR IGNORE INTO user_stats(user_id) VALUES(?)", (bot_tid,))
    db.commit()
    audit(tid, "testbot_create", bot_tid, None, {"nick": nick, "short_id": short_id})
    u = db.execute("SELECT telegram_id,short_id,nick,role,is_banned,is_muted FROM users WHERE telegram_id=?", (bot_tid,)).fetchone()
    return _json(True, created=True, user=dict(u))


@bp.route("/api/admin/testbot/session", methods=["POST"])
def admin_testbot_session():
    """Вход под чужим (тестовым ботом) аккаунтом: только developer (config developer_ids), каждый вход в audit_log."""
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo" or not is_developer_id(tid, role):
        return _json(False, error="forbidden"), 403
    data = request.get_json(silent=True) or {}
    bot_tid = data.get("telegram_id")
    try:
        bot_tid = int(bot_tid)
    except (TypeError, ValueError):
        return _json(False, error="not_found"), 400
    db = get_db()
    if not db.execute("SELECT telegram_id FROM users WHERE telegram_id=?", (bot_tid,)).fetchone():
        return _json(False, error="not_found"), 404
    exp = int(time.time()) + 3600
    audit(tid, "testbot_login", bot_tid, None, {"expires_at": exp})
    return _json(True, token=_test_session_token(tid, bot_tid, exp), expires_at=exp, telegram_id=bot_tid)


@bp.route("/api/admin/users")
def admin_users_search():
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    q = request.args.get("q", "").strip()
    db = get_db()
    if q.isdigit():
        rows = db.execute("SELECT * FROM users WHERE telegram_id=? OR short_id=?", (int(q), int(q))).fetchall()
    else:
        rows = db.execute("SELECT * FROM users WHERE nick LIKE ? LIMIT 50", (f"%{q}%",)).fetchall()
    items = [{"telegram_id": r["telegram_id"], "short_id": r["short_id"], "nick": r["nick"], "role": r["role"], "elo": r["elo"], "level": r["level"], "is_banned": r["is_banned"], "is_muted": r["is_muted"]} for r in rows]
    return _json(True, items=items)


@bp.route("/api/admin/role", methods=["POST"])
def admin_role():
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    new_role = data.get("role")
    if new_role not in ("player", "helper", "admin", "developer"):
        return _json(False, error="bad_role"), 400
    if not target or str(target) == str(tid):
        return _json(False, error="bad_target"), 400
    # выдавать роль выше своей нельзя (admin не выдаёт developer и т.д.)
    _rank = {"player": 0, "helper": 1, "admin": 2, "developer": 3}
    if _rank.get(new_role, 99) > _rank.get(role, 0):
        return _json(False, error="forbidden"), 403
    if new_role == "developer" and role != "developer":
        return _json(False, error="forbidden"), 403
    db = get_db()
    old = db.execute("SELECT role FROM users WHERE telegram_id=?", (target,)).fetchone()
    old_role = old["role"] if old else None
    db.execute("UPDATE users SET role=? WHERE telegram_id=?", (new_role, target))
    db.commit()
    audit(tid, "role_change", target, old_role, new_role)
    return _json(True)


@bp.route("/api/admin/elo", methods=["POST"])
def admin_elo():
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    reason = str(data.get("reason") or "").strip()
    if not reason:
        return _json(False, error="reason_required"), 400
    db = get_db()
    before = db.execute("SELECT elo FROM users WHERE telegram_id=?", (target,)).fetchone()["elo"]
    if "amount" in data and data.get("amount") not in (None, ""):
        try:
            new_elo = before + int(data.get("amount"))
        except (ValueError, TypeError):
            new_elo = int(data.get("elo"))
    else:
        new_elo = int(data.get("elo"))
    db.execute("UPDATE users SET elo=?, level=? WHERE telegram_id=?", (new_elo, elo_to_level(new_elo), target))
    db.execute("INSERT INTO elo_log(match_id,user_id,before_elo,after_elo,delta,reason,changed_by,ts) VALUES(?,?,?,?,?,?,?,?)",
               (None, target, before, new_elo, new_elo - before, reason, tid, int(time.time())))
    db.commit()
    audit(tid, "elo_change", target, before, new_elo)
    return _json(True)


@bp.route("/api/admin/grant", methods=["POST"])
def admin_grant():
    """Выдача монет F и/или премиума по нику или Telegram ID.
    Покупка происходит через менеджера: админ начисляет монеты, они моментально падают на профиль."""
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, arow = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    target = str(data.get("target") or "").strip()
    if not target:
        return _json(False, error="target_required"), 400
    reason = str(data.get("reason") or "").strip()
    if not reason:
        return _json(False, error="reason_required"), 400
    db = get_db()
    trow = None
    if target.isdigit():
        trow = db.execute("SELECT * FROM users WHERE telegram_id=?", (int(target),)).fetchone()
    if trow is None:
        trow = db.execute("SELECT * FROM users WHERE LOWER(nick)=LOWER(?) ORDER BY telegram_id LIMIT 1", (target,)).fetchone()
    if trow is None:
        return _json(False, error="user_not_found"), 404
    uid = trow["telegram_id"]
    added_coins = 0
    premium_until = None
    if data.get("coins") not in (None, ""):
        try:
            added_coins = int(data["coins"])
        except (ValueError, TypeError):
            return _json(False, error="bad_coins"), 400
        if added_coins == 0:
            return _json(False, error="bad_coins"), 400
        db.execute("UPDATE users SET balance_f=MAX(0, COALESCE(balance_f,0)+?) WHERE telegram_id=?", (added_coins, uid))
    if data.get("premium_days") not in (None, ""):
        try:
            days = int(data["premium_days"])
        except (ValueError, TypeError):
            return _json(False, error="bad_premium"), 400
        if days != 0:
            now = int(time.time())
            cur = trow["premium_until"] or 0
            base = max(cur, now)
            premium_until = base + days * 86400 if days > 0 else max(0, base + days * 86400)
            db.execute("UPDATE users SET premium_until=? WHERE telegram_id=?", (premium_until, uid))
    elo_delta = data.get("elo_delta")
    elo_changed = False
    granted_elo_delta = None
    if elo_delta not in (None, ""):
        try:
            ed = int(elo_delta)
        except (ValueError, TypeError):
            return _json(False, error="bad_elo"), 400
        if ed != 0:
            elo_changed = True
            granted_elo_delta = ed
            urow2 = db.execute("SELECT elo FROM users WHERE telegram_id=?", (uid,)).fetchone()
            new_elo = max(100, (urow2["elo"] if urow2 else 1000) + ed)
            db.execute("UPDATE users SET elo=?, level=? WHERE telegram_id=?", (new_elo, elo_to_level(new_elo), uid))
            db.execute("INSERT INTO elo_log(match_id,user_id,before_elo,after_elo,delta,reason,changed_by,ts) VALUES(?,?,?,?,?,?,?,?)",
                       (None, uid, new_elo - ed, new_elo, ed, reason, tid, int(time.time())))
    if data.get("reset_elo"):
        # обнуление: свежий игрок для проверки калибровки — эло 1000, статистика и калибровка сброшены
        db.execute("UPDATE users SET elo=1000, level=? WHERE telegram_id=?", (elo_to_level(1000), uid))
        db.execute("INSERT OR IGNORE INTO user_stats(user_id) VALUES(?)", (uid,))
        db.execute("UPDATE user_stats SET matches=0, wins=0, losses=0, kills=0, deaths=0, calibrated_matches=0 WHERE user_id=?", (uid,))
        db.execute("DELETE FROM map_stats WHERE user_id=?", (uid,))
        db.execute("DELETE FROM elo_log WHERE user_id=?", (uid,))
    granted_kd = None
    if data.get("kd") not in (None, ""):
        # выдать конкретный K/D: задаём kills/deaths из расчёта 100 смертей
        try:
            kv = float(str(data["kd"]).replace(",", "."))
        except (ValueError, TypeError):
            return _json(False, error="bad_kd"), 400
        kv = max(0.0, min(10.0, kv))
        granted_kd = round(kv, 2)
        db.execute("INSERT OR IGNORE INTO user_stats(user_id) VALUES(?)", (uid,))
        db.execute("UPDATE user_stats SET kills=?, deaths=100 WHERE user_id=?", (int(round(kv * 100)), uid))
    final_elo = None
    if data.get("finish_calibration"):
        # завершить калибровку: итоговое эло считаем по результатам всех матчей калибровки (победы/поражения),
        # как это делал бы обычный подсчёт: +50 за победу, −25 за поражение от базы 1000
        db.execute("INSERT OR IGNORE INTO user_stats(user_id) VALUES(?)", (uid,))
        stc = db.execute("SELECT matches,wins FROM user_stats WHERE user_id=?", (uid,)).fetchone()
        w = stc["wins"] or 0
        l = max(0, (stc["matches"] or 0) - w)
        final_elo = max(100, 1000 + w * 50 - l * 25)
        db.execute("UPDATE users SET elo=?, level=? WHERE telegram_id=?", (final_elo, elo_to_level(final_elo), uid))
        db.execute("UPDATE user_stats SET calibrated_matches=10 WHERE user_id=?", (uid,))
        db.execute("INSERT INTO elo_log(match_id,user_id,before_elo,after_elo,delta,reason,changed_by,ts) VALUES(?,?,?,?,?,?,?,?)",
                   (None, uid, 1000, final_elo, final_elo - 1000, reason or "calibration_finished", tid, int(time.time())))
        notify(uid, "calibration_done", "Вы прошли калибровку!", "Ваша калибровка закончена. Ваш итоговый уровень: " + str(elo_to_level(final_elo)) + " · " + str(final_elo) + " ELO. Спасибо, что играете на нашем проекте!", {}, 1)
    if added_coins == 0 and premium_until is None and not elo_changed and not data.get("reset_elo") and not data.get("finish_calibration") and data.get("kd") in (None, ""):
        return _json(False, error="nothing_to_grant"), 400
    db.commit()
    after = db.execute("SELECT nick, balance_f, premium_until, elo, level FROM users WHERE telegram_id=?", (uid,)).fetchone()
    audit(tid, "grant", uid, None, {"coins": added_coins, "premium_until": premium_until, "elo_delta": granted_elo_delta, "reset_elo": bool(data.get("reset_elo")), "kd": granted_kd, "finish_calibration": bool(data.get("finish_calibration")), "reason": reason})
    return _json(True, granted={"coins": added_coins, "premium_until": premium_until, "elo_delta": granted_elo_delta, "reset_elo": bool(data.get("reset_elo")), "kd": granted_kd, "final_elo": final_elo, "elo": after["elo"], "level": after["level"]}, user={"id": uid, "nick": after["nick"], "balance_f": after["balance_f"], "premium_until": after["premium_until"], "elo": after["elo"], "level": after["level"]})


@bp.route("/api/admin/match/start", methods=["POST"])
def admin_match_start():
    """Ручной запуск матча из админ-панели: создаёт матч в поиске, админ — хост.
    Дальше игроки заходят через обычный подбор, код вводит хост или админ."""
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo"), 400
    data = request.get_json(silent=True) or {}
    mode = (data.get("mode") or "Обычная")
    if mode not in ("Обычная", "Премьер", "Соревновательная"):
        mode = "Обычная"
    db = get_db()
    db.execute("INSERT INTO matches(mode,status,created_at,team1_ids,team2_ids,host_id) VALUES(?,?,?,?,?,?)",
               (mode, "searching", int(time.time()), "[]", "[]", tid))
    db.commit()
    m = db.execute("SELECT * FROM matches WHERE status='searching' AND mode=? ORDER BY id DESC LIMIT 1", (mode,)).fetchone()
    audit(tid, "match_start", None, {"match_id": m["id"], "mode": mode}, {"mode": mode})
    return _json(True, match=_match_to_dict(m, db, tid))


@bp.route("/api/admin/match/test", methods=["POST"])
def admin_match_test():
    """Тестовый матч с ботами: admin+9 ботов или 10 ботов (админ наблюдает).
    Матч создаётся сразу в статусе found, боты играют сами (фон _bot_step).
    is_test=1: эло/статистика/рейтинг не меняются."""
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo"), 400
    data = request.get_json(silent=True) or {}
    mode = data.get("mode") or "Обычная"
    if mode not in ("Обычная", "Премьер", "Соревновательная", "Премьер-лига", "Квалификация"):
        mode = "Обычная"
    with_admin = bool(data.get("with_admin", True))
    db = get_db()
    now = int(time.time())
    bots = []
    for i, (bid, nick) in enumerate(zip(BOT_IDS, BOT_NICKS)):
        db.execute("INSERT OR IGNORE INTO users(telegram_id,short_id,nick,avatar,role,elo,level,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
                   (bid, 910000 + i, nick, "", "player", 1200 + i * 37, 3 + (i % 5), now, now))
        db.execute("UPDATE users SET is_bot=1, role='player', nick=?, elo=?, level=? WHERE telegram_id=?", (nick, 1200 + i * 37, 3 + (i % 5), bid))
        bots.append(bid)
    # Случайно: команда админа и голосующая за карту команда. Хост — по максимальному ELO среди участников.
    import random as _rnd
    vote_map_team = _rnd.choice([1, 2])
    participants = bots[:9] + [tid] if with_admin else list(bots)
    host = _pick_host(db, participants)
    # Матч создаётся в поиске: боты набираются постепенно (экран поиска как у людей),
    # при 10 игроках _bot_step переведёт его в found.
    if with_admin:
        if _rnd.choice([1, 2]) == 1:
            t1 = [tid]; t2 = []
        else:
            t1 = []; t2 = [tid]
        queued = {str(tid): now}
    else:
        t1 = []
        t2 = []
        queued = {}
    db.execute("INSERT INTO matches(mode,status,created_at,team1_ids,team2_ids,host_id,queued_at,is_test,vote_map_team) VALUES(?,?,?,?,?,?,?,1,?)",
               (mode, "searching", now, json.dumps(t1), json.dumps(t2), host, json.dumps(queued), vote_map_team))
    db.commit()
    m = db.execute("SELECT * FROM matches WHERE is_test=1 ORDER BY id DESC LIMIT 1").fetchone()
    _match_chat_system(db, m["id"], "Хост выбран: " + (helper_nick_of(db, host) or "бот"))
    audit(tid, "match_test_create", None, {"match_id": m["id"]}, {"with_admin": with_admin, "mode": mode, "match_id": m["id"]})
    return _json(True, match=_match_to_dict(m, db, tid))


@bp.route("/api/admin/config", methods=["POST"])
def admin_config():
    auth = _require_role("developer")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    db = get_db()
    for k, v in data.items():
        db.execute("INSERT INTO config(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, v))
    db.commit()
    audit(tid, "config_change", None, None, data)
    return _json(True)


@bp.route("/api/admin/audit")
def admin_audit():
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, items=[])
    db = get_db()
    try:
        rows = db.execute(
            "SELECT a.*, ua.nick AS actor_nick, ut.nick AS target_nick FROM audit_log a "
            "LEFT JOIN users ua ON ua.telegram_id=a.actor_id LEFT JOIN users ut ON ut.telegram_id=a.target_id "
            "ORDER BY a.ts DESC LIMIT 200"
        ).fetchall()
    except Exception:
        rows = db.execute("SELECT * FROM audit_log ORDER BY ts DESC LIMIT 200").fetchall()
    items = []
    for r in rows:
        keys = r.keys()
        items.append({
            "id": r["id"], "actor_id": r["actor_id"], "action": r["action"], "target_id": r["target_id"],
            "old_value": r["old_value"], "new_value": r["new_value"], "ts": r["ts"],
            "device": (r["device"] if "device" in keys else "") or "",
            "actor_nick": (r["actor_nick"] if "actor_nick" in keys else "") or "",
            "target_nick": (r["target_nick"] if "target_nick" in keys else "") or "",
        })
    return _json(True, items=items)


@bp.route("/api/helper/chsp_request", methods=["POST"])
def helper_chsp_request():
    """Хелпер формирует заявку на ЧСП и отправляет её менеджеру (фиксируем в журнале)."""
    auth = _require_role("helper")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    target = data.get("target_id")
    nick = (data.get("nick") or "").strip()[:80]
    reason = (data.get("reason") or "").strip()[:1000]
    rule = (data.get("rule") or "").strip()[:500]
    if not target or not reason:
        return _json(False, error="reason_required"), 400
    audit(tid, "chsp_request", target, None, {"nick": nick, "reason": reason, "rule": rule})
    try:
        db = get_db()
        for adm in db.execute("SELECT telegram_id FROM users WHERE role IN ('admin','developer')").fetchall():
            notify(adm["telegram_id"], "chsp_request", "Заявка на ЧСП", (nick or "Игрок") + " · " + reason, {"chsp": 1}, 1)
    except Exception:
        pass
    return _json(True)


@bp.route("/api/admin/promo", methods=["POST"])
def admin_promo_create():
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    data = request.get_json(silent=True) or {}
    db = get_db()
    code = (data.get("code") or "").strip().upper()
    db.execute("INSERT INTO promo_codes(code,type,value,limit_total,limit_per_user,expires_at,enabled,created_by,ts) VALUES(?,?,?,?,?,?,?,?,?)",
               (code, data.get("type", "discount"), data.get("value"), data.get("limit_total", 0), data.get("limit_per_user", 0), data.get("expires_at", 0), 1, tid, int(time.time())))
    db.commit()
    return _json(True)


@bp.route("/api/admin/promo/<code>/disable", methods=["POST"])
def admin_promo_disable(code):
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True)
    db = get_db()
    db.execute("UPDATE promo_codes SET enabled=0 WHERE code=?", (code,))
    db.commit()
    return _json(True)


@bp.route("/api/admin/backup")
def admin_backup():
    auth = _require_role("admin")
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(False, error="demo"), 403
    return send_file(DB_PATH, as_attachment=True, download_name="flare.db")


# ---- upload ----
@bp.route("/api/upload", methods=["POST"])
def upload():
    auth = _require_auth()
    if isinstance(auth[1], tuple):
        return auth[1]
    tid, role, row = auth[0]
    if tid == "demo":
        return _json(True, url="/demo.png")
    if "file" not in request.files:
        return _json(False, error="no_file"), 400
    f = request.files["file"]
    data = f.read()
    # type check by content
    kind = _detect_image_type(data)
    if not kind:
        return _json(False, error="bad_type"), 400
    max_mb = cfg_int("max_upload_mb", 10)
    if len(data) > max_mb * 1024 * 1024:
        return _json(False, error="too_large"), 400
    name = uuid.uuid4().hex + "." + kind
    path = os.path.join(UPLOAD_DIR, name)
    with open(path, "wb") as fh:
        fh.write(data)
    return _json(True, url=f"/uploads/{name}")


def _detect_image_type(data):
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:4] == b"GIF8":
        return "gif"
    return None


# ---- background scheduler (timers persist via DB) ----
def _bg_conn():
    c = sqlite3.connect(DB_PATH, timeout=30)
    c.row_factory = sqlite3.Row
    return c


BOT_NICKS = ["Viper", "Nova", "Kira", "Rex", "Zevs", "Mira", "Onyx", "Fenix", "Ghost", "Talon"]
BOT_IDS = list(range(900001, 900011))


def _bot_due(conn, mid, key, value, now):
    """Расписание действий бота в match_events: (срок наступил, стабильное значение)."""
    import random as _rnd
    for ev in conn.execute("SELECT payload FROM match_events WHERE match_id=? AND type='bot_schedule'", (mid,)).fetchall():
        try:
            p = json.loads(ev["payload"] or "{}")
        except Exception:
            continue
        if p.get("key") == key:
            return now >= int(p.get("at") or 0), p.get("value")
    lo = cfg_int("bot_delay_min", 1); hi = cfg_int("bot_delay_max", 8)
    if hi < lo:
        lo, hi = hi, lo
    delay = _rnd.randint(lo, hi) if hi > lo else lo
    conn.execute("INSERT INTO match_events(match_id,type,payload,ts) VALUES(?,?,?,?)",
                 (mid, "bot_schedule", json.dumps({"key": key, "at": now + delay, "value": value}), now))
    conn.commit()
    return delay <= 0, value


def _bot_step(conn, m, now):
    """Один шаг ботов в тестовом матче. True — обработано, обычная логика не нужна."""
    import random as _rnd
    from collections import Counter as _Counter
    mid = m["id"]; status = m["status"]
    t1 = json.loads(m["team1_ids"] or "[]"); t2 = json.loads(m["team2_ids"] or "[]")
    bots = set()
    for uid in t1 + t2:
        r = conn.execute("SELECT is_bot FROM users WHERE telegram_id=?", (uid,)).fetchone()
        if r and r["is_bot"]:
            bots.add(uid)
    if status == "searching":
        # Боты набираются по одному с задержками — видно на экране поиска
        queued = json.loads(m["queued_at"] or "{}")
        changed = False
        for uid in BOT_IDS:
            if uid in t1 or uid in t2:
                continue
            due, _v = _bot_due(conn, mid, "join:%s" % uid, 1, now)
            if due:
                if len(t1) <= len(t2) and len(t1) < 5:
                    t1.append(uid)
                elif len(t2) < 5:
                    t2.append(uid)
                else:
                    continue
                queued[str(uid)] = now
                changed = True
        if len(t1) + len(t2) >= 10:
            conn.execute("UPDATE matches SET status='found', found_at=?, team1_ids=?, team2_ids=?, queued_at=? WHERE id=?", (now, json.dumps(t1), json.dumps(t2), json.dumps(queued), mid))
        elif changed:
            conn.execute("UPDATE matches SET team1_ids=?, team2_ids=?, queued_at=? WHERE id=?", (json.dumps(t1), json.dumps(t2), json.dumps(queued), mid))
        conn.commit()
        return True
    if status in ("found", "confirming"):
        confirmed = json.loads(m["confirmed_ids"] or "[]")
        changed = False
        for uid in (t1 + t2):
            if uid in bots and uid not in confirmed:
                due, _v = _bot_due(conn, mid, "confirm:%s" % uid, 1, now)
                if due:
                    confirmed.append(uid); changed = True
        if len(confirmed) >= len(t1 + t2) and (t1 + t2):
            conn.execute("UPDATE matches SET status='mapvote', map_vote_at=?, confirmed_ids=? WHERE id=?", (now, json.dumps(confirmed), mid))
        elif changed:
            conn.execute("UPDATE matches SET status='confirming', confirmed_ids=? WHERE id=?", (json.dumps(confirmed), mid))
        conn.commit()
        return True
    if status == "mapvote":
        votes = json.loads(m["map_votes"] or "{}")
        pool = get_map_pool()
        _vmt, t1, _vst = _vote_teams(m)
        for uid in t1:
            if uid in bots and str(uid) not in votes:
                due, val = _bot_due(conn, mid, "map:%s" % uid, _rnd.choice(pool), now)
                if due and val in pool:
                    votes[str(uid)] = val
        if t1 and all(str(u) in votes for u in t1):
            c = _Counter(votes[str(u)] for u in t1)
            top = max(c.values()); leaders = [mp for mp, n in c.items() if n == top]
            chosen = _rnd.choice(leaders) if len(leaders) > 1 else leaders[0]
            conn.execute("UPDATE matches SET map=?, status='side', side_vote_at=?, map_votes=? WHERE id=?", (chosen, now, json.dumps(votes), mid))
        else:
            conn.execute("UPDATE matches SET map_votes=? WHERE id=?", (json.dumps(votes), mid))
        conn.commit()
        return True
    if status == "side":
        votes = json.loads(m["side_votes"] or "{}")
        _vmt2, _vmp2, t2 = _vote_teams(m)
        for uid in t2:
            if uid in bots and str(uid) not in votes:
                due, val = _bot_due(conn, mid, "side:%s" % uid, _rnd.choice(["КТ", "Т"]), now)
                if due:
                    votes[str(uid)] = val
        if t2 and all(str(u) in votes for u in t2):
            c = _Counter(votes[str(u)] for u in t2)
            top = max(c.values()); leaders = [s for s, n in c.items() if n == top]
            chosen = _rnd.choice(leaders) if len(leaders) > 1 else leaders[0]
            conn.execute("UPDATE matches SET side=?, status='host', host_deadline_at=?, side_votes=? WHERE id=?", (chosen, now + cfg_int("host_code_timeout", 180), json.dumps(votes), mid))
        else:
            conn.execute("UPDATE matches SET side_votes=? WHERE id=?", (json.dumps(votes), mid))
        conn.commit()
        return True
    if status == "host":
        host = m["host_id"]
        if host in bots:
            if not m["room_code"]:
                due, val = _bot_due(conn, mid, "code", "BOT-%04d" % _rnd.randint(1000, 9999), now)
                if due:
                    conn.execute("UPDATE matches SET room_code=?, code_at=?, host_deadline_at=NULL WHERE id=?", (val, now, mid))
                    conn.commit()
                    _match_chat_system(conn, mid, "Код введён")
            else:
                due, _v = _bot_due(conn, mid, "start", 1, now)
                if due:
                    conn.execute("UPDATE matches SET status='running', started_at=?, results_open_at=? WHERE id=?",
                                 (now, now + cfg_int("bot_results_delay", 5), mid))
                    conn.commit()
                    _match_chat_system(conn, mid, "Матч начался")
        return True
    if status == "running":
        ro = m["results_open_at"] or 0
        if ro and now >= ro:
            for idx, uid in enumerate(t1 + t2):
                if uid not in bots:
                    continue
                exists = conn.execute("SELECT 1 FROM match_players WHERE match_id=? AND user_id=?", (mid, uid)).fetchone()
                if not exists:
                    team = 1 if uid in t1 else 2
                    conn.execute("""INSERT INTO match_players(match_id,user_id,team,kills,deaths,submitted_result,screenshot_path,submitted_at)
                                    VALUES(?,?,?,?,?,?,NULL,?)""",
                                 (mid, uid, team, 8 + (idx % 10), 5 + (idx % 7), 1 if team == 1 else 2, now))
            conn.commit()
        return False  # дальше обычная логика завершения (эло для is_test пропускается)
    return False


def _notify_helpers_check(conn, mid):
    """Бот отправил матч на проверку: уведомление хелперам + системное сообщение в чат матча."""
    try:
        _match_chat_system(conn, mid, "Бот отправил матч на проверку хелперам")
    except Exception:
        pass
    try:
        for h in conn.execute("SELECT telegram_id FROM users WHERE role IN ('helper','admin','developer')").fetchall():
            try:
                notify(h["telegram_id"], "match_helper_check", "Матч на проверке", "Бот отправил вам матч на проверку: матч #" + str(mid), {"match_id": mid}, 1)
            except Exception:
                pass
    except Exception:
        pass


def _process_matches():
    try:
        conn = _bg_conn()
        now = int(time.time())
        rows = conn.execute("SELECT * FROM matches WHERE status NOT IN ('finished','cancelled')").fetchall()
        for m in rows:
            mid = m["id"]
            status = m["status"]
            if "is_test" in m.keys() and m["is_test"] and _bot_step(conn, m, now):
                continue
            confirm_to = cfg_int("confirm_timeout", 30)
            map_to = cfg_int("map_vote_timeout", 30)
            side_to = cfg_int("side_vote_timeout", 30)
            host_to = cfg_int("host_code_timeout", 180)
            results_delay = cfg_int("results_open_delay", 600)
            transfer_delay = cfg_int("helper_transfer_delay", 900)
            # stuck-матчи: промежуточная стадия дольше stuck_minutes → отмена, игроки в очередь, запись в журнал
            _stuck_limit = cfg_int("stuck_minutes", 15) * 60
            _stage_start = {"mapvote": m["map_vote_at"], "side": m["side_vote_at"], "host": m["side_vote_at"]}.get(status)
            if _stage_start and now - int(_stage_start or 0) >= _stuck_limit and status in ("mapvote", "side", "host"):
                allp = json.loads(m["team1_ids"] or "[]") + json.loads(m["team2_ids"] or "[]")
                conn.execute("UPDATE matches SET status='cancelled', cancel_reason='stuck' WHERE id=?", (mid,))
                conn.execute("INSERT INTO audit_log(actor_id,action,target_id,old_value,new_value,ts) VALUES(?,?,?,?,?,?)",
                             (None, "match_stuck_cancelled", mid, json.dumps({"status": status}), json.dumps({"stuck_minutes": cfg_int("stuck_minutes", 15)}), now))
                conn.commit()
                for u in allp:
                    _return_to_queue(conn, u, m["mode"], now)
                    try:
                        notify(u, "match_cancelled", "Матч отменён", "Матч застрял на этапе и был отменён. Вы возвращены в поиск.", {"match_id": mid}, 1)
                    except Exception:
                        pass
                continue
            if status in ("found", "confirming"):
                found_at = m["found_at"] or m["created_at"] or now
                if now - found_at >= confirm_to:
                    confirmed = json.loads(m["confirmed_ids"] or "[]")
                    t1 = json.loads(m["team1_ids"] or "[]")
                    t2 = json.loads(m["team2_ids"] or "[]")
                    allp = t1 + t2
                    nonconf = [u for u in allp if u not in confirmed]
                    conn.execute("UPDATE matches SET status='cancelled', cancel_reason='no_confirm' WHERE id=?", (mid,))
                    cd_until = now + cfg_int("noconfirm_cooldown", 300)
                    for u in nonconf:
                        conn.execute("INSERT INTO queue_cooldowns(user_id,until,reason,ts) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET until=excluded.until, reason=excluded.reason, ts=excluded.ts",
                                     (u, cd_until, "no_confirm", now))
                    conn.execute("INSERT INTO audit_log(actor_id,action,target_id,old_value,new_value,ts) VALUES(?,?,?,?,?,?)",
                                 (None, "match_no_confirm", mid, None, json.dumps({"confirmed": confirmed, "cooldown_until": cd_until}), now))
                    conn.commit()
                    # подтвердившие возвращаются в очередь, неподтвердившие — в кулдаун
                    for u in confirmed:
                        if u in allp:
                            _return_to_queue(conn, u, m["mode"], now)
                    for u in allp:
                        try:
                            if u in confirmed:
                                notify(u, "match_cancelled", "Матч отменён", "Не все подтвердили. Вы возвращены в поиск.", {"match_id": mid}, 1)
                            else:
                                notify(u, "match_cancelled", "Матч отменён", "Вы не подтвердили участие. Поиск временно недоступен.", {"match_id": mid}, 1)
                        except Exception:
                            pass
            elif status == "mapvote":
                started = m["map_vote_at"] or now
                if now - started >= map_to:
                    votes = json.loads(m["map_votes"] or "{}")
                    _bgmt, t1, _bgside = _vote_teams(m)
                    from collections import Counter
                    c = Counter(votes.get(str(u)) for u in t1 if votes.get(str(u)))
                    if c:
                        top = max(c.values()); leaders = [mp for mp, n in c.items() if n == top]
                        import random
                        chosen = random.choice(leaders) if len(leaders) > 1 else leaders[0]
                    else:
                        import random
                        chosen = random.choice(get_map_pool())
                    conn.execute("UPDATE matches SET map=?, status='side', side_vote_at=? WHERE id=?", (chosen, now, mid))
                    conn.commit()
            elif status == "side":
                started = m["side_vote_at"] or now
                if now - started >= side_to:
                    votes = json.loads(m["side_votes"] or "{}")
                    _bgmt2, _bgmap2, t2 = _vote_teams(m)
                    from collections import Counter
                    c = Counter(votes.get(str(u)) for u in t2 if votes.get(str(u)))
                    if c:
                        top = max(c.values()); leaders = [s for s, n in c.items() if n == top]
                        import random
                        chosen = random.choice(leaders) if len(leaders) > 1 else leaders[0]
                    else:
                        import random
                        chosen = random.choice(["КТ", "Т"])
                    deadline = now + host_to
                    conn.execute("UPDATE matches SET side=?, status='host', host_deadline_at=? WHERE id=?", (chosen, deadline, mid))
                    conn.commit()
            elif status == "host":
                deadline = m["host_deadline_at"] or now
                if now > deadline:
                    # reassign host to next by matches
                    allp = json.loads(m["team1_ids"] or "[]") + json.loads(m["team2_ids"] or "[]")
                    cur_host = m["host_id"]
                    idx = allp.index(cur_host) if cur_host in allp else -1
                    nxt = allp[(idx + 1) % len(allp)] if allp else cur_host
                    conn.execute("UPDATE matches SET host_id=?, host_deadline_at=? WHERE id=?", (nxt, now + host_to, mid))
                    conn.commit()
                    _nn = conn.execute("SELECT nick FROM users WHERE telegram_id=?", (nxt,)).fetchone()
                    _match_chat_system(conn, mid, "Новый хост: " + ((_nn["nick"] if _nn else "?") or "?") + " (предыдущий не ввёл код вовремя)")
                    for u in allp:
                        try:
                            notify(u, "host_changed", "Смена хоста", "Новый хост назначен", {"match_id": mid}, 0)
                        except Exception:
                            pass
            elif status == "running":
                ro = m["results_open_at"] or 0
                # Дедлайн итогов: ro + 2 минуты (тест: +5 сек). К дедлайну: все сдали и сходятся — бот завершает;
                # иначе (хоть бы и 2-3 человека сдали) матч автоматически уходит хелперам на проверку.
                if ro:
                    verify_delay = 5 if ("is_test" in m.keys() and m["is_test"]) else 120
                    if now >= ro + verify_delay:
                        subs = conn.execute("SELECT * FROM match_players WHERE match_id=?", (mid,)).fetchall()
                        t1 = json.loads(m["team1_ids"] or "[]")
                        t2 = json.loads(m["team2_ids"] or "[]")
                        t1wins = sum(1 for s in subs if s["user_id"] in t1 and s["submitted_result"] == 1)
                        t2wins = sum(1 for s in subs if s["user_id"] in t2 and s["submitted_result"] == 1)
                        winner = None
                        _flagged_n = 0
                        try:
                            _flagged_n = conn.execute("SELECT COUNT(*) c FROM match_players WHERE match_id=? AND COALESCE(flagged,0)=1", (mid,)).fetchone()["c"]
                        except Exception:
                            _flagged_n = 0
                        if len(subs) >= len(t1) + len(t2) and len(t1) + len(t2) > 0 and _flagged_n == 0:
                            if t1wins == len(t1) and t2wins == 0:
                                winner = 1
                            elif t2wins == len(t2) and t1wins == 0:
                                winner = 2
                        if winner and not ("is_test" in m.keys() and m["is_test"]):
                            try:
                                _apply_match_elo_db(conn, m, winner, None, "auto")
                            except Exception as e:
                                log.warning("auto elo err: %s", e)
                            conn.execute("UPDATE matches SET status='finished', winner_team=? WHERE id=?", (winner, mid))
                            conn.commit()
                            for u in t1 + t2:
                                try:
                                    _d = conn.execute("SELECT COALESCE(SUM(delta),0) s FROM elo_log WHERE match_id=? AND user_id=?", (mid, u)).fetchone()["s"]
                                    _win = (u in t1 and winner == 1) or (u in t2 and winner == 2)
                                    _mapa = m["map"] or "—"
                                    notify(u, "match_result", ("Выиграли" if _win else "Проиграли") + " · " + _mapa, "Матч #%d · ELO %+d · Автоподтверждение" % (mid, int(_d or 0)), {"match_id": mid, "win": _win, "elo_delta": int(_d or 0), "map": m["map"]}, 1)
                                except Exception:
                                    pass
                            continue
                        conn.execute("UPDATE matches SET status='helper', helper_transfer_at=? WHERE id=?", (now, mid))
                        conn.commit()
                        _notify_helpers_check(conn, mid)
                        for u in t1 + t2:
                            try:
                                notify(u, "match_transferred", "Матч передан хелперам", "Бот отправил матч на проверку хелперам.", {"match_id": mid}, 1)
                            except Exception:
                                pass
                        continue
        conn.close()
    except Exception as e:
        log.warning("bg process_matches err: %s", e)


def _apply_match_elo_db(conn, m, winner_team, changed_by, reason):
    """То же, что _apply_match_elo, но на отдельном соединении из фонового потока."""
    t1 = json.loads(m["team1_ids"] or "[]")
    t2 = json.loads(m["team2_ids"] or "[]")

    def _apply(uid, team):
        row = conn.execute("SELECT elo FROM users WHERE telegram_id=?", (uid,)).fetchone()
        if not row:
            return
        before = row["elo"]
        in_calib = _in_calib(conn, uid)
        won = (team == winner_team)
        delta = 0 if in_calib else _elo_delta(before, won)
        after = max(100, before + delta)
        if not in_calib:
            conn.execute("UPDATE users SET elo=?, level=? WHERE telegram_id=?", (after, elo_to_level(after), uid))
        conn.execute(
            "INSERT INTO elo_log(match_id,user_id,before_elo,after_elo,delta,reason,changed_by,ts) VALUES(?,?,?,?,?,?,?,?)",
            (m["id"], uid, before, after, delta, reason, changed_by, int(time.time())),
        )
        conn.execute("INSERT OR IGNORE INTO user_stats(user_id) VALUES(?)", (uid,))
        if _in_calib(conn, uid):
            conn.execute("UPDATE user_stats SET matches=matches+1, wins=wins+?, calibrated_matches=MIN(calibrated_matches+1,10) WHERE user_id=?", (1 if won else 0, uid))
        else:
            conn.execute("UPDATE user_stats SET matches=matches+1, wins=wins+? WHERE user_id=?", (1 if won else 0, uid))
        mp = conn.execute("SELECT kills,deaths FROM match_players WHERE match_id=? AND user_id=?", (m["id"], uid)).fetchone()
        if mp:
            conn.execute("UPDATE user_stats SET kills=kills+?, deaths=deaths+? WHERE user_id=?", (mp["kills"] or 0, mp["deaths"] or 0, uid))
        if m["map"]:
            conn.execute("INSERT OR IGNORE INTO map_stats(user_id,map,matches,wins) VALUES(?,?,0,0)", (uid, m["map"]))
            conn.execute("UPDATE map_stats SET matches=matches+1, wins=wins+? WHERE user_id=? AND map=?", (1 if won else 0, uid, m["map"]))

    for uid in t1:
        _apply(uid, 1)
    for uid in t2:
        _apply(uid, 2)
    conn.execute("UPDATE matches SET elo_applied=1 WHERE id=?", (m["id"],))
    conn.commit()


def _premium_notified(conn, uid, ntype, premium_until):
    """Было ли уже такое уведомление про именно этот срок премиума (дедупликация без миграции схемы)."""
    for r in conn.execute("SELECT data_json FROM notifications WHERE user_id=? AND type=?", (uid, ntype)).fetchall():
        try:
            data = json.loads(r["data_json"]) if r["data_json"] else None
        except Exception:
            continue
        if data and data.get("premium_until") == premium_until:
            return True
    return False


def _premium_insert(conn, uid, ntype, title, body, premium_until):
    conn.execute(
        "INSERT INTO notifications(user_id,type,title,body,data_json,clickable,read,ts) VALUES(?,?,?,?,?,1,0,?)",
        (uid, ntype, title, body, json.dumps({"premium_until": premium_until, "shop": 1}), int(time.time())),
    )


def _process_premium(conn):
    """Премиум-уведомления: за 3 дня до конца и в день окончания. Сервер — источник правды по premium_until."""
    now = int(time.time())
    rows = conn.execute("SELECT telegram_id, premium_until FROM users WHERE premium_until>0").fetchall()
    for r in rows:
        uid, until = r["telegram_id"], r["premium_until"]
        if until <= now:
            # день окончания: одно уведомление на этот срок, затем сбрасываем premium_until
            if not _premium_notified(conn, uid, "premium_expired", until):
                _premium_insert(conn, uid, "premium_expired", "Премиум закончился",
                                "Ваш Flare Premium закончился. Продлите его в магазине, чтобы сохранить украшения.", until)
            conn.execute("UPDATE users SET premium_until=0 WHERE telegram_id=? AND premium_until=?", (uid, until))
            # автоматический сброс премиум-визуала на обычный (купленные украшения не трогаем)
            urow = conn.execute("SELECT role, equipped_deco, equipped_frame_color, equipped_bg, avatar FROM users WHERE telegram_id=?", (uid,)).fetchone()
            if urow and urow["role"] not in ("admin", "developer"):
                owned = set()
                try:
                    owned = {r[0] for r in conn.execute("SELECT item FROM purchases WHERE user_id=?", (uid,)).fetchall()}
                except Exception:
                    pass
                sets = []
                if urow["equipped_deco"] and urow["equipped_deco"] not in owned:
                    sets.append("equipped_deco=''")
                if urow["equipped_frame_color"] and FRAME_KEYS.get(urow["equipped_frame_color"]) and urow["equipped_frame_color"] not in owned:
                    sets.append("equipped_frame_color='orange'")
                if urow["equipped_bg"] and (str(urow["equipped_bg"]).startswith("/uploads/")):
                    sets.append("equipped_bg=''")
                av = str(urow["avatar"] or "")
                if av.startswith("/uploads/") and (av.endswith(".gif") or av.endswith(".mp4")):
                    sets.append("avatar=''")
                if sets:
                    conn.execute("UPDATE users SET " + ", ".join(sets) + " WHERE telegram_id=?", (uid,))
        elif until - now <= 3 * 86400:
            if not _premium_notified(conn, uid, "premium_expiring", until):
                days_left = max(1, -(-(until - now) // 86400))  # ceil
                _premium_insert(conn, uid, "premium_expiring", "Премиум заканчивается скоро",
                                "До окончания Flare Premium осталось дн.: %d. Продлите его в магазине." % days_left, until)


def _expire_loop():
    try:
        conn = _bg_conn()
        now = int(time.time())
        # expire bans
        conn.execute("UPDATE bans SET status='expired' WHERE status='active' AND expires_at>0 AND expires_at<=?", (now,))
        conn.execute("DELETE FROM mutes WHERE expires_at>0 AND expires_at<=?", (now,))
        # sync user flags
        for r in conn.execute("SELECT telegram_id FROM users").fetchall():
            uid = r["telegram_id"]
            ab = conn.execute("SELECT 1 FROM bans WHERE user_id=? AND status='active'", (uid,)).fetchone()
            am = conn.execute("SELECT 1 FROM mutes WHERE user_id=? AND (expires_at=0 OR expires_at>?)", (uid, now)).fetchone()
            conn.execute("UPDATE users SET is_banned=?, is_muted=? WHERE telegram_id=?", (1 if ab else 0, 1 if am else 0, uid))
        _process_premium(conn)
        conn.commit()
        conn.close()
    except Exception as e:
        log.warning("expire loop err: %s", e)


def _bg_loop():
    while True:
        try:
            _process_matches()
            _expire_loop()
        except Exception as e:
            log.warning("bg loop err: %s", e)
        time.sleep(5)


threading.Thread(target=_bg_loop, daemon=True, name="flare-bg").start()

