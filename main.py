import os
import json
import time
import uuid
import logging
import threading
import urllib.request
import urllib.error

from flask import Flask, request, jsonify
from flask_socketio import SocketIO, emit, join_room

logging.basicConfig(
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    level=logging.INFO,
)
log = logging.getLogger("xero")

TOKEN = os.environ.get("BOT_TOKEN", "9272871777:AAGp-nfdwn-92-WW7Yza0NPK-5ChUiWBUzk")
WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://xeroox0215-ctrl.github.io/myshop/")
ADMIN_ID = int(os.environ.get("ADMIN_ID", "1494459013"))
API = f"https://api.telegram.org/bot{TOKEN}"

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'xero_secret_key')
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")

# ---------------------------------------------------------------- состояние
active_tickets = {}      # ticket_id -> {user_name, user_id, messages, unread_admin, created}
active_orders = []       # список заказов
orders_seen = set()      # txCode / id уже принятых заказов (дедуп)
state_lock = threading.Lock()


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


def notify_admin_tg(text, keyboard=None):
    """Уведомление админу в Telegram, не блокируя обработчик."""

    def worker():
        payload = {"chat_id": ADMIN_ID, "text": text, "disable_web_page_preview": True}
        if keyboard:
            payload["reply_markup"] = keyboard
        tg_call("sendMessage", payload)

    threading.Thread(target=worker, daemon=True).start()


# ---------------------------------------------------------------- ИИ-поддержка
AI_API_URL = os.environ.get("AI_API_URL", "https://api.openai.com/v1/chat/completions").strip()
AI_MODEL = os.environ.get("AI_MODEL", "gpt-4o-mini").strip()
OPENAI_API_KEY = (os.environ.get("OPENAI_API_KEY") or "").strip()

