import os
import json
import time
import asyncio
import logging
import threading
import urllib.request

from flask import Flask, request, jsonify
from flask_socketio import SocketIO, emit, join_room

from telegram import Update, WebAppInfo, InlineKeyboardButton, InlineKeyboardMarkup
from telegram.ext import Application, CommandHandler, ContextTypes

logging.basicConfig(
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    level=logging.INFO,
)
log = logging.getLogger("xero")

TOKEN = os.environ.get("BOT_TOKEN", "9272871777:AAGp-nfdwn-92-WW7Yza0NPK-5ChUiWBUzk")
WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://xeroox0215-ctrl.github.io/myshop/")
ADMIN_ID = int(os.environ.get("ADMIN_ID", "1494459013"))

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'xero_secret_key')
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")

application = Application.builder().token(TOKEN).updater(None).build()

# ---------------------------------------------------------------- состояние
active_tickets = {}      # ticket_id -> {user_name, user_id, messages, unread_admin, created}
active_orders = []       # список заказов
orders_seen = set()      # txCode / id уже принятых заказов (дедуп)


# ---------------------------------------------------------------- утилиты
def notify_admin_tg(text):
    """Отправляет сообщение админу в Telegram, не блокируя сокет-поток и не ломаясь на eventlet."""

    def worker():
        url = f"https://api.telegram.org/bot{TOKEN}/sendMessage"
        payload = json.dumps({"chat_id": ADMIN_ID, "text": text}).encode("utf-8")
        req = urllib.request.Request(
            url, data=payload, headers={"Content-Type": "application/json"}
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                resp.read()
        except Exception as exc:  # noqa: BLE001 - уведомление не должно ронять обработчик
            log.warning("Ошибка Telegram-уведомления: %s", exc)

    threading.Thread(target=worker, daemon=True).start()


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
    }


# ---------------------------------------------------------------- тикеты
@socketio.on('join')
def on_join(data):
    """Игрок или админ открывает тикет — подписываем сокет на комнату тикета."""
    ticket_id = str(data.get('ticket_id', '')).strip()
    if not ticket_id:
        return

    join_room(ticket_id)

    ticket = active_tickets.get(ticket_id)
    if ticket is None:
        return

    emit('ticket_history', ticket['messages'], room=request.sid)

    # админ открыл тикет — снимаем непрочитанные
    if str(data.get('role')) == 'admin' or str(data.get('user_id')) == str(ADMIN_ID):
        ticket['unread_admin'] = 0
        emit('ticket_update', ticket_summary(ticket_id, ticket), room='admins')


@socketio.on('join_user')
def on_join_user(data):
    """Личная комната игрока: сюда приходят статусы его заказов."""
    user_id = str(data.get('user_id', '')).strip()
    if not user_id:
        return
    join_room(f"user_{user_id}")


@socketio.on('send_ticket_msg')
def handle_ticket_msg(data):
    ticket_id = str(data.get('ticket_id', '')).strip()
    text = str(data.get('text', '')).strip()
    if not ticket_id or not text:
        return

    author = 'Админ' if str(data.get('from')) == 'Админ' else 'Пользователь'
    user_id = data.get('user_id')
    user_name = data.get('user_name') or 'Гость'

    is_new = ticket_id not in active_tickets
    if is_new:
        active_tickets[ticket_id] = {
            "user_name": user_name,
            "user_id": user_id,
            "messages": [],
            "unread_admin": 0,
            "created": time.time(),
        }

    ticket = active_tickets[ticket_id]
    msg_obj = {
        'id': f"{ticket_id}-{len(ticket['messages'])}",
        'from': author,
        'text': text,
        'user_name': user_name,
        'ticket_id': ticket_id,
        'ts': time.time(),
    }
    ticket['messages'].append(msg_obj)

    # всем, кто сейчас в чате этого тикета
    emit('receive_ticket_msg', msg_obj, room=ticket_id)

    if author == 'Пользователь':
        ticket['unread_admin'] = ticket.get('unread_admin', 0) + 1
        summary = ticket_summary(ticket_id, ticket)
        # админка: новый тикет отдельным событием, дальше — обновление списка
        emit('new_ticket' if is_new else 'ticket_update', summary, room='admins')

        notify_admin_tg(
            f"💬 Тикет #{ticket_id[-4:]} от {user_name}:\n{text}"
        )
    else:
        # ответ админа дублируем в личную комнату игрока (на случай свёрнутого чата)
        if user_id:
            emit('ticket_update_user', ticket_summary(ticket_id, ticket),
                 room=f"user_{user_id}")


