import os
import io
import json
import sys
import hmac
import hashlib
import mimetypes
import shutil
import tempfile
import time
import uuid
import logging
import threading
import urllib.parse
import urllib.request
import urllib.error

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    # Fallback: читаем .env вручную, чтобы токен работал без пакета.
    _env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
    if os.path.isfile(_env_path):
        with open(_env_path, encoding="utf-8") as _fh:
            for _line in _fh:
                _line = _line.strip()
                if not _line or _line.startswith("#") or "=" not in _line:
                    continue
                _k, _v = _line.split("=", 1)
                os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))

from flask import Flask, request, jsonify, send_file, abort
from flask_socketio import SocketIO, emit, join_room

try:
    from sillydev import monitoring
    from sillydev.monitoring.wsgi import MonitoringMiddleware
    monitoring.init(service="flare-faceit")
    _SILLYDEV = True
except Exception:  # noqa: BLE001
    _SILLYDEV = False
    MonitoringMiddleware = None

logging.basicConfig(
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    level=logging.INFO,
)
log = logging.getLogger("xero")
log.info("SillyDev deploy test: %s", time.strftime("%Y-%m-%d %H:%M:%S"))

TOKEN = os.environ.get("BOT_TOKEN", "9272871777:AAGp-nfdwn-92-WW7Yza0NPK-5ChUiWBUzk")
WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://xeroox0215-ctrl.github.io/myshop/")
ADMIN_ID = int(os.environ.get("ADMIN_ID", "1494459013"))
ADMIN_USERNAME = (os.environ.get("ADMIN_USERNAME") or "xeroox9").lstrip('@')
BOT_DIR = os.path.dirname(os.path.abspath(__file__))
API = f"https://api.telegram.org/bot{TOKEN}"

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'xero_secret_key')
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")
if _SILLYDEV and MonitoringMiddleware is not None:
    app.wsgi_app = MonitoringMiddleware(app.wsgi_app)

# ---------------------------------------------------------------- состояние
active_tickets = {}      # ticket_id -> {user_name, user_id, messages, unread_admin, created}
active_orders = []       # список заказов
orders_seen = set()      # txCode / id уже принятых заказов (дедуп)
deleted_tickets = []     # id тикетов, удалённых админом (чтобы кэш их не вернул)
archived_tickets = {}    # ticket_id -> тикет, ушедший в архив (когда список переполнен)
MAX_ACTIVE_TICKETS = int(os.environ.get('MAX_ACTIVE_TICKETS', '10'))

# Кто сейчас в сети: мини-апп админа держит сокет, а покупатели пишут в поддержку.
admin_seen = {}         # sid -> время последней активности
ADMIN_ONLINE_TTL = 180  # секунд без активности — считаем «не в сети»
state_lock = threading.Lock()

# Зеркало заказов на диск: если Render перезапустится, заказы не пропадут.
ORDERS_FILE = os.path.join(BOT_DIR, "orders_store.json")


def save_orders():
    """Сохраняем последние заказы, чтобы перезапуск процесса их не стёр."""
    with state_lock:
        snapshot = [dict(o) for o in active_orders[-400:]]
    try:
        tmp = ORDERS_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(snapshot, fh, ensure_ascii=False)
        os.replace(tmp, ORDERS_FILE)
    except Exception as exc:  # noqa: BLE001
        log.warning("Заказы не сохранились на диск: %s", exc)


def load_orders():
    """Поднимаем заказы с диска при старте (перезапуск Render)."""
    try:
        with open(ORDERS_FILE, "r", encoding="utf-8") as fh:
            data = json.load(fh)
    except FileNotFoundError:
        return
    except Exception as exc:  # noqa: BLE001
        log.warning("Заказы с диска не прочитать: %s", exc)
        return
    if not isinstance(data, list):
        return

    restored = 0
    with state_lock:
        for raw in data:
            if not isinstance(raw, dict):
                continue
            key = order_key(raw)
            if not key or key in orders_seen:
                continue
            orders_seen.add(key)
            active_orders.append(raw)
            restored += 1
    if restored:
        log.info("Восстановлено заказов с диска: %s", restored)