SHOP_FACTS = (
    "Магазин Xeroox Store Shop (@xerooxstor_bot). Товары: реклама в Telegram-канале "
    "(24 часа — пост, 48 и 72 часа — закрепы, 7 дней), приватка/конфиги и киты для PvP. "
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
    payload = {
        "model": AI_MODEL,
        "messages": [
            {"role": "system", "content": AI_SYSTEM + "\n\nФакты:\n" + SHOP_FACTS},
            {"role": "user", "content": f"Клиент ({user_name or 'гость'}): {question}"},
        ],
        "max_tokens": 350,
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
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8") or "{}")
        choices = data.get("choices") or []
        text = ((choices[0].get("message") or {}).get("content") or "").strip() if choices else ""
        return text or local_knowledge_answer(question)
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


def main_keyboard():
    return {
        "inline_keyboard": [
            [{"text": "Открыть магазин", "web_app": {"url": WEBAPP_URL}}],
            [{"text": "Поддержка", "callback_data": "support"}],
        ]
    }


def handle_update(update):
    """Единственный хендлер: /start, любое сообщение и нажатия кнопок."""
    try:
        message = update.get("message") or update.get("edited_message") or {}
        callback = update.get("callback_query") or {}

        chat_id = None
        text = ""

        if message:
            chat_id = (message.get("chat") or {}).get("id")
            text = (message.get("text") or "").strip()
        elif callback:
            chat_id = ((callback.get("message") or {}).get("chat") or {}).get("id")
            text = "/start"
            tg_call("answerCallbackQuery", {"callback_query_id": callback.get("id")})

        if not chat_id:
            log.info("Update без chat_id, пропускаем")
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

        if text.startswith("/start"):
            greeting = (
                "Приветствую в магазине Xeroox Store Shop!\n\n"
                "Чтобы перейти в магазин, нажми на нижнюю кнопку."
            )
        else:
            greeting = "Магазин открывается кнопкой ниже. Если что-то не работает — напиши сюда."

        result = tg_call(
            "sendMessage",
            {
                "chat_id": chat_id,
                "text": greeting,
                "reply_markup": main_keyboard(),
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
    }


# ---------------------------------------------------------------- тикеты: логика
def add_ticket_message(ticket_id, text, author, user_id=None, user_name=None, msg_id=None, notify=True):
    ticket_id = str(ticket_id or "").strip()
    text = str(text or "").strip()
    if not ticket_id or not text:
        return None

    author = str(author or "").strip()
    if author not in ('Админ', 'Пользователь', 'ИИ'):
        author = 'Пользователь'
    # id должен быть уникальным навсегда: раньше он считался по длине истории
    # и после перезапуска/восстановления совпадал со старым — сообщения «пропадали»
    msg_key = str(msg_id or '').strip() or f"{ticket_id}-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}"
    with state_lock:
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
    elif author == 'ИИ':
        socketio.emit('receive_ticket_msg', msg_obj, room='admins')
        socketio.emit('ticket_update', summary, room='admins')
        if summary.get("user_id"):
            socketio.emit('ticket_update_user', summary, room=f"user_{summary['user_id']}")
    else:
        if summary.get("user_id"):
            socketio.emit('ticket_update_user', summary, room=f"user_{summary['user_id']}")

    return msg_obj


def close_ticket(ticket_id):
    ticket_id = str(ticket_id or "").strip()
    with state_lock:
        ticket = active_tickets.get(ticket_id)
        if not ticket:
            return None
        ticket['closed'] = True
        summary = ticket_summary(ticket_id, ticket)
    socketio.emit('ticket_update', summary, room='admins')
    return summary


def create_order(data):
    key = order_key(data)
    if not key:
        return None

    with state_lock:
        if key in orders_seen:
            existing = find_order(data.get('txCode')) or find_order(key)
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
        }
        active_orders.append(order)

    socketio.emit('receive_order', order, room='admins')
    notify_admin_tg(order_notification(order))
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
    price_line = f"{price}⭐" if price not in (None, '') else '—'
    return (
        "🛒 Новый заказ\n"
        f"Кто: {order.get('userName') or 'Гость'} (ID {order.get('userId') or '—'})\n"
        f"Что: {order.get('item') or 'Товар'}\n"
        f"К оплате: {price_line}\n"
        f"Код заказа: {order.get('txCode') or '—'}\n"
        f"{promo_line}"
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

    socketio.emit('order_status_updated', order, room='admins')
    if order.get('userId'):
        socketio.emit('order_status_updated', order, room=f"user_{order['userId']}")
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

    ticket = active_tickets.get(ticket_id)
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


@socketio.on('send_ticket_msg')
def handle_ticket_msg(data):
    data = data or {}
    add_ticket_message(
        data.get('ticket_id'),
        data.get('text'),
        data.get('from'),
        data.get('user_id'),
        data.get('user_name'),
    )


@socketio.on('close_ticket')
def handle_close_ticket(data):
    close_ticket((data or {}).get('ticket_id'))


@socketio.on('join_admin')
def on_join_admin():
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
    return jsonify([ticket_summary(tid, t) for tid, t in active_tickets.items()])


@app.route('/api/tickets/<ticket_id>', methods=['GET'])
def api_ticket_history(ticket_id):
    ticket = active_tickets.get(str(ticket_id))
    if not ticket:
        return jsonify({"messages": [], "found": False})
    return jsonify({"messages": ticket['messages'], "found": True,
                    "summary": ticket_summary(ticket_id, ticket)})


@app.route('/api/tickets/<ticket_id>/messages', methods=['POST'])
def api_ticket_send(ticket_id):
    data = request.get_json(force=True, silent=True) or {}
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


@app.route('/api/tickets/<ticket_id>/close', methods=['POST'])
def api_ticket_close(ticket_id):
    summary = close_ticket(ticket_id)
    return jsonify({"ok": bool(summary), "summary": summary})


@app.route('/api/orders', methods=['GET'])
def api_orders():
    return jsonify(active_orders)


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
            })
            added_orders += 1

        tickets_data = data.get('tickets') or {}
        if isinstance(tickets_data, dict):
            for ticket_id, stored in tickets_data.items():
                if not isinstance(stored, dict):
                    continue
                ticket_id = str(ticket_id).strip()
                if not ticket_id:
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


@app.route('/')
def health():
    return "Bot is running!", 200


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


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 10000))
    socketio.run(app, host="0.0.0.0", port=port, allow_unsafe_werkzeug=True)