@socketio.on('close_ticket')
def handle_close_ticket(data):
    ticket_id = str(data.get('ticket_id', '')).strip()
    ticket = active_tickets.get(ticket_id)
    if ticket:
        ticket['closed'] = True
        emit('ticket_update', ticket_summary(ticket_id, ticket), room='admins')


# ---------------------------------------------------------------- заказы
@socketio.on('join_admin')
def on_join_admin():
    join_room('admins')
    emit('all_orders', active_orders, room=request.sid)
    emit('all_tickets', [ticket_summary(tid, t) for tid, t in active_tickets.items()],
         room=request.sid)


@socketio.on('new_order')
def handle_new_order(data):
    key = order_key(data)
    if not key:
        return

    # дедуп: один и тот же заказ не должен попадать в список дважды
    if key in orders_seen:
        existing = find_order(data.get('txCode'))
        emit('receive_order', existing or data, room='admins')
        return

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
    }
    active_orders.append(order)

    emit('receive_order', order, room='admins')

    notify_admin_tg(
        "🛒 Новый заказ от {name}\nТовар: {item}\nКод: {code}".format(
            name=order['userName'], item=order['item'], code=order['txCode']
        )
    )


@socketio.on('update_order_status')
def handle_update_order_status(data):
    tx_code = str(data.get('txCode', '')).strip()
    status = str(data.get('status', '')).strip()
    if not tx_code or status not in ('Ожидает проверки', 'Оплачено', 'Отказано'):
        return

    order = find_order(tx_code)
    if order is None:
        return

    order['status'] = status

    emit('order_status_updated', order, room='admins')
    if order.get('userId'):
        emit('order_status_updated', order, room=f"user_{order['userId']}")


# ---------------------------------------------------------------- REST
@app.route('/get_tickets', methods=['GET'])
def get_tickets():
    return jsonify(active_tickets)


@app.route('/get_orders', methods=['GET'])
def get_orders():
    return jsonify(active_orders)


# ---------------------------------------------------------------- бот
async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = [[InlineKeyboardButton("🛒 Открыть магазин", web_app=WebAppInfo(url=WEBAPP_URL))]]
    reply_markup = InlineKeyboardMarkup(keyboard)
    await update.message.reply_text("Привет! Жми кнопку.", reply_markup=reply_markup)


application.add_handler(CommandHandler("start", start))


# ---------------------------------------------------------------- цикл бота
# PTB v20+ требует initialize() перед process_update() и один общий event loop.
# Раньше здесь был asyncio.run() на каждом запросе — приложение не было
# инициализировано, ошибка глоталась, и бот молча не отвечал на /start.
tg_loop = asyncio.new_event_loop()
tg_ready = threading.Event()
tg_init_error = None


def _tg_loop_worker():
    global tg_init_error
    asyncio.set_event_loop(tg_loop)
    try:
        tg_loop.run_until_complete(application.initialize())
        log.info("Telegram-приложение инициализировано")
    except Exception as exc:  # noqa: BLE001
        tg_init_error = exc
        log.error("Не удалось инициализировать Telegram-приложение: %s", exc)
    finally:
        tg_ready.set()
    tg_loop.run_forever()


threading.Thread(target=_tg_loop_worker, daemon=True, name="tg-loop").start()


@app.route('/')
def health():
    return "Bot is running!", 200


@app.route(f'/{TOKEN}', methods=['POST'])
def webhook():
    data = request.get_json(force=True, silent=True)
    if not isinstance(data, dict) or not data.get("update_id"):
        # не update от Telegram (health-check, бот и т.п.) — отвечаем ok, не падаем
        return "ok", 200

    update = Update.de_json(data=data, bot=application.bot)

    if not tg_ready.wait(timeout=15):
        log.warning("Telegram-приложение ещё не инициализировано")
        return "ok", 200
    if tg_init_error is not None:
        log.warning("Telegram-приложение не инициализировано: %s", tg_init_error)
        return "ok", 200

    try:
        future = asyncio.run_coroutine_threadsafe(
            application.process_update(update), tg_loop
        )
        future.result(timeout=20)
    except Exception as exc:  # noqa: BLE001
        log.warning("Ошибка обработки update: %s", exc)
    return "ok", 200


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 10000))
    socketio.run(app, host="0.0.0.0", port=port)
