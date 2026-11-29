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


def notify_admin_tg(text):
    """Уведомление админу в Telegram, не блокируя обработчик."""

    def worker():
        tg_call("sendMessage", {"chat_id": ADMIN_ID, "text": text})

    threading.Thread(target=worker, daemon=True).start()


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

        if text.startswith("/start"):
            greeting = (
                "Привет! Это Xero Shop.\n\n"
                "Внутри: реклама, приватка, промокоды и поддержка 24/7.\n"
                "Жми кнопку ниже, чтобы открыть магазин."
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
def add_ticket_message(ticket_id, text, author, user_id=None, user_name=None, msg_id=None):
    ticket_id = str(ticket_id or "").strip()
    text = str(text or "").strip()
    if not ticket_id or not text:
        return None

    author = 'Админ' if str(author) == 'Админ' else 'Пользователь'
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
        notify_admin_tg(f"Тикет #{ticket_id[-4:]} от {msg_obj['user_name']}:\n{text}")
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