# ---------------------------------------------------------------- Telegram API
def tg_call(method, payload=None, timeout=10):
    """Прямой вызов Bot API. Без PTB и event loop — работает на любом тарифе Render."""
    url = f"{API}/{method}"
    data = json.dumps(payload or {}).encode("utf-8")
    req = urllib.request.Request(
        url, data=data, headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as exc:
        body = ""
        try:
            body = exc.read().decode("utf-8", "replace")[:300]
        except Exception:  # noqa: BLE001
            pass
        log.warning("Telegram %s -> HTTP %s: %s", method, exc.code, body)
    except Exception as exc:  # noqa: BLE001
        log.warning("Telegram %s недоступен: %s", method, exc)
    return None


# ------------------------------------------------- очередь уведомлений админу
# Одна попытка sendMessage теряется, если Render в этот момент засыпает,
# перезапускается или Telegram ответил ошибкой. Поэтому уведомления кладём
# в очередь на диск и повторяем, пока не дойдёт.
NOTIFY_QUEUE_FILE = os.path.join(BOT_DIR, "notify_queue.json")
notify_queue = []      # [{text, keyboard, tries, due}]
notify_lock = threading.Lock()
notify_wake = threading.Event()
NOTIFY_BACKOFF = (10, 20, 40, 60, 120, 300, 600)
NOTIFY_MAX_TRIES = 20


def _save_notify_queue():
    try:
        with open(NOTIFY_QUEUE_FILE, "w", encoding="utf-8") as fh:
            json.dump(notify_queue[-200:], fh, ensure_ascii=False)
    except Exception as exc:  # noqa: BLE001
        log.warning("Очередь уведомлений не сохранилась: %s", exc)


def _load_notify_queue():
    try:
        with open(NOTIFY_QUEUE_FILE, "r", encoding="utf-8") as fh:
            data = json.load(fh)
    except FileNotFoundError:
        return
    except Exception as exc:  # noqa: BLE001
        log.warning("Очередь уведомлений не прочитать: %s", exc)
        return
    if not isinstance(data, list):
        return
    now = time.time()
    with notify_lock:
        for raw in data:
            if not isinstance(raw, dict) or not str(raw.get("text") or "").strip():
                continue
            notify_queue.append({
                "text": str(raw.get("text")),
                "keyboard": raw.get("keyboard"),
                "tries": int(raw.get("tries") or 0),
                "due": now,
            })
    if notify_queue:
        log.info("В очереди уведомлений %s неотправленных", len(notify_queue))


def _send_admin_once(item):
    payload = {"chat_id": ADMIN_ID, "text": item["text"], "disable_web_page_preview": True}
    if item.get("keyboard"):
        payload["reply_markup"] = item["keyboard"]
    result = tg_call("sendMessage", payload, timeout=15)
    return bool(result and result.get("ok"))


def _notify_worker():
    """Разгребает очередь: сразу после постановки и дальше по расписанию."""
    while True:
        notify_wake.wait(15)
        notify_wake.clear()
        with notify_lock:
            pending = list(notify_queue)
        for item in pending:
            if item.get("due", 0) > time.time():
                continue
            ok = _send_admin_once(item)
            with notify_lock:
                if ok:
                    for idx, queued in enumerate(notify_queue):
                        if queued is item:
                            notify_queue.pop(idx)
                            break
                    _save_notify_queue()
                    continue
                item["tries"] = item.get("tries", 0) + 1
                if item["tries"] >= NOTIFY_MAX_TRIES:
                    log.warning("Уведомление админу не ушло после %s попыток: %s",
                                item["tries"], item["text"][:80])
                    for idx, queued in enumerate(notify_queue):
                        if queued is item:
                            notify_queue.pop(idx)
                            break
                else:
                    delay = NOTIFY_BACKOFF[min(item["tries"] - 1, len(NOTIFY_BACKOFF) - 1)]
                    item["due"] = time.time() + delay
                    log.warning("Уведомление админу не ушло (попытка %s), повтор через %s с",
                                item["tries"], delay)
                _save_notify_queue()


def notify_admin_tg(text, keyboard=None):
    """Уведомление админу: пишем в очередь и будим отправителя. Не блокирует обработчик."""
    if not str(text or "").strip():
        return
    with notify_lock:
        notify_queue.append({
            "text": text,
            "keyboard": keyboard,
            "tries": 0,
            "due": time.time(),
        })
        _save_notify_queue()
    notify_wake.set()


_load_notify_queue()
threading.Thread(target=_notify_worker, daemon=True, name="notify-admin").start()

# Какой заказ уже показан админу в боте. Защита от повторов и от потери текста,
# когда мини-апп присылает один и тот же заказ второй раз.
NOTIFIED_ORDERS_FILE = os.path.join(BOT_DIR, "notified_orders.json")
notified_orders = set()


def _load_notified_orders():
    try:
        with open(NOTIFIED_ORDERS_FILE, "r", encoding="utf-8") as fh:
            data = json.load(fh)
    except Exception:  # noqa: BLE001
        return
    if isinstance(data, list):
        notified_orders.update(str(x) for x in data)


def _save_notified_orders():
    try:
        with open(NOTIFIED_ORDERS_FILE, "w", encoding="utf-8") as fh:
            json.dump(sorted(notified_orders)[-1500:], fh)
    except Exception as exc:  # noqa: BLE001
        log.warning("Список уведомлённых заказов не сохранился: %s", exc)


def notify_order(order):
    """Текст о заказе админу в бот — ровно один раз на каждый заказ."""
    if not isinstance(order, dict):
        return False
    key = order_key(order)
    if not key or str(key) in notified_orders:
        return False
    notified_orders.add(str(key))
    _save_notified_orders()
    notify_admin_tg(order_notification(order))
    return True


_load_notified_orders()


# ---------------------------------------------------------------- ИИ-поддержка
AI_API_URL = os.environ.get("AI_API_URL", "https://api.openai.com/v1/chat/completions").strip()
AI_MODEL = os.environ.get("AI_MODEL", "gpt-4o-mini").strip()
OPENAI_API_KEY = (os.environ.get("OPENAI_API_KEY") or "").strip()
AI_TIMEOUT = 10          # секунд на ответ модели, потом отвечаем по правилам
AI_CACHE_TTL = 3600
ai_cache = {}            # вопрос -> (время, ответ)

SHOP_FACTS = (
    "Магазин Xeroox Cleaner (@xerooxstor_bot). Главный товар — приложение Xeroox Cleaner: "
    "Cleaner v1.1 Стандарт (75 ⭐) — наш VPN, который меняет IP, и удаление всех данных Minecraft в один клик; "
    "Cleaner v1.1 Премиум (100 ⭐) — всё из Стандарта плюс смена данных устройства. Для очистки нужен Shizuku, "
    "он выдаётся после покупки. После покупки бот присылает одноразовый ключ, его вводят в приложении кнопкой "
    "«Ввести ключ». Ключ срабатывает один раз на одном устройстве. Приложение не входит в телефон и ничего не взламывает. "
    "Мы никого не заставляем пользоваться приложением: люди используют его на страх и риск, например чтобы обойти бан "
    "на серверах Minecraft. Также в магазине: реклама в Telegram-канале "
    "(24 часа — пост, 48 и 72 часа — закрепы, 7 дней), реклама в Ютубе (баннер в углу видео, 125 ⭐), приватка/конфиги и киты для PvP. "
    "Оплата — звёздами Telegram на аккаунт @xeroox9. После перевода клиент присылает чек и название "
    "товара в поддержку. Выдача вручную, обычно 5–30 минут. Есть ежедневная награда: день 1 — скидка 5%, "
    "день 2 — скидка 8%, день 3 — ручная настройка KillAura. Промокоды активируются в разделе «Промокод», "
    "скидка сразу видна в «Магазине». Статус заказа виден в «Профиле» и в уведомлениях (колокольчик). "
    "Поддержка 24/7; если ИИ не помог — кнопка «Позвать админа», человек отвечает в течение 24 часов."
)

AI_SYSTEM = (
    "Ты — ИИ-помощник Telegram-магазина Xeroox Store Shop. Отвечай коротко (до 700 символов), "
    "дружелюбно и по делу, на языке клиента (русский, казахский или английский). "
    "Опирайся только на факты ниже, не выдумывай цены, сроки и товары. "
    "Если вопрос про конкретный заказ или проблему с оплатой — подскажи, где смотреть статус, "
    "и предложи нажать «Позвать админа». Не обещай возвратов и скидок от себя."
)


def detect_lang(text):
    low = (text or "").lower()
    if any(ch in low for ch in "әғқңөұүһі"):
        return "kk"
    latin = sum(1 for ch in low if "a" <= ch <= "z")
    cyrillic = sum(1 for ch in low if "а" <= ch <= "я")
    return "en" if latin > cyrillic else "ru"


def local_knowledge_answer(question):
    """Ответ без ключа ИИ — по ключевым словам, на языке клиента."""
    q = (question or "").lower()
    lang = detect_lang(question)

    topics = {
        "pay": ("оплат", "төле", "pay", "звезд", "star", "перевод", "реквизит"),
        "order": ("заказ", "тапсырыс", "order", "выдач", "статус", "код"),
        "terms": ("срок", "мерзім", "time", "долго", "гарант", "кепіл", "warranty", "когда"),
        "promo": ("промокод", "promo", "скидк", "жеңілдік", "discount"),
    }
    topic = "buy"
    for name, words in topics.items():
        if any(w in q for w in words):
            topic = name
            break

    answers = {
        "buy": {
            "ru": "Купить просто: открой «Магазин», выбери товар, нажми «Купить» и подтверди заказ. Оплата — звёздами Telegram на @xeroox9, после перевода пришли чек и название товара. Выдаём вручную, обычно 5–30 минут.",
            "kk": "Сатып алу оңай: «Дүкен» бөлімін аш, тауарды таңда, «Сатып алу» басып, тапсырысты раста. Төлем — Telegram жұлдыздарымен @xeroox9-ға, аударғаннан кейін чек пен тауар атауын жібер. Беру қолмен, әдетте 5–30 минут.",
            "en": "Easy: open Shop, pick a product, tap Buy and confirm. Pay with Telegram Stars to @xeroox9, then send the receipt and the product name here. Delivery is manual, usually 5–30 minutes.",
        },
        "pay": {
            "ru": "Оплата — звёздами Telegram на аккаунт @xeroox9. После перевода пришли сюда чек и название товара — проверим и выдадим заказ. Если чек уже отправлен, статус виден в «Профиле» и в уведомлениях.",
            "kk": "Төлем — Telegram жұлдыздарымен @xeroox9 аккаунтына. Аударғаннан кейін осында чек пен тауар атауын жібер — тексеріп, тапсырысты береміз. Чек жіберілген болса, мәртебе «Профильде» көрінеді.",
            "en": "Payment is via Telegram Stars to @xeroox9. After the transfer send the receipt and product name here — we check and deliver. Status is shown in Profile.",
        },
        "order": {
            "ru": "Статус заказа виден в разделе «Профиль» → «Мои заказы», там же код заказа. Если статус не менялся дольше 30 минут — нажми «Позвать админа», проверим вручную.",
            "kk": "Тапсырыс мәртебесі «Профиль» → «Менің тапсырыстарым» бөлімінде, код та сонда. 30 минуттан көп өзгеріс болмаса — «Әкімшіні шақыру» батырмасын бас.",
            "en": "Order status is in Profile → My orders, together with the order code. If nothing changes for over 30 minutes, tap Call admin.",
        },
        "terms": {
            "ru": "Выдача ручная: обычно 5–30 минут после оплаты и чека. Реклама в канале — от 24 часов до 7 дней в зависимости от тарифа. Если что-то пошло не так — гарантия: заменяем или возвращаем, решает админ.",
            "kk": "Беру қолмен: төлем мен чектен кейін әдетте 5–30 минут. Каналдағы жарнама — тарифке байланысты 24 сағаттан 7 күнге дейін. Мәселе болса — кепілдік: ауыстырамыз немесе қайтарамыз, шешімді әкімші қабылдайды.",
            "en": "Manual delivery: usually 5–30 minutes after payment and receipt. Channel ads last from 24 hours to 7 days depending on the plan. If something goes wrong, admin decides on a replacement or refund.",
        },
        "promo": {
            "ru": "Промокод активируется в разделе «Промокод» — скидка сразу применяется в «Магазине». Коды также выпадают в ежедневной награде: 5%, 8% и ручная настройка KillAura.",
            "kk": "Промокод «Промокод» бөлімінде іске қосылады — жеңілдік бірден «Дүкенде» қолданылады. Кодтар күнделікті сыйлықта да түседі: 5%, 8% және KillAura қолмен баптау.",
            "en": "Activate the promo code in the Promo code tab — the discount applies in Shop right away. Codes also drop in the daily reward: 5%, 8% and manual KillAura setup.",
        },
    }
    return answers.get(topic, answers["buy"]).get(lang) or answers.get(topic, answers["buy"])["ru"]


def ai_answer(question, user_name=""):
    if not OPENAI_API_KEY:
        return local_knowledge_answer(question)
    cache_key = " ".join(str(question or "").lower().split())
    cached = ai_cache.get(cache_key)
    if cached and time.time() - cached[0] < AI_CACHE_TTL:
        return cached[1]
    payload = {
        "model": AI_MODEL,
        "messages": [
            {"role": "system", "content": AI_SYSTEM + "\n\nФакты:\n" + SHOP_FACTS},
            {"role": "user", "content": f"Клиент ({user_name or 'гость'}): {question}"},
        ],
        "max_tokens": 250,
        "temperature": 0.4,
    }
    try:
        req = urllib.request.Request(
            AI_API_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {OPENAI_API_KEY}",
            },
        )
        with urllib.request.urlopen(req, timeout=AI_TIMEOUT) as resp:
            data = json.loads(resp.read().decode("utf-8") or "{}")
        choices = data.get("choices") or []
        text = ((choices[0].get("message") or {}).get("content") or "").strip() if choices else ""
        answer = text or local_knowledge_answer(question)
        if len(ai_cache) > 300:
            ai_cache.clear()
        ai_cache[cache_key] = (time.time(), answer)
        return answer
    except Exception as exc:  # noqa: BLE001
        log.warning("ИИ недоступен, отвечаю по правилам: %s", exc)
        return local_knowledge_answer(question)


# ---------------------------------------------------------------- антифрод
banned_users = {}
BAN_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "banned.json")

FRAUD_PHRASES = (
    "каспи", "kaspi", "qiwi", "киви", "cvv", "номер карты", "переведи на карту",
    "скам", "scam", "обман", "лох", "взлом", "взломаю", "dox", "докс", "слив базы",
    "бесплатно навсегда", "верни деньги срочно", "я тебя найду",
)


def load_bans():
    try:
        with open(BAN_FILE, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict):
            banned_users.update({str(k): v for k, v in data.items()})
    except Exception:  # noqa: BLE001
        pass


def save_bans():
    try:
        with open(BAN_FILE, "w", encoding="utf-8") as fh:
            json.dump(banned_users, fh, ensure_ascii=False, indent=2)
    except Exception:  # noqa: BLE001
        pass


load_bans()


def cleanup_old_files(days=7):
    """Удаляет старые скриншоты/отчёты/демо, чтобы не копить мусор на диске и в памяти."""
    import time as _t
    cutoff = _t.time() - days * 86400
    for folder in ('flare_data/screens', 'flare_data/reports', 'flare_data/demos', 'flare_data/archive'):
        path = os.path.join(BASE_DIR if False else os.path.dirname(os.path.abspath(__file__)), folder)
        if not os.path.isdir(path):
            continue
        for name in os.listdir(path):
            full = os.path.join(path, name)
            if not os.path.isfile(full):
                continue
            try:
                if os.path.getmtime(full) < cutoff:
                    os.remove(full)
            except Exception:
                pass

cleanup_old_files()


def is_banned(user_id):
    return bool(user_id) and str(user_id) in banned_users


def unban_user(user_id):
    uid = str(user_id or "")
    if uid in banned_users:
        banned_users.pop(uid, None)
        save_bans()
        log.info("Разбанен %s", uid)
        return True
    return False


def fraud_score(text):
    low = (text or "").lower()
    score = 0
    reasons = []
    for phrase in FRAUD_PHRASES:
        if phrase in low:
            score += 2
            reasons.append(phrase)
    links = low.count("http://") + low.count("https://") + low.count("t.me/")
    if links >= 2:
        score += 2
        reasons.append("много ссылок")
    letters = [ch for ch in text or "" if ch.isalpha()]
    if len(letters) > 20:
        caps = sum(1 for ch in letters if ch.isupper()) / len(letters)
        if caps > 0.6:
            score += 1
            reasons.append("капс")
    if len(text or "") > 700:
        score += 1
        reasons.append("очень длинно")
    return score, reasons


def ban_user(user_id, name, reason):
    uid = str(user_id or "")
    if not uid:
        return False
    banned_users[uid] = {
        "name": name or "Гость",
        "reason": reason,
        "ts": time.strftime("%d.%m.%Y %H:%M"),
    }
    save_bans()
    notify_admin_tg(
        f"🚫 Антифрод забанил юзера\n"
        f"Юзер: {name or 'Гость'}\n"
        f"ID: {uid}\n"
        f"Причина: {reason}\n"
        f"Если это ошибка — жми «Разбанить».",
        keyboard={"inline_keyboard": [[{"text": "✅ Разбанить", "callback_data": f"unban:{uid}"}]]},
    )
    log.info("Забанен %s (%s)", uid, reason)
    return True


def check_fraud(user_id, name, text):
    """Возвращает True, если сообщение отправить нельзя."""
    if is_banned(user_id):
        return True
    score, reasons = fraud_score(text)
    if score >= 3:
        ban_user(user_id, name, ", ".join(reasons) or "подозрительное сообщение")
        return True
    return False


# ------------------------------------------------------- админ-фейк (только админ)
ADMIN_FAKE_FILE = os.path.join(BOT_DIR, "admin_fake.json")
admin_fake = {"enabled": False}


def load_admin_fake():
    """Читаем флаг админ-фейка из файла, чтобы он пережил перезапуск."""
    try:
        with open(ADMIN_FAKE_FILE, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        admin_fake["enabled"] = bool((data or {}).get("enabled"))
    except Exception:  # noqa: BLE001
        admin_fake["enabled"] = False


def save_admin_fake():
    try:
        with open(ADMIN_FAKE_FILE, "w", encoding="utf-8") as fh:
            json.dump({"enabled": admin_fake["enabled"]}, fh)
    except Exception as exc:  # noqa: BLE001
        log.warning("админ-фейк не сохранить: %s", exc)


def admin_fake_on():
    return bool(admin_fake.get("enabled"))


load_admin_fake()


# ------------------------------------------------------- Shizuku (файл в боте)
SHIZUKU_URL = os.environ.get(
    "SHIZUKU_APK_URL",
    "https://github.com/RikkaApps/Shizuku/releases/download/v13.6.0/"
    "shizuku-v13.6.0.r1086.2650830c-release.apk",
)
SHIZUKU_NAME = "Shizuku-v13.6.0.apk"


def shizuku_file():
    """Локальный файл Shizuku: из assets, из кэша или скачиваем один раз."""
    for path in (
        os.path.join(BOT_DIR, "assets", "shizuku.apk"),
        os.path.join(tempfile.gettempdir(), "xeroox-shizuku.apk"),
    ):
        try:
            if os.path.getsize(path) > 500_000:
                return path
        except OSError:
            continue
    target = os.path.join(tempfile.gettempdir(), "xeroox-shizuku.apk")
    try:
        req = urllib.request.Request(SHIZUKU_URL, headers={"User-Agent": "XerooxCleaner/1.1"})
        with urllib.request.urlopen(req, timeout=120) as resp, open(target, "wb") as fh:
            shutil.copyfileobj(resp, fh)
        if os.path.getsize(target) > 500_000:
            return target
    except Exception as exc:  # noqa: BLE001
        log.warning("Shizuku не скачался: %s", exc)
    return None


def send_document(chat_id, path, caption="", filename=""):
    """Отправляет файл в чат через multipart (без сторонних библиотек)."""
    filename = filename or os.path.basename(path)
    try:
        with open(path, "rb") as fh:
            payload = fh.read()
    except OSError as exc:
        log.warning("документ не открыть %s: %s", path, exc)
        return None

    boundary = "----XerooxBoundary" + uuid.uuid4().hex
    chunks = []

    def field(name, value):
        chunks.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode("utf-8")
        )

    field("chat_id", str(chat_id))
    if caption:
        field("caption", caption)
    content_type = mimetypes.guess_type(filename)[0] or "application/vnd.android.package-archive"
    chunks.append(
        (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"document\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode("utf-8")
    )
    chunks.append(payload)
    chunks.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))
    req = urllib.request.Request(
        f"{API}/sendDocument",
        data=b"".join(chunks),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            return json.loads(resp.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as exc:
        body = ""
        try:
            body = exc.read().decode("utf-8", "replace")[:300]
        except Exception:  # noqa: BLE001
            pass
        log.warning("документ HTTP %s: %s", exc.code, body)
    except Exception as exc:  # noqa: BLE001
        log.warning("документ ошибка: %s", exc)
    return None


def send_shizuku(chat_id):
    """Присылает покупателю файл Shizuku прямо в чат с ботом (не на сайт)."""
    path = shizuku_file()
    if not path:
        tg_call("sendMessage", {
            "chat_id": chat_id,
            "text": f"Файл Shizuku не скачался. Скачай вручную: {SHIZUKU_URL}",
            "disable_web_page_preview": True,
        })
        return False
    caption = (
        "📦 Shizuku — установи это приложение, дай ему доступ по ADB "
        "(«Отладка по Wi-Fi») и разреши Xeroox Cleaner. Без Shizuku очистка не запустится."
    )
    result = send_document(chat_id, path, caption=caption, filename=SHIZUKU_NAME)
    ok = bool(result and result.get("ok"))
    if ok:
        log.info("Shizuku отправлен в чат %s", chat_id)
    else:
        tg_call("sendMessage", {
            "chat_id": chat_id,
            "text": f"Не смог прислать файлом — скачай Shizuku тут: {SHIZUKU_URL}",
            "disable_web_page_preview": True,
        })
    return ok


def admin_panel_text():
    status = "ВКЛЮЧЁН 🟢" if admin_fake_on() else "выключен 🔴"
    return (
        "🛠 Админ-панель\n\n"
        f"Админ-фейк: {status}\n\n"
        "Когда включён, твои покупки в боте бесплатны: тариф выдаёт ключ сразу, "
        "без оплаты — чтобы проверить, как всё работает. Другие покупатели платят как обычно.\n"
        "Ключ всё равно одноразовый, а Shizuku бот пришлёт файлом сюда."
    )


def admin_panel_keyboard():
    label = "🔴 Выключить админ-фейк" if admin_fake_on() else "🟢 Включить админ-фейк"
    return {
        "inline_keyboard": [
            [{"text": label, "callback_data": "admin:fake"}],
            [{"text": "📦 Прислать Shizuku", "callback_data": "admin:shizuku"}],
        ]
    }


def handle_admin(callback):
    """Админ-панель: включение фейка и ручная отправка Shizuku."""
    sender = (callback.get("from") or {}).get("id")
    if sender != ADMIN_ID:
        log.warning("админ-панель: отказ пользователю %s", sender)
        return

    data = str(callback.get("data") or "")
    msg = callback.get("message") or {}
    chat_id = (msg.get("chat") or {}).get("id")

    if data == "admin:panel":
        if chat_id:
            tg_call("sendMessage", {
                "chat_id": chat_id,
                "text": admin_panel_text(),
                "reply_markup": admin_panel_keyboard(),
                "disable_web_page_preview": True,
            })
        return

    if data == "admin:fake":
        admin_fake["enabled"] = not admin_fake_on()
        save_admin_fake()
        log.info("админ-фейк: %s", "включён" if admin_fake_on() else "выключен")
        if chat_id and msg.get("message_id"):
            tg_call("editMessageText", {
                "chat_id": chat_id,
                "message_id": msg.get("message_id"),
                "text": admin_panel_text(),
                "reply_markup": admin_panel_keyboard(),
                "disable_web_page_preview": True,
            })
        return

    if data == "admin:shizuku":
        if chat_id:
            send_shizuku(chat_id)
        return


def main_keyboard(user_id=None):
    """Всё живёт в мини-аппе: бот только открывает его. Админ-панель видит админ."""
    rows = [
        [{"text": "🚀 Перейти на FACEIT", "web_app": {"url": WEBAPP_URL}}],
        [{"text": "💬 Поддержка", "web_app": {"url": WEBAPP_URL + "?tab=support"}}],
    ]
    if user_id == ADMIN_ID:
        rows.append([{"text": "🛠 Админ-панель", "callback_data": "admin:panel"}])
    return {"inline_keyboard": rows}


CLEANER_PLANS = {
    "std": {
        "code": "STD",
        "title": "Xeroox Cleaner v1.1 · Стандарт",
        "price": "75 ⭐",
        "features": (
            "• наш VPN — меняйте IP когда захотите\n"
            "• удаление всех данных Minecraft в один клик\n"
            "• Shizuku для очистки выдаётся после покупки"
        ),
    },
    "prm": {
        "code": "PRM",
        "title": "Xeroox Cleaner v1.1 · Премиум",
        "price": "100 ⭐",
        "features": (
            "• всё из Стандарта\n"
            "• смена данных устройства: модель и локаль\n"
            "• ещё больше контроля над «личностью» устройства"
        ),
    },
}


def cleaner_make_token(plan_code, days=0):
    """Одноразовый ключ: XRC1-<тариф>-<серийник>-<срок>-<подпись>."""
    serial = "".join(uuid.uuid4().hex.upper()[:10])
    exp = (
        time.strftime("%Y%m%d", time.gmtime(time.time() + days * 86400))
        if days > 0
        else "0"
    )
    return f"XRC1-{plan_code}-{serial}-{exp}-{cleaner_sign(plan_code, serial, exp)}"


def handle_cleaner_buy(callback):
    data = str(callback.get("data") or "")
    plan = CLEANER_PLANS.get(data.split(":", 1)[1] if ":" in data else "")
    chat_id = ((callback.get("message") or {}).get("chat") or {}).get("id")
    user = callback.get("from") or {}
    tg_call("answerCallbackQuery", {"callback_query_id": callback.get("id")})
    if not plan or not chat_id:
        return

    if user.get("id") == ADMIN_ID and admin_fake_on():
        token = cleaner_make_token(plan["code"])
        tg_call("sendMessage", {
            "chat_id": chat_id,
            "text": (
                f"🧪 Админ-фейк · {plan['title']}\n\n"
                f"Тестовая покупка без оплаты. Твой одноразовый ключ:\n{token}\n\n"
                "Вставь его в приложении, внизу «Ввести ключ». Ключ срабатывает один раз.\n"
                "Ниже — файл Shizuku для очистки."
            ),
            "disable_web_page_preview": True,
        })
        send_shizuku(chat_id)
        log.info("админ-фейк: %s", plan["code"])
        return

    tg_call("sendMessage", {
        "chat_id": chat_id,
        "text": (
            f"{plan['title']}\n\n"
            f"Цена: {plan['price']}\n"
            f"Что входит:\n{plan['features']}\n\n"
            "Оплата — звёздами Telegram на аккаунт @xeroox9.\n"
            "После перевода пришли сюда чек и название тарифа — админ выдаст одноразовый ключ.\n"
            "Ключ вводится в приложении, внизу кнопка «Ввести ключ», и срабатывает один раз."
        ),
        "reply_markup": main_keyboard(),
        "disable_web_page_preview": True,
    })


def handle_cleaner_admin_token(message):
    """Админ: /token <user_id> <std|prm> [дней] — выдать одноразовый ключ покупателю."""
    text = (message.get("text") or "").strip()
    if not text.startswith("/token"):
        return False
    chat_id = (message.get("chat") or {}).get("id")
    if (message.get("from") or {}).get("id") != ADMIN_ID:
        tg_call("sendMessage", {"chat_id": chat_id, "text": "Эта команда только для админа."})
        return True

    parts = text.split()
    if len(parts) < 3:
        tg_call("sendMessage", {
            "chat_id": chat_id,
            "text": "Формат: /token <user_id> <std|prm> [дней]\nПример: /token 123456789 prm 30",
        })
        return True

    plan = CLEANER_PLANS.get(parts[2].lower())
    if not plan:
        tg_call("sendMessage", {"chat_id": chat_id, "text": "Тариф только std или prm."})
        return True

    try:
        days = max(0, int(parts[3])) if len(parts) > 3 else 0
    except ValueError:
        days = 0

    token = cleaner_make_token(plan["code"], days)
    result = tg_call("sendMessage", {
        "chat_id": parts[1],
        "text": (
            f"✅ Покупка подтверждена: {plan['title']}\n\n"
            f"Твой одноразовый ключ:\n{token}\n\n"
            "Вставь его в приложении Xeroox Cleaner, внизу «Ввести ключ».\n"
            "Ключ работает один раз и на одном устройстве.\n"
            "Ниже — файл Shizuku для очистки."
        ),
        "disable_web_page_preview": True,
    })
    ok = bool(result and result.get("ok"))
    tg_call("sendMessage", {
        "chat_id": chat_id,
        "text": f"Ключ для {parts[1]}: {token}\nВыдан покупателю: {'да' if ok else 'НЕТ — проверь user_id'}",
    })
    if ok:
        send_shizuku(parts[1])
    return True


# ---------------------------------------------------------------- авто-выдача Cleaner
cleaner_delivered = set()
cleaner_delivering = set()


def cleaner_plan_for_order(order):
    """По названию товара в заказе понимаем, какой тариф Cleaner купили."""
    titles = [str(order.get('item') or '')]
    for item in order.get('items') or []:
        if isinstance(item, dict):
            titles.append(str(item.get('title') or ''))
    blob = ' '.join(titles).lower()
    if 'cleaner' not in blob:
        return None
    if 'премиум' in blob or 'premium' in blob:
        return 'prm'
    return 'std'


def deliver_cleaner_order(order):
    """Заказ Cleaner оплачен — сразу шлём покупателю ключ и файл Shizuku в бот."""
    plan_key = cleaner_plan_for_order(order)
    if not plan_key:
        return False

    user_id = order.get('userId')
    tx_code = str(order.get('txCode') or '')
    if not user_id:
        log.warning("Cleaner %s: в заказе нет userId", tx_code)
        notify_admin_tg(
            f"⚠️ Заказ {tx_code or '—'}: оплачен Cleaner, но в заказе нет Telegram ID покупателя.\n"
            f"Выдай ключ вручную: /token <id> {plan_key}"
        )
        return False

    with state_lock:
        if tx_code in cleaner_delivered or tx_code in cleaner_delivering:
            return False
        cleaner_delivering.add(tx_code)

    plan = CLEANER_PLANS[plan_key]
    try:
        token = cleaner_make_token(plan["code"])
        result = tg_call("sendMessage", {
            "chat_id": user_id,
            "text": (
                f"✅ Покупка подтверждена: {plan['title']}\n\n"
                f"Твой одноразовый ключ:\n{token}\n\n"
                "Вставь его в приложении Xeroox Cleaner, внизу «Ввести ключ». "
                "Ключ работает один раз и на одном устройстве.\n\n"
                "Ниже — файл Shizuku для очистки."
            ),
            "disable_web_page_preview": True,
        }, timeout=20)
        ok = bool(result and result.get("ok"))
        if ok:
            with state_lock:
                cleaner_delivered.add(tx_code)
            log.info("Cleaner %s: ключ %s выдан %s", tx_code, plan["code"], user_id)
            send_shizuku(user_id)
            notify_admin_tg(
                f"✅ Заказ {tx_code}: {plan['title']} оплачен — ключ и Shizuku отправлены покупателю {user_id}."
            )
        else:
            log.warning("Cleaner %s: не удалось написать %s", tx_code, user_id)
            notify_admin_tg(
                f"⚠️ Заказ {tx_code}: оплачен {plan['title']}, но бот не смог написать покупателю {user_id}.\n"
                f"Проверь, что он запускал бота, и выдай ключ вручную: /token {user_id} {plan_key}"
            )
        return ok
    finally:
        with state_lock:
            cleaner_delivering.discard(tx_code)


def handle_update(update):
    """Единственный хендлер: /start, любое сообщение и нажатия кнопок."""
    try:
        message = update.get("message") or update.get("edited_message") or {}
        callback = update.get("callback_query") or {}

        chat_id = None
        text = ""
        sender_id = None

        if message:
            chat_id = (message.get("chat") or {}).get("id")
            text = (message.get("text") or "").strip()
            sender_id = (message.get("from") or {}).get("id")
        elif callback:
            chat_id = ((callback.get("message") or {}).get("chat") or {}).get("id")
            text = "/start"
            sender_id = (callback.get("from") or {}).get("id")
            tg_call("answerCallbackQuery", {"callback_query_id": callback.get("id")})

        if not chat_id:
            log.info("Update без chat_id, пропускаем")
            return

        if message and handle_cleaner_admin_token(message):
            return

        if callback and str(callback.get("data") or "").startswith("admin:"):
            handle_admin(callback)
            return

        if callback and str(callback.get("data") or "").startswith("buy:"):
            handle_cleaner_buy(callback)
            return

        flare_mod = sys.modules.get("flare_server")
        if callback and str(callback.get("data") or "").startswith("reg:"):
            if flare_mod:
                flare_mod.handle_bot_reg_callback(sender_id, chat_id, str(callback.get("data")))
                return

        if callback and str(callback.get("data") or "").startswith("unban:"):
            uid = str(callback.get("data")).split(":", 1)[1]
            was_banned = unban_user(uid)
            tg_call("answerCallbackQuery", {
                "callback_query_id": callback.get("id"),
                "text": "Разбанен" if was_banned else "Не был забанен",
            })
            msg = callback.get("message") or {}
            tg_call("editMessageReplyMarkup", {
                "chat_id": msg.get("chat", {}).get("id"),
                "message_id": msg.get("message_id"),
                "reply_markup": {"inline_keyboard": []},
            })
            return

        # без регистрации играть нельзя: бот ведёт диалог регистрации
        if flare_mod and sender_id:
            if text.startswith("/start") and not flare_mod.bot_registered(sender_id):
                flare_mod.handle_bot_registration(sender_id, chat_id, "")
                return
            if message and text and not text.startswith("/") and not flare_mod.bot_registered(sender_id):
                if flare_mod.handle_bot_registration(sender_id, chat_id, text):
                    return

        if text.startswith("/start"):
            greeting = (
                "Привет! Это Flare Faceit — твой FACEIT в Telegram.\n\n"
                "Лиги, рейтинг, калибровка, матчи 5 на 5 и премиум статус — всё в мини-аппе. "
                "Открой его кнопкой ниже."
            )
        else:
            greeting = "Flare Faceit открывается кнопкой ниже. Если что-то не работает — напиши в поддержку в мини-аппе."

        result = tg_call(
            "sendMessage",
            {
                "chat_id": chat_id,
                "text": greeting,
                "reply_markup": main_keyboard(sender_id),
                "disable_web_page_preview": True,
            },
        )
        if result and result.get("ok"):
            log.info("/start отвечен для chat_id=%s", chat_id)
        else:
            log.warning("/start НЕ отправлен для chat_id=%s: %s", chat_id, result)
    except Exception as exc:  # noqa: BLE001
        log.exception("Ошибка обработки update: %s", exc)


# ---------------------------------------------------------------- утилиты
def order_key(data):
    """Стабильный ключ заказа для дедупликации."""
    if data.get("txCode"):
        return str(data["txCode"])
    if data.get("id"):
        return str(data["id"])
    return None


def find_order(tx_code):
    for order in active_orders:
        if str(order.get("txCode")) == str(tx_code):
            return order
    return None


def ticket_summary(ticket_id, ticket):
    messages = ticket.get("messages") or []
    last = messages[-1]["text"] if messages else ""
    return {
        "ticket_id": str(ticket_id),
        "user_name": ticket.get("user_name"),
        "user_id": ticket.get("user_id"),
        "last_text": last,
        "messages_count": len(messages),
        "unread_admin": ticket.get("unread_admin", 0),
        "created": ticket.get("created"),
        "closed": ticket.get("closed", False),
        "closed_reason": ticket.get("closed_reason", ""),
        "closed_by": ticket.get("closed_by", ""),
    }


def enforce_ticket_limit():
    """Больше MAX_ACTIVE_TICKETS активных тикетов не держим — старые уходят в архив."""
    moved = []
    with state_lock:
        overflow = len(active_tickets) - MAX_ACTIVE_TICKETS
        if overflow <= 0:
            return moved
        def last_activity(ticket):
            messages = (ticket or {}).get('messages') or []
            return (messages[-1].get('ts') if messages else 0) or (ticket or {}).get('created') or 0

        # сначала архив закрытые, потом те, где давно не было сообщений
        ordered = sorted(
            active_tickets.items(),
            key=lambda kv: (0 if (kv[1] or {}).get('closed') else 1, last_activity(kv[1])),
        )
        for ticket_id, ticket in ordered[:overflow]:
            active_tickets.pop(ticket_id, None)
            ticket['archived'] = True
            archived_tickets[ticket_id] = ticket
            moved.append(ticket_summary(ticket_id, ticket))
            if len(archived_tickets) > 300:
                oldest = min(archived_tickets.items(), key=lambda kv: (kv[1] or {}).get('created') or 0)
                archived_tickets.pop(oldest[0], None)

    if moved:
        for summary in moved:
            summary['archived'] = True
            socketio.emit('ticket_archived', summary, room='admins')
        log.info("в архив перенесено тикетов: %s", len(moved))
    return moved


# ---------------------------------------------------------------- тикеты: логика
def add_ticket_message(ticket_id, text, author, user_id=None, user_name=None, msg_id=None, notify=True):
    ticket_id = str(ticket_id or "").strip()
    text = str(text or "").strip()
    if not ticket_id or not text:
        return None
    # удалённый админом тикет не должен воскресать от нового сообщения
    if ticket_id in deleted_tickets:
        return None

    author = str(author or "").strip()
    if author not in ('Админ', 'Пользователь', 'ИИ'):
        author = 'Пользователь'
    # id должен быть уникальным навсегда: раньше он считался по длине истории
    # и после перезапуска/восстановления совпадал со старым — сообщения «пропадали»
    msg_key = str(msg_id or '').strip() or f"{ticket_id}-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}"
    with state_lock:
        # новое сообщение возвращает тикет из архива в активные
        revived = archived_tickets.pop(ticket_id, None)
        if revived is not None and ticket_id not in active_tickets:
            revived['archived'] = False
            active_tickets[ticket_id] = revived
        is_new = ticket_id not in active_tickets
        if is_new:
            active_tickets[ticket_id] = {
                "user_name": user_name or 'Гость',
                "user_id": user_id,
                "messages": [],
                "unread_admin": 0,
                "created": time.time(),
                "closed": False,
            }

        ticket = active_tickets[ticket_id]
        if user_name:
            ticket["user_name"] = user_name
        if user_id:
            ticket["user_id"] = user_id

        for existing in ticket['messages']:
            if existing.get('id') == msg_key:
                return existing  # повторная доставка того же сообщения — отдаём уже сохранённое

        msg_obj = {
            'id': msg_key,
            'from': author,
            'text': text,
            'user_name': ticket.get("user_name") or 'Гость',
            'ticket_id': ticket_id,
            'ts': time.time(),
        }
        ticket['messages'].append(msg_obj)

        if author == 'Пользователь':
            ticket['unread_admin'] = ticket.get('unread_admin', 0) + 1
        summary = ticket_summary(ticket_id, ticket)

    socketio.emit('receive_ticket_msg', msg_obj, room=ticket_id)

    if author == 'Пользователь':
        # админ видит сообщение сразу, даже если не "зашёл" в комнату тикета
        socketio.emit('receive_ticket_msg', msg_obj, room='admins')
        socketio.emit('new_ticket' if is_new else 'ticket_update', summary, room='admins')
        if notify:
            notify_admin_tg(f"Тикет #{ticket_id[-4:]} от {msg_obj['user_name']}:\n{text}")
            try:
                flare_server.admin_log(f"Тикет #{ticket_id[-4:]} от {msg_obj['user_name']}: {text[:300]}")
            except Exception as exc:  # noqa: BLE001
                log.warning("лог тикета не записан: %s", exc)
    elif author == 'ИИ':
        socketio.emit('receive_ticket_msg', msg_obj, room='admins')
        socketio.emit('ticket_update', summary, room='admins')
        if summary.get("user_id"):
            socketio.emit('ticket_update_user', summary, room=f"user_{summary['user_id']}")
    else:
        if summary.get("user_id"):
            socketio.emit('ticket_update_user', summary, room=f"user_{summary['user_id']}")

    enforce_ticket_limit()
    return msg_obj


def delete_ticket(ticket_id):
    """Удаляет тикет по-настоящему: с сервера и у всех, у кого он открыт."""
    ticket_id = str(ticket_id or "").strip()
    if not ticket_id:
        return None
    with state_lock:
        ticket = active_tickets.pop(ticket_id, None) or archived_tickets.pop(ticket_id, None)
        summary = ticket_summary(ticket_id, ticket) if ticket else None
        user_id = (ticket or {}).get('user_id')
        if ticket_id not in deleted_tickets:
            deleted_tickets.append(ticket_id)
            if len(deleted_tickets) > 2000:
                del deleted_tickets[:500]

    payload = {'ticket_id': ticket_id, 'deleted': True}
    socketio.emit('ticket_deleted', payload, room=ticket_id)
    socketio.emit('ticket_deleted', payload, room='admins')
    if user_id:
        socketio.emit('ticket_deleted', payload, room=f"user_{user_id}")
    return summary


def close_ticket(ticket_id, reason="", closed_by=""):
    ticket_id = str(ticket_id or "").strip()
    with state_lock:
        ticket = active_tickets.get(ticket_id)
        if not ticket:
            return None
        ticket['closed'] = True
        ticket['closed_reason'] = str(reason or "")[:400]
        ticket['closed_by'] = str(closed_by or "")[:40]
        summary = ticket_summary(ticket_id, ticket)
    socketio.emit('ticket_update', summary, room='admins')
    return summary


# ---------------------------------------------------------------- чек картинкой
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.join(BASE_DIR, 'assets', 'fonts')
PUBLIC_API_URL = (os.environ.get('PUBLIC_API_URL') or 'https://myshop-o4pl.onrender.com').rstrip('/')

CURRENCY_META = {
    'STARS': {'title': 'Звёзды Telegram', 'symbol': '★', 'word': 'звёзд'},
    'RUB': {'title': 'Рубли', 'symbol': '₽', 'word': '₽'},
    'UAH': {'title': 'Гривны', 'symbol': 'грн', 'word': 'грн'},
}


def _num(value, default=0):
    try:
        return int(round(float(value)))
    except (TypeError, ValueError):
        return default


def money(value):
    """1480 -> '1 480'"""
    return f"{_num(value):,}".replace(',', ' ')


def currency_meta(code):
    return CURRENCY_META.get(str(code or 'STARS').upper(), CURRENCY_META['STARS'])


def _font(size, bold=False):
    """Шрифт из assets/fonts (там DejaVu — он с кириллицей)."""
    from PIL import ImageFont
    name = 'DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'
    try:
        return ImageFont.truetype(os.path.join(FONT_DIR, name), size)
    except Exception:  # noqa: BLE001
        return ImageFont.load_default()


def _wrap(draw, text, font, max_width):
    lines, line = [], ''
    for word in str(text or '').split():
        probe = f"{line} {word}".strip()
        if not line or draw.textlength(probe, font=font) <= max_width:
            line = probe
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines or ['']


def _spaced(draw, text, font, center_x, y, fill, spacing):
    text = str(text)
    widths = [draw.textlength(ch, font=font) for ch in text]
    total = sum(widths) + spacing * max(0, len(text) - 1)
    x = center_x - total / 2
    for ch, w in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=fill, anchor='lm')
        x += w + spacing


def _dashed(draw, x1, x2, y, fill, width=2, dash=12, gap=9):
    x = x1
    while x < x2:
        draw.line([(x, y), (min(x + dash, x2), y)], fill=fill, width=width)
        x += dash + gap


def render_receipt(order):
    """Рисует чек заказа в PNG. Возвращает bytes или None, если Pillow недоступен."""
    try:
        from PIL import Image, ImageDraw
    except Exception as exc:  # noqa: BLE001
        log.warning("Pillow недоступен, чек не нарисован: %s", exc)
        return None

    S = 2

    def px(value):
        return int(round(value * S))

    W = px(760)
    HMAX = px(2200)

    white = (234, 244, 255)
    hint = (147, 167, 196)
    ice = (143, 216, 255)
    gold = (255, 200, 97)
    line_col = (56, 74, 100)
    panel = (14, 27, 46)

    status = str(order.get('status') or 'Ожидает проверки')
    status_color = {'Оплачено': (74, 222, 128), 'Отказано': (248, 113, 113)}.get(status, (255, 209, 102))
    status_text = {'Оплачено': 'ОПЛАЧЕНО', 'Отказано': 'ОТКАЗАНО'}.get(status, 'ОЖИДАЕТ ПРОВЕРКИ')

    cur_code = str(order.get('currency') or 'STARS').upper()
    cur = currency_meta(cur_code)

    items = order.get('items')
    if not isinstance(items, list) or not items:
        items = [{'title': order.get('item') or 'Товар', 'qty': 1, 'price': order.get('price')}]

    price = _num(order.get('price'))
    base = _num(order.get('basePrice'), price)
    discount = order.get('discount') or 0
    promo = str(order.get('promo') or '').strip()
    buyer = str(order.get('userName') or 'Гость')
    username = str(order.get('username') or '').strip()
    if username and not username.startswith('@'):
        username = '@' + username
    code = str(order.get('txCode') or 'XRS-0000')

    # фон-градиент
    column = Image.new('RGB', (1, HMAX))
    grad = ImageDraw.Draw(column)
    top, bottom = (17, 34, 60), (4, 8, 18)
    for y in range(HMAX):
        t = y / (HMAX - 1)
        grad.point((0, y), fill=(
            int(top[0] + (bottom[0] - top[0]) * t),
            int(top[1] + (bottom[1] - top[1]) * t),
            int(top[2] + (bottom[2] - top[2]) * t),
        ))
    img = column.resize((W, HMAX))
    draw = ImageDraw.Draw(img)

    f_brand = _font(px(31), bold=True)
    f_sub = _font(px(13))
    f_label = _font(px(12))
    f_meta = _font(px(13))
    f_meta_val = _font(px(17), bold=True)
    f_item = _font(px(16), bold=True)
    f_item_sub = _font(px(12))
    f_price = _font(px(16), bold=True)
    f_row = _font(px(14))
    f_row_val = _font(px(14), bold=True)
    f_total_label = _font(px(14), bold=True)
    f_total = _font(px(33), bold=True)
    f_code = _font(px(23), bold=True)
    f_note = _font(px(13))

    cx = W // 2
    pad = px(40)
    y = px(40)

    # логотип
    logo = px(76)
    draw.rounded_rectangle([cx - logo // 2, y, cx + logo // 2, y + logo], radius=px(22), fill=ice)
    draw.text((cx, y + logo // 2 - px(2)), 'X', font=_font(px(42), bold=True),
              fill=(9, 22, 40), anchor='mm')
    y += logo + px(20)

    # бренд
    part1, part2 = 'Xeroox Store ', 'Shop'
    w1 = draw.textlength(part1, font=f_brand)
    w2 = draw.textlength(part2, font=f_brand)
    start = cx - (w1 + w2) / 2
    draw.text((start, y), part1, font=f_brand, fill=white, anchor='la')
    draw.text((start + w1, y), part2, font=f_brand, fill=ice, anchor='la')
    y += px(44)

    _spaced(draw, 'ЭЛЕКТРОННЫЙ ЧЕК', f_sub, cx, y, hint, px(3))
    y += px(34)

    # статус
    pill_font = _font(px(14), bold=True)
    pill_text_w = draw.textlength(status_text, font=pill_font)
    pill_w = pill_text_w + px(46)
    pill_h = px(34)
    draw.rounded_rectangle([cx - pill_w / 2, y, cx + pill_w / 2, y + pill_h],
                           radius=pill_h // 2, fill=(18, 40, 30), outline=status_color, width=px(1))
    draw.ellipse([cx - pill_text_w / 2 - px(14), y + pill_h / 2 - px(4),
                  cx - pill_text_w / 2 - px(6), y + pill_h / 2 + px(4)], fill=status_color)
    draw.text((cx + px(6), y + pill_h / 2), status_text, font=pill_font,
              fill=status_color, anchor='mm')
    y += pill_h + px(26)

    _dashed(draw, pad, W - pad, y, line_col)
    y += px(24)

    # мета: две колонки
    left_x, right_x = pad, W - pad
    for label, value in (('Заказ', '#' + code), ('Покупатель', buyer)):
        draw.text((left_x, y), label, font=f_meta, fill=hint, anchor='la')
        draw.text((left_x, y + px(20)), value, font=f_meta_val, fill=white, anchor='la')
        y += px(54)
    y -= px(54)
    draw.text((right_x, y), 'Дата', font=f_meta, fill=hint, anchor='ra')
    draw.text((right_x, y + px(20)), str(order.get('date') or time.strftime('%d.%m.%Y %H:%M')),
              font=f_meta_val, fill=white, anchor='ra')
    draw.text((right_x, y + px(54)), 'Оплата', font=f_meta, fill=hint, anchor='ra')
    draw.text((right_x, y + px(74)), cur['title'], font=f_meta_val, fill=white, anchor='ra')
    y += px(108)

    # состав
    _spaced(draw, 'СОСТАВ ЗАКАЗА', f_label, cx, y, hint, px(2.4))
    y += px(30)

    price_col = px(150)
    text_w = W - pad * 2 - price_col
    for item in items:
        title = str(item.get('title') or 'Товар')
        qty = item.get('qty') or 1
        lines = _wrap(draw, title, f_item, text_w)
        draw.text((pad, y), lines[0], font=f_item, fill=white, anchor='la')
        sub = f"{qty} шт · выдача после оплаты"
        draw.text((pad, y + px(24)), sub, font=f_item_sub, fill=hint, anchor='la')
        item_price = item.get('price')
        if item_price not in (None, ''):
            draw.text((W - pad, y + px(2)), f"{money(item_price)} {cur['symbol']}",
                      font=f_price, fill=white, anchor='ra')
        y += px(24) + px(22)
        for extra in lines[1:]:
            draw.text((pad, y), extra, font=f_item, fill=white, anchor='la')
            y += px(22)
        y += px(14)
        _dashed(draw, pad, W - pad, y, (36, 50, 70), width=px(1), dash=px(6), gap=px(6))
        y += px(16)

    y += px(6)
    _dashed(draw, pad, W - pad, y, line_col)
    y += px(22)

    # итоги
    rows = [('Сумма', f"{money(base if base not in (None, '') else price)} {cur['symbol']}", white)]
    if discount:
        label = f"Скидка {promo}" if promo else 'Скидка'
        rows.append((label, f"−{money(max(0, base - price))} {cur['symbol']}", (74, 222, 128)))
    rows.append(('Доставка', 'бесплатно', white))
    for label, value, color in rows:
        draw.text((pad, y), label, font=f_row, fill=(185, 203, 227), anchor='la')
        draw.text((W - pad, y), value, font=f_row_val, fill=color, anchor='ra')
        y += px(30)

    y += px(10)
    card_h = px(74)
    draw.rounded_rectangle([pad, y, W - pad, y + card_h], radius=px(18),
                           fill=(38, 33, 20), outline=(120, 92, 36), width=px(1))
    _spaced(draw, 'ИТОГО', f_total_label, pad + px(96), y + card_h // 2, gold, px(2))
    draw.text((W - pad - px(22), y + card_h // 2), f"{money(price)} {cur['symbol']}",
              font=f_total, fill=gold, anchor='rm')
    y += card_h + px(24)

    # код заказа + подсказка
    draw.rounded_rectangle([pad, y, W - pad, y + px(96)], radius=px(18), fill=panel,
                           outline=(52, 70, 96), width=px(1))
    draw.text((pad + px(22), y + px(22)), 'КОД ЗАКАЗА', font=f_label, fill=hint, anchor='la')
    draw.text((pad + px(22), y + px(56)), code, font=f_code, fill=ice, anchor='lm')
    draw.text((W - pad - px(22), y + px(48)), 'Спасибо за покупку!', font=f_meta_val,
              fill=white, anchor='ra')
    y += px(96) + px(18)

    note = (f'Покажи этот чек админу @{ADMIN_USERNAME} — он пришлёт реквизиты и выдаст товар. '
            'Вопросы — кнопка «Поддержка» в боте.')
    for row_text in _wrap(draw, note, f_note, W - pad * 2):
        draw.text((pad, y), row_text, font=f_note, fill=hint, anchor='la')
        y += px(20)

    y += px(30)
    height = min(int(y), HMAX)
    img = img.crop((0, 0, W, height))

    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, W - 1, height - 1], radius=px(26), fill=255)
    img.putalpha(mask)

    buffer = io.BytesIO()
    img.save(buffer, format='PNG')
    return buffer.getvalue()


def receipt_url(order):
    code = urllib.parse.quote(str(order.get('txCode') or ''), safe='')
    return f"{PUBLIC_API_URL}/api/orders/{code}/receipt.png"


def send_order_receipt(order):
    """Шлёт чек картинкой в личку покупателю (если он открывал бота)."""
    user_id = order.get('userId')
    try:
        user_id = int(user_id)
    except (TypeError, ValueError):
        return

    meta = currency_meta(order.get('currency'))
    caption = (
        f"🧾 Чек {order.get('txCode')}\n"
        f"{order.get('item')}\n"
        f"К оплате: {money(order.get('price'))} {meta['symbol']} ({meta['title']})\n"
        "Реквизиты пришлёт админ — жди сообщение."
    )

    def worker():
        ok = tg_call('sendPhoto', {
            'chat_id': user_id,
            'photo': receipt_url(order),
            'caption': caption,
        }, timeout=20)
        if not ok:
            log.info("Чек %s не ушёл в личку, отдаю документом", order.get('txCode'))

    threading.Thread(target=worker, daemon=True).start()


def create_order(data):
    key = order_key(data)
    if not key:
        return None

    with state_lock:
        if key in orders_seen:
            existing = find_order(data.get('txCode')) or find_order(key)
            # заказ уже есть (например, пришёл повторно или восстановлен) —
            # текст админу всё равно отправим, если его ещё не было
            notify_order(existing or data)
            return existing or data

        orders_seen.add(key)
        order = {
            'id': data.get('id') or int(time.time() * 1000),
            'userName': data.get('userName') or 'Гость',
            'userId': data.get('userId'),
            'item': data.get('item') or 'Товар',
            'price': data.get('price'),
            'status': data.get('status') or 'Ожидает проверки',
            'date': data.get('date') or time.strftime('%d.%m.%Y %H:%M'),
            'txCode': data.get('txCode'),
            'promo': data.get('promo') or None,
            'discount': data.get('discount') or 0,
            'basePrice': data.get('basePrice'),
            'currency': str(data.get('currency') or 'STARS').upper(),
            'items': data.get('items') if isinstance(data.get('items'), list) else [],
            'username': data.get('username') or '',
            'priceLabel': data.get('priceLabel') or '',
        }
        active_orders.append(order)

    save_orders()
    socketio.emit('receive_order', order, room='admins')
    notify_order(order)
    send_order_receipt(order)
    try:
        flare_server.admin_log(
            f"Новый заказ {order.get('txCode') or '—'}: {order.get('item')} "
            f"от {order.get('userName') or 'Гость'} (ID {order.get('userId') or '—'})."
        )
    except Exception as exc:  # noqa: BLE001
        log.warning("лог заказа не записан: %s", exc)
    return order


def order_notification(order):
    """Сообщение админу в Telegram: кто, что, код заказа и статус промокода."""
    promo = str(order.get('promo') or '').strip()
    discount = order.get('discount') or 0
    if promo:
        promo_line = f"Промокод: {promo} — активирован, скидка {discount}%"
    else:
        promo_line = "Промокод: не активирован"

    price = order.get('price')
    meta = currency_meta(order.get('currency'))
    price_line = f"{money(price)} {meta['symbol']} ({meta['title']})" if price not in (None, '') else '—'
    username = str(order.get('username') or '').strip()
    if username and not username.startswith('@'):
        username = '@' + username
    who = order.get('userName') or 'Гость'
    if username:
        who += f" {username}"
    return (
        "🛒 Новый заказ\n"
        f"Кто: {who} (ID {order.get('userId') or '—'})\n"
        f"Что: {order.get('item') or 'Товар'}\n"
        f"К оплате: {price_line}\n"
        f"Код заказа: {order.get('txCode') or '—'}\n"
        f"{promo_line}\n"
        f"Чек: {receipt_url(order)}"
    )


def set_order_status(tx_code, status):
    tx_code = str(tx_code or '').strip()
    status = str(status or '').strip()
    if status not in ('Ожидает проверки', 'Оплачено', 'Отказано'):
        return None

    with state_lock:
        order = find_order(tx_code)
        if order is None:
            return None
        order['status'] = status

    save_orders()
    socketio.emit('order_status_updated', order, room='admins')
    if order.get('userId'):
        socketio.emit('order_status_updated', order, room=f"user_{order['userId']}")

    # Cleaner оплачен в админ-панели — бот сам выдаёт ключ и Shizuku покупателю.
    # Повторное нажатие «Оплачено» пробует выдать снова, если первая попытка не дошла.
    # Дубль ключа отсекает cleaner_delivered.
    if status == 'Оплачено':
        threading.Thread(target=deliver_cleaner_order, args=(order,), daemon=True).start()
        try:
            if flare_server.order_has_premium(order) and order.get('userId'):
                flare_server.grant_premium(order['userId'], 30)
        except Exception as exc:  # noqa: BLE001
            log.warning("премиум не выдан: %s", exc)
    return order


# ---------------------------------------------------------------- сокеты
@socketio.on('join')
def on_join(data):
    """Игрок или админ открывает тикет — подписываем сокет на комнату тикета."""
    data = data or {}
    ticket_id = str(data.get('ticket_id', '')).strip()
    if not ticket_id:
        return

    join_room(ticket_id)

    ticket = active_tickets.get(ticket_id) or archived_tickets.get(ticket_id)
    if ticket is None:
        return

    emit('ticket_history', ticket['messages'], room=request.sid)

    if str(data.get('role')) == 'admin' or str(data.get('user_id')) == str(ADMIN_ID):
        ticket['unread_admin'] = 0
        emit('ticket_update', ticket_summary(ticket_id, ticket), room='admins')


@socketio.on('join_user')
def on_join_user(data):
    """Личная комната игрока: сюда приходят статусы его заказов."""
    user_id = str((data or {}).get('user_id', '')).strip()
    if not user_id:
        return
    join_room(f"user_{user_id}")


@socketio.on('ping_admin')
def on_ping_admin():
    """Админ держит мини-апп открытым — плашка «админ онлайн» горит."""
    admin_seen[request.sid] = time.time()


@socketio.on('send_ticket_msg')
def handle_ticket_msg(data):
    """Мгновенная отправка через сокет + подтверждение клиенту (ack)."""
    data = data or {}
    msg = add_ticket_message(
        data.get('ticket_id'),
        data.get('text'),
        data.get('from'),
        data.get('user_id'),
        data.get('user_name'),
        data.get('msg_id'),
    )
    return {'ok': msg is not None, 'message': msg}


@socketio.on('close_ticket')
def handle_close_ticket(data):
    close_ticket((data or {}).get('ticket_id'))


@socketio.on('join_admin')
def on_join_admin():
    admin_seen[request.sid] = time.time()
    join_room('admins')
    emit('all_orders', active_orders, room=request.sid)
    emit('all_tickets', [ticket_summary(tid, t) for tid, t in active_tickets.items()],
         room=request.sid)


@socketio.on('new_order')
def handle_new_order(data):
    create_order(data or {})


@socketio.on('update_order_status')
def handle_update_order_status(data):
    data = data or {}
    set_order_status(data.get('txCode'), data.get('status'))


# ---------------------------------------------------------------- REST
@app.after_request
def add_cors(response):
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Headers'] = 'Content-Type'
    response.headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
    return response


@app.route('/api/<path:_any>', methods=['OPTIONS'])
@app.route('/get_orders', methods=['OPTIONS'])
@app.route('/get_tickets', methods=['OPTIONS'])
def cors_preflight(_any=None):
    return ('', 204)


@app.route('/get_tickets', methods=['GET'])
def get_tickets():
    return jsonify(active_tickets)


@app.route('/get_orders', methods=['GET'])
def get_orders():
    return jsonify(active_orders)


@app.route('/api/tickets', methods=['GET'])
def api_tickets():
    """Активные тикеты + архивные (с флагом archived) — одним запросом."""
    active = [ticket_summary(tid, t) for tid, t in active_tickets.items()]
    archived = []
    for tid, t in archived_tickets.items():
        summary = ticket_summary(tid, t)
        summary['archived'] = True
        archived.append(summary)
    return jsonify(active + archived)


@app.route('/api/tickets/<ticket_id>', methods=['GET'])
def api_ticket_history(ticket_id):
    ticket = active_tickets.get(str(ticket_id)) or archived_tickets.get(str(ticket_id))
    if not ticket:
        return jsonify({"messages": [], "found": False})
    return jsonify({"messages": ticket['messages'], "found": True,
                    "summary": ticket_summary(ticket_id, ticket)})


@app.route('/api/tickets/<ticket_id>/messages', methods=['POST'])
def api_ticket_send(ticket_id):
    data = request.get_json(force=True, silent=True) or {}
    with state_lock:
        _t = active_tickets.get(str(ticket_id))
        if _t and _t.get('closed'):
            return jsonify({"ok": False, "error": "closed"}), 403
    if check_fraud(data.get('user_id'), data.get('user_name'), data.get('text')):
        return jsonify({"ok": False, "error": "blocked"}), 403
    msg = add_ticket_message(
        ticket_id,
        data.get('text'),
        data.get('from'),
        data.get('user_id'),
        data.get('user_name'),
        data.get('msg_id'),
    )
    if msg is None:
        return jsonify({"ok": False, "error": "bad_request_or_duplicate"}), 400
    return jsonify({"ok": True, "message": msg})


@app.route('/api/ai/support', methods=['POST'])
def api_ai_support():
    """ИИ-помощник: мгновенный ответ в тикете."""
    data = request.get_json(force=True, silent=True) or {}
    question = str(data.get('question') or '').strip()[:900]
    if not question:
        return jsonify({"ok": False, "error": "no_question"}), 400

    user_id = data.get('user_id')
    user_name = data.get('user_name') or 'Гость'
    if check_fraud(user_id, user_name, question):
        return jsonify({"ok": False, "error": "blocked"}), 403

    ticket_id = str(data.get('ticket_id') or '').strip() or f"ai-{user_id or int(time.time())}"
    user_msg = add_ticket_message(ticket_id, question, 'Пользователь', user_id, user_name, notify=False)
    answer = ai_answer(question, user_name)
    ai_msg = add_ticket_message(ticket_id, answer, 'ИИ', user_id, user_name)

    return jsonify({
        "ok": True,
        "ticket_id": ticket_id,
        "answer": answer,
        "messages": [m for m in (user_msg, ai_msg) if m],
    })


@app.route('/api/tickets/<ticket_id>/escalate', methods=['POST'])
def api_ticket_escalate(ticket_id):
    """Клиент вызывает живого админа."""
    data = request.get_json(force=True, silent=True) or {}
    user_id = data.get('user_id')
    user_name = data.get('user_name') or 'Гость'
    if is_banned(user_id):
        return jsonify({"ok": False, "error": "blocked"}), 403

    text = ("Ожидайте настоящего администратора. "
            "Он свяжется с вами в течение 24 часов.")
    msg = add_ticket_message(ticket_id, text, 'ИИ', user_id, user_name)

    notify_admin_tg(
        f"🚨 Вызов администратора\n"
        f"Тикет #{str(ticket_id)[-4:]}\n"
        f"Юзер: {user_name}\n"
        f"ID: {user_id}\n"
        f"Заходи в «Админ-Панель» → тикеты и разбери.",
        keyboard={"inline_keyboard": [[{"text": "Открыть магазин", "web_app": {"url": WEBAPP_URL}}]]},
    )
    return jsonify({"ok": True, "message": msg})


@app.route('/api/moderation/unban', methods=['POST'])
def api_unban():
    """Разбан по кнопке из бота (Termux или webhook)."""
    data = request.get_json(force=True, silent=True) or {}
    uid = str(data.get('user_id') or '').strip()
    if not uid:
        return jsonify({"ok": False, "error": "no_user_id"}), 400
    return jsonify({"ok": unban_user(uid)})


@app.route('/api/moderation/bans', methods=['GET'])
def api_bans():
    return jsonify(banned_users)


# ---------------------------------------------------------------- ключи Cleaner
CLEANER_TOKEN_SECRET = "XRC-7f3a91c4e2b84d16"
CLEANER_USED_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cleaner_used.json')


def cleaner_sign(plan_code, serial, exp):
    """Подпись ключа — тот же алгоритм, что в приложении и в bot.py."""
    msg = f"{plan_code}.{serial}.{exp}".encode('utf-8')
    return hmac.new(CLEANER_TOKEN_SECRET.encode('utf-8'), msg, hashlib.sha256).hexdigest()[:16].upper()


def cleaner_used_load():
    try:
        with open(CLEANER_USED_FILE, 'r', encoding='utf-8') as fh:
            data = json.load(fh)
        return set(str(x) for x in (data.get('used') or []))
    except Exception:  # noqa: BLE001
        return set()


def cleaner_used_save(used):
    try:
        with open(CLEANER_USED_FILE, 'w', encoding='utf-8') as fh:
            json.dump({'used': sorted(used)[-5000:]}, fh)
    except Exception as exc:  # noqa: BLE001
        log.warning("не сохранил список использованных ключей: %s", exc)


@app.route('/api/cleaner/activate', methods=['POST'])
def api_cleaner_activate():
    """Активация одноразового ключа из бота: проверяет подпись и помечает серийник использованным."""
    data = request.get_json(force=True, silent=True) or {}
    token = str(data.get('token') or '').strip()
    parts = token.split('-')
    if len(parts) != 5 or parts[0].upper() != 'XRC1' or parts[1].upper() not in ('STD', 'PRM'):
        return jsonify({"ok": False, "error": "bad_token"}), 400

    plan_code = parts[1].upper()
    serial = parts[2].upper()
    exp = parts[3]
    sig = parts[4].upper()
    if cleaner_sign(plan_code, serial, exp) != sig:
        return jsonify({"ok": False, "error": "bad_token"}), 400

    if exp != '0':
        try:
            until = time.mktime(time.strptime(exp + '235959', '%Y%m%d%H%M%S')) + 86400
        except ValueError:
            return jsonify({"ok": False, "error": "bad_token"}), 400
        if time.time() > until:
            return jsonify({"ok": False, "error": "expired"}), 400

    used = cleaner_used_load()
    if serial in used:
        return jsonify({"ok": False, "error": "used"})
    used.add(serial)
    cleaner_used_save(used)
    log.info("cleaner: активирован ключ %s (%s)", serial, plan_code)
    return jsonify({"ok": True, "plan": plan_code})


@app.route('/api/cleaner/inspect', methods=['POST'])
def api_cleaner_inspect():
    """Статус ключа без активации: тариф, серийник и использован ли он на сервере."""
    data = request.get_json(force=True, silent=True) or {}
    parts = str(data.get('token') or '').strip().split('-')
    if len(parts) != 5 or parts[0].upper() != 'XRC1' or parts[1].upper() not in ('STD', 'PRM'):
        return jsonify({"ok": False, "error": "bad_token"}), 400

    plan_code = parts[1].upper()
    serial = parts[2].upper()
    exp = parts[3]
    if cleaner_sign(plan_code, serial, exp) != parts[4].upper():
        return jsonify({"ok": False, "error": "bad_token"}), 400

    return jsonify({
        "ok": True,
        "plan": plan_code,
        "serial": serial,
        "exp": exp,
        "used": serial in cleaner_used_load(),
    })


@app.route('/api/cleaner/admin/unuse', methods=['POST'])
def api_cleaner_admin_unuse():
    """Админ-панель в приложении: снимает отметку «использован» с ключа."""
    data = request.get_json(force=True, silent=True) or {}
    if str(data.get('secret') or '') != CLEANER_TOKEN_SECRET:
        return jsonify({"ok": False, "error": "forbidden"}), 403

    serial = str(data.get('serial') or '').strip().upper()
    if not serial:
        return jsonify({"ok": False, "error": "no_serial"}), 400

    used = cleaner_used_load()
    if serial in used:
        used.discard(serial)
        cleaner_used_save(used)
    log.info("cleaner: снята отметка «использован» с %s (админ-панель)", serial)
    return jsonify({"ok": True, "serial": serial})


@app.route('/api/tickets/<ticket_id>/close', methods=['POST'])
def api_ticket_close(ticket_id):
    data = request.get_json(force=True, silent=True) or {}
    reason = str(data.get('reason') or "")
    closed_by = str(data.get('closed_by') or data.get('helper_name') or "")
    summary = close_ticket(ticket_id, reason=reason, closed_by=closed_by)
    return jsonify({"ok": bool(summary), "summary": summary})


@app.route('/api/tickets/<ticket_id>/delete', methods=['POST'])
def api_ticket_delete(ticket_id):
    """Удаление тикета админом — без возможности восстановить из кэша."""
    summary = delete_ticket(ticket_id)
    return jsonify({"ok": True, "deleted": True, "summary": summary})


# ---------------------------------------------------------------- онлайн в боте
# Считаем живых людей без сокета: мини-апп раз в 25 секунд шлёт heartbeat,
# время пишем в файл — счёт верный при любом числе воркеров gunicorn.
PRESENCE_FILE = os.path.join(BOT_DIR, "presence.json")
PRESENCE_TTL = 90          # секунд без heartbeat — человека больше не считаем
presence_lock = threading.Lock()


def _presence_read():
    try:
        with open(PRESENCE_FILE, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict):
            users = data.get("users")
            return {
                "users": users if isinstance(users, dict) else {},
                "admin": float(data.get("admin") or 0),
            }
    except Exception:  # noqa: BLE001
        pass
    return {"users": {}, "admin": 0.0}


def _presence_write(data):
    try:
        tmp = PRESENCE_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(data, fh)
        os.replace(tmp, PRESENCE_FILE)
    except Exception as exc:  # noqa: BLE001
        log.warning("presence не сохранился: %s", exc)


def _presence_touch(user_id, is_admin):
    now = time.time()
    with presence_lock:
        data = _presence_read()
        users = data["users"]
        users[str(user_id or "guest")] = now
        for uid, ts in list(users.items()):
            try:
                if now - float(ts) > PRESENCE_TTL * 4:
                    users.pop(uid, None)
            except (TypeError, ValueError):
                users.pop(uid, None)
        if is_admin:
            data["admin"] = now
        _presence_write(data)


def _presence_snapshot():
    now = time.time()
    data = _presence_read()
    online = 0
    for ts in data["users"].values():
        try:
            if now - float(ts) <= PRESENCE_TTL:
                online += 1
        except (TypeError, ValueError):
            continue
    admin = now - float(data.get("admin") or 0) <= PRESENCE_TTL
    if not admin:
        with state_lock:
            admin = any(now - ts < ADMIN_ONLINE_TTL for ts in list(admin_seen.values()))
    return {
        "bot": True,
        "online": online,
        "admins": 1 if admin else 0,
        "admin_online": admin,
    }


@app.route('/api/presence', methods=['GET'])
def api_presence():
    return jsonify(_presence_snapshot())


@app.route('/api/presence', methods=['POST'])
def api_presence_beat():
    """Мини-апп отметился: кто-то сейчас в боте (админ тоже)."""
    data = request.get_json(force=True, silent=True) or {}
    uid = data.get('user_id') or 'guest'
    is_admin = bool(data.get('admin')) or str(uid) == str(ADMIN_ID)
    _presence_touch(uid, is_admin)
    return jsonify(_presence_snapshot())


@app.route('/api/orders', methods=['GET'])
def api_orders():
    return jsonify(active_orders)


@app.route('/api/orders/<tx_code>/receipt.png', methods=['GET'])
def api_order_receipt(tx_code):
    """Чек заказа картинкой. Если Render перезапустился — собираем из query-параметров."""
    order = find_order(tx_code)
    if order is None:
        args = request.args
        order = {
            'txCode': tx_code,
            'userName': args.get('name') or 'Гость',
            'username': args.get('username') or '',
            'item': args.get('item') or 'Товар',
            'price': args.get('price') or 0,
            'basePrice': args.get('base') or args.get('price') or 0,
            'discount': args.get('discount') or 0,
            'promo': args.get('promo') or None,
            'currency': args.get('currency') or 'STARS',
            'status': args.get('status') or 'Ожидает проверки',
            'date': args.get('date') or time.strftime('%d.%m.%Y %H:%M'),
            'items': [],
        }
        batch = args.get('items')
        if batch:
            try:
                order['items'] = json.loads(batch)
            except ValueError:
                order['items'] = []

    png = render_receipt(order)
    if not png:
        return jsonify({"ok": False, "error": "receipt_unavailable"}), 503

    response = app.response_class(png, mimetype='image/png')
    response.headers['Cache-Control'] = 'no-store, max-age=0'
    return response


@app.route('/api/orders', methods=['POST'])
def api_order_new():
    data = request.get_json(force=True, silent=True) or {}
    order = create_order(data)
    if order is None:
        return jsonify({"ok": False, "error": "no_code"}), 400
    return jsonify({"ok": True, "order": order})


@app.route('/api/restore', methods=['POST'])
def api_restore():
    """Восстановление состояния из кэша мини-аппа после перезапуска Render."""
    data = request.get_json(force=True, silent=True) or {}
    added_orders = 0
    added_tickets = 0
    restored_messages = 0

    with state_lock:
        for raw in data.get('orders') or []:
            if not isinstance(raw, dict):
                continue
            key = order_key(raw)
            if not key or key in orders_seen:
                continue
            orders_seen.add(key)
            active_orders.append({
                'id': raw.get('id') or int(time.time() * 1000),
                'userName': raw.get('userName') or 'Гость',
                'userId': raw.get('userId'),
                'item': raw.get('item') or 'Товар',
                'price': raw.get('price'),
                'status': raw.get('status') or 'Ожидает проверки',
                'date': raw.get('date') or time.strftime('%d.%m.%Y %H:%M'),
                'txCode': raw.get('txCode'),
                'promo': raw.get('promo') or None,
                'discount': raw.get('discount') or 0,
                'basePrice': raw.get('basePrice'),
                'currency': str(raw.get('currency') or 'STARS').upper(),
                'items': raw.get('items') if isinstance(raw.get('items'), list) else [],
                'username': raw.get('username') or '',
                'priceLabel': raw.get('priceLabel') or '',
            })
            added_orders += 1

        tickets_data = data.get('tickets') or {}
        if isinstance(tickets_data, dict):
            for ticket_id, stored in tickets_data.items():
                if not isinstance(stored, dict):
                    continue
                ticket_id = str(ticket_id).strip()
                if not ticket_id or ticket_id in deleted_tickets or ticket_id in archived_tickets:
                    continue

                ticket = active_tickets.get(ticket_id)
                if ticket is None:
                    ticket = {
                        'user_name': stored.get('user_name') or 'Гость',
                        'user_id': stored.get('user_id'),
                        'messages': [],
                        'unread_admin': 0,
                        'created': stored.get('created') or time.time(),
                        'closed': stored.get('closed', False),
                    }
                    active_tickets[ticket_id] = ticket
                    added_tickets += 1

                existing_ids = {m.get('id') for m in ticket['messages'] if m.get('id')}
                for msg in stored.get('messages') or []:
                    if not isinstance(msg, dict) or not str(msg.get('text') or '').strip():
                        continue
                    msg_id = msg.get('id') or f"{ticket_id}-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}"
                    if msg_id in existing_ids:
                        continue
                    ts = msg.get('ts') or time.time()
                    ticket['messages'].append({
                        'id': msg_id,
                        'from': 'Админ' if msg.get('from') == 'Админ' else 'Пользователь',
                        'text': str(msg['text']).strip(),
                        'user_name': msg.get('user_name') or ticket.get('user_name') or 'Гость',
                        'ticket_id': ticket_id,
                        'ts': ts,
                    })
                    existing_ids.add(msg_id)
                    restored_messages += 1

                ticket['messages'].sort(key=lambda m: m.get('ts') or 0)

    if added_orders:
        save_orders()
    log.info("restore: +%s заказов, +%s тикетов, +%s сообщений",
             added_orders, added_tickets, restored_messages)
    return jsonify({
        'ok': True,
        'orders': len(active_orders),
        'tickets': len(active_tickets),
        'added_orders': added_orders,
        'added_tickets': added_tickets,
    })


@app.route('/api/orders/status', methods=['POST'])
def api_order_status():
    data = request.get_json(force=True, silent=True) or {}
    order = set_order_status(data.get('txCode'), data.get('status'))
    if order is None:
        return jsonify({"ok": False, "error": "not_found_or_bad_status"}), 400
    return jsonify({"ok": True, "order": order})


# ---------------------------------------------------------------- webhook
@app.route('/api/reward', methods=['POST'])
def api_reward_claim():
    """Мини-апп сообщает админу, кто забрал ежедневную награду."""
    data = request.get_json(force=True, silent=True) or {}
    user_name = str(data.get('user_name') or 'Гость')[:64]
    username = str(data.get('username') or '').strip()[:64]
    user_id = str(data.get('user_id') or '')
    day = str(data.get('day') or '?')
    reward = str(data.get('reward') or '')[:160]
    admin_mode = str(data.get('admin') or 'нет')[:8]
    ts = str(data.get('ts') or '')

    who = f"{user_name} (@{username})" if username else user_name
    text = (
        f"🎁 Ежедневная награда\n"
        f"Юзер: {who}\n"
        f"ID: {user_id}\n"
        f"День: {day}\n"
        f"Награда: {reward}\n"
        f"Админ-режим: {admin_mode}\n"
        f"Время: {ts}"
    )
    notify_admin_tg(text)
    log.info("Награда: %s, день %s, %s", who, day, reward)
    return jsonify({"ok": True})


STATIC_EXTS = {'.html', '.js', '.css', '.png', '.jpg', '.jpeg', '.svg', '.ico',
               '.webmanifest', '.woff', '.woff2', '.ttf', '.mp4', '.webp', '.gif'}
STATIC_BLOCK = ('flare_data', '.git', 'backups', '.env', '__pycache__', 'app-android')


@app.route('/')
def health():
    index = os.path.join(BOT_DIR, 'index.html')
    if os.path.isfile(index):
        return send_file(index)
    return "Bot is running!", 200


@app.route('/<path:filename>')
def static_files(filename):
    safe = os.path.normpath(filename)
    if safe.startswith('..') or os.path.isabs(safe) or any(b in safe for b in STATIC_BLOCK):
        abort(404)
    full = os.path.join(BOT_DIR, safe)
    ext = os.path.splitext(full)[1].lower()
    if not os.path.isfile(full) or ext not in STATIC_EXTS:
        abort(404)
    return send_file(full)


@app.route('/set_webhook')
def setup_webhook():
    """Ручная установка webhook (открыть в браузере один раз)."""
    host = request.host_url.rstrip('/')
    result = tg_call("setWebhook", {"url": f"{host}/{TOKEN}", "drop_pending_updates": True})
    return jsonify(result)


@app.route(f'/{TOKEN}', methods=['POST'])
def webhook():
    data = request.get_json(force=True, silent=True)
    if not isinstance(data, dict) or not data.get("update_id"):
        # не update от Telegram (health-check, бот и т.п.) — отвечаем ok, не падаем
        return "ok", 200

    # Отвечаем Telegram сразу (укладываемся в таймаут), обработка — в отдельном потоке
    threading.Thread(target=handle_update, args=(data,), daemon=True).start()
    return "ok", 200


load_orders()

import flare_server  # noqa: E402

flare_server.bind(sys.modules[__name__])
flare_server.init(app)


@socketio.on('disconnect')
def on_disconnect():
    admin_seen.pop(request.sid, None)


def _delete_webhook():
    """Снимаем webhook, чтобы polling мог забирать updates (нужно для хостов без HTTPS)."""
    try:
        tg_call("deleteWebhook", {"drop_pending_updates": True}, timeout=10)
        log.info("Webhook снят, включён polling")
    except Exception as exc:  # noqa: BLE001
        log.warning("Не удалось снять webhook: %s", exc)


def _poll_bot():
    """Long-polling Telegram: забираем updates сами, без webhook."""
    offset = 0
    _delete_webhook()
    time.sleep(3)
    while True:
        try:
            result = tg_call(
                "getUpdates",
                {"offset": offset, "timeout": 25, "allowed_updates": ["message", "callback_query", "edited_message"]},
                timeout=35,
            )
            if result and result.get("ok"):
                for upd in result.get("result") or []:
                    uid = upd.get("update_id")
                    if isinstance(uid, int):
                        offset = max(offset, uid + 1)
                    threading.Thread(target=handle_update, args=(upd,), daemon=True).start()
            else:
                time.sleep(3)
        except Exception as exc:  # noqa: BLE001
            if "409" in str(exc):
                log.warning("Polling 409 — жду 60 сек")
                time.sleep(60)
            else:
                log.warning("Polling ошибка: %s", exc)
                time.sleep(5)


# Запускаем polling в фоне — бот работает без webhook/HTTPS.
threading.Thread(target=_poll_bot, daemon=True, name="bot-polling").start()


if __name__ == "__main__":
    port = int(os.environ.get("PORT") or os.environ.get("SERVER_PORT") or 10000)
    socketio.run(app, host="0.0.0.0", port=port, allow_unsafe_werkzeug=True)
