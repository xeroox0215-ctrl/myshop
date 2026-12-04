"""Бот для запуска в Termux (хост на телефоне). Без зависимостей — только python3.

Логика (заказы, промокоды, тикеты) остаётся на Render, мини-апп берёт её оттуда.
Этот файл только отвечает в Telegram на /start и кнопку магазина.

Запуск:  python bot.py
"""

import hashlib
import hmac
import json
import mimetypes
import os
import random
import shutil
import tempfile
import time
import urllib.error
import urllib.request

TOKEN = os.environ.get("BOT_TOKEN", "9272871777:AAGp-nfdwn-92-WW7Yza0NPK-5ChUiWBUzk")
WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://xeroox0215-ctrl.github.io/myshop/")
API_BASE = os.environ.get("API_BASE", "https://myshop-o4pl.onrender.com")
ADMIN_ID = int(os.environ.get("ADMIN_ID", "1494459013"))
BOT_DIR = os.path.dirname(os.path.abspath(__file__))
API = f"https://api.telegram.org/bot{TOKEN}"

# Общий секрет с приложением и бэкендом: по нему проверяется подпись ключа.
TOKEN_SECRET = "XRC-7f3a91c4e2b84d16"

PLANS = {
    "std": {
        "code": "STD",
        "title": "Xeroox Cleaner v1.1 · Стандарт",
        "price": "149 ⭐",
        "features": (
            "• наш VPN — меняйте IP когда захотите\n"
            "• удаление всех данных Minecraft в один клик\n"
            "• Shizuku для очистки выдаётся после покупки"
        ),
    },
    "prm": {
        "code": "PRM",
        "title": "Xeroox Cleaner v1.1 · Премиум",
        "price": "299 ⭐",
        "features": (
            "• всё из Стандарта\n"
            "• смена данных устройства: модель и локаль\n"
            "• ещё больше контроля над «личностью» устройства"
        ),
    },
}


def call(method, payload=None, timeout=30):
    data = json.dumps(payload or {}).encode("utf-8")
    req = urllib.request.Request(
        f"{API}/{method}", data=data, headers={"Content-Type": "application/json"}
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
        print(f"[{method}] ошибка: HTTP {exc.code}: {body}", flush=True)
        return None
    except Exception as exc:  # noqa: BLE001
        print(f"[{method}] ошибка: {exc}", flush=True)
        return None


def keyboard(user_id=None):
    """Кнопки магазина: только вход в магазин."""
    rows = [
        [{"text": "Открыть магазин", "web_app": {"url": WEBAPP_URL}}],
    ]
    return {"inline_keyboard": rows}

GREETING = (
    "Привет! Это магазин Xeroox Cleaner.\n\n"
    "Cleaner v1.1 — VPN, который меняет ваш IP, и удаление всех данных Minecraft в один клик.\n"
    "Поддержка: вы должны перейти в бота и там написать в поддержку — опишите проблему, админ поможет.\n"
    "Открой магазин по кнопке ниже."
)


def random_serial(length=10):
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(random.choice(alphabet) for _ in range(length))


def make_token(plan_code, days=0):
    """Одноразовый ключ: XRC1-<тариф>-<серийник>-<срок>-<подпись>."""
    serial = random_serial()
    exp = (
        time.strftime("%Y%m%d", time.gmtime(time.time() + days * 86400))
        if days > 0
        else "0"
    )
    msg = f"{plan_code}.{serial}.{exp}".encode("utf-8")
    sig = hmac.new(TOKEN_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()[:16].upper()
    return f"XRC1-{plan_code}-{serial}-{exp}-{sig}"


# ------------------------------------------------------- админ-фейк (только админ)
ADMIN_FAKE_FILE = os.path.join(BOT_DIR, "admin_fake.json")
admin_fake = {"enabled": True}


def load_admin_fake():
    """Читаем флаг админ-фейка из файла, чтобы он пережил перезапуск бота."""
    try:
        with open(ADMIN_FAKE_FILE, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        admin_fake["enabled"] = bool((data or {}).get("enabled"))
    except Exception:  # noqa: BLE001
        admin_fake["enabled"] = True


def save_admin_fake():
    try:
        with open(ADMIN_FAKE_FILE, "w", encoding="utf-8") as fh:
            json.dump({"enabled": admin_fake["enabled"]}, fh)
    except Exception as exc:  # noqa: BLE001
        print(f"[admin_fake] не сохранить: {exc}", flush=True)


def admin_fake_on():
    return bool(admin_fake.get("enabled"))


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
        print(f"[shizuku] не скачался: {exc}", flush=True)
    return None


def send_document(chat_id, path, caption="", filename=""):
    """Отправляет файл в чат через multipart (без сторонних библиотек)."""
    filename = filename or os.path.basename(path)
    try:
        with open(path, "rb") as fh:
            payload = fh.read()
    except OSError as exc:
        print(f"[document] не открыть {path}: {exc}", flush=True)
        return None

    boundary = "----XerooxBoundary" + "".join(random.choice("0123456789") for _ in range(16))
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
        print(f"[document] HTTP {exc.code}: {body}", flush=True)
    except Exception as exc:  # noqa: BLE001
        print(f"[document] ошибка: {exc}", flush=True)
    return None


def send_shizuku(chat_id):
    """Присылает покупателю файл Shizuku прямо в чат с ботом (не на сайт)."""
    path = shizuku_file()
    if not path:
        call("sendMessage", {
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
        print(f"[shizuku] отправлен в чат {chat_id}", flush=True)
    else:
        call("sendMessage", {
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
        call("answerCallbackQuery", {
            "callback_query_id": callback.get("id"),
            "text": "Эта панель только для админа",
        })
        return

    data = str(callback.get("data") or "")
    msg = callback.get("message") or {}
    chat_id = (msg.get("chat") or {}).get("id")
    call("answerCallbackQuery", {"callback_query_id": callback.get("id")})

    if data == "admin:panel":
        if chat_id:
            call("sendMessage", {
                "chat_id": chat_id,
                "text": admin_panel_text(),
                "reply_markup": admin_panel_keyboard(),
                "disable_web_page_preview": True,
            })
        return

    if data == "admin:fake":
        admin_fake["enabled"] = not admin_fake_on()
        save_admin_fake()
        print(
            f"[admin_fake] {'включён' if admin_fake_on() else 'выключен'} админом {sender}",
            flush=True,
        )
        if chat_id and msg.get("message_id"):
            call("editMessageText", {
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


def handle_buy(callback):
    """Покупатель выбрал тариф в боте: показываем состав и как оплатить."""
    data = str(callback.get("data") or "")
    key = data.split(":", 1)[1] if ":" in data else ""
    plan = PLANS.get(key)
    chat_id = ((callback.get("message") or {}).get("chat") or {}).get("id")
    user = callback.get("from") or {}
    call("answerCallbackQuery", {"callback_query_id": callback.get("id")})
    if not plan or not chat_id:
        return

    if user.get("id") == ADMIN_ID and admin_fake_on():
        token = make_token(plan["code"])
        call("sendMessage", {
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
        stamp = time.strftime("%H:%M:%S")
        print(f"[{stamp}] админ-фейк: {plan['code']} для {user.get('id')}", flush=True)
        return

    call("sendMessage", {
        "chat_id": chat_id,
        "text": (
            f"{plan['title']}\n\n"
            f"Цена: {plan['price']}\n"
            f"Что входит:\n{plan['features']}\n\n"
            "Оплата — звёздами Telegram на аккаунт @xeroox9.\n"
            "После перевода пришли сюда чек и название тарифа — админ выдаст одноразовый ключ.\n"
            "Ключ вводится в приложении: внизу «Ввести ключ». Он срабатывает один раз на одном устройстве."
        ),
        "reply_markup": keyboard(user.get("id")),
        "disable_web_page_preview": True,
    })
    stamp = time.strftime("%H:%M:%S")
    print(
        f"[{stamp}] хотят купить {plan['code']} — {user.get('id')} @{user.get('username') or ''}",
        flush=True,
    )


def handle_admin_token(message):
    """Админ: /token <user_id> <std|prm> [дней] — выдать одноразовый ключ покупателю."""
    text = (message.get("text") or "").strip()
    if not text.startswith("/token"):
        return False
    chat_id = (message.get("chat") or {}).get("id")
    sender = (message.get("from") or {}).get("id")
    if sender != ADMIN_ID:
        call("sendMessage", {"chat_id": chat_id, "text": "Эта команда только для админа."})
        return True

    parts = text.split()
    if len(parts) < 3:
        call("sendMessage", {
            "chat_id": chat_id,
            "text": "Формат: /token <user_id> <std|prm> [дней]\nПример: /token 123456789 prm 30",
        })
        return True

    plan = PLANS.get(parts[2].lower())
    if not plan:
        call("sendMessage", {"chat_id": chat_id, "text": "Тариф только std или prm."})
        return True

    try:
        days = max(0, int(parts[3])) if len(parts) > 3 else 0
    except ValueError:
        days = 0

    token = make_token(plan["code"], days)
    result = call("sendMessage", {
        "chat_id": parts[1],
        "text": (
            f"✅ Покупка подтверждена: {plan['title']}\n\n"
            f"Твой одноразовый ключ:\n{token}\n\n"
            "Вставь его в приложении Xeroox Cleaner — внизу «Ввести ключ».\n"
            "Ключ работает один раз и на одном устройстве.\n"
            "Ниже — файл Shizuku для очистки."
        ),
        "disable_web_page_preview": True,
    })
    ok = bool(result and result.get("ok"))
    call("sendMessage", {
        "chat_id": chat_id,
        "text": f"Ключ для {parts[1]}: {token}\nВыдан покупателю: {'да' if ok else 'НЕТ — проверь user_id'}",
    })
    if ok:
        send_shizuku(parts[1])
    return True


def unban_on_server(user_id):
    """Снимаем бан в бэкенде на Render (там живёт список забаненных)."""
    body = json.dumps({"user_id": str(user_id)}).encode("utf-8")
    req = urllib.request.Request(
        f"{API_BASE}/api/moderation/unban",
        data=body,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8") or "{}")
        return bool(data.get("ok"))
    except Exception as exc:  # noqa: BLE001
        print(f"[unban] ошибка: {exc}", flush=True)
        return False


def handle_unban(callback):
    data = str(callback.get("data") or "")
    uid = data.split(":", 1)[1] if ":" in data else ""
    chat_id = ((callback.get("message") or {}).get("chat") or {}).get("id")
    ok = unban_on_server(uid) if uid else False
    call("answerCallbackQuery", {
        "callback_query_id": callback.get("id"),
        "text": "✅ Разбанен" if ok else "Не удалось (возможно, уже не забанен)",
    })
    if chat_id:
        call("sendMessage", {
            "chat_id": chat_id,
            "text": f"✅ Юзер {uid} разбанен.\nЕсли это была ошибка антифрода — он снова может писать.",
        })
    stamp = time.strftime("%H:%M:%S")
    print(f"[{stamp}] unban {uid}: {'ok' if ok else 'fail'}", flush=True)


def answer(message):
    chat_id = (message.get("chat") or {}).get("id")
    if not chat_id:
        return
    result = call("sendMessage", {
        "chat_id": chat_id,
        "text": GREETING,
        "reply_markup": keyboard((message.get("from") or {}).get("id")),
        "disable_web_page_preview": True,
    })
    ok = bool(result and result.get("ok"))
    stamp = time.strftime("%H:%M:%S")
    print(f"[{stamp}] -> /start чат {chat_id}: {'отправлено' if ok else 'НЕ отправлено'}", flush=True)


def main():
    load_admin_fake()
    # polling и webhook несовместимы: снимаем webhook, иначе Telegram не отдаст updates
    call("deleteWebhook", {"drop_pending_updates": False})
    me = call("getMe")
    username = (me or {}).get("result", {}).get("username", "?")
    print(f"Бот @{username} запущен в режиме polling. Ctrl+C — остановить.", flush=True)

    offset = 0
    while True:
        # короткий long-poll: ответ приходит быстрее, даже если телефон подтормаживает сеть
        data = call("getUpdates", {
            "offset": offset,
            "timeout": 8,
            "allowed_updates": ["message", "edited_message", "callback_query"],
        }, timeout=20)
        if not data or not data.get("ok"):
            # 409 Conflict — апдейты забирает другой экземпляр или снова включён webhook
            info = call("getWebhookInfo")
            hook = ((info or {}).get("result") or {}).get("url") or ""
            if hook:
                print(f"Был активен webhook ({hook}) — снимаю.", flush=True)
            call("deleteWebhook", {"drop_pending_updates": False})
            print(
                "getUpdates занят. Если старый bot.py не запущен — сработает само через 10-20 сек.",
                flush=True,
            )
            time.sleep(2)
            continue

        for update in data.get("result", []):
            offset = update["update_id"] + 1
            message = update.get("message") or update.get("edited_message") or {}
            callback = update.get("callback_query") or {}

            if message:
                if handle_admin_token(message):
                    continue
                text = (message.get("text") or "").strip()
                sender = (message.get("from") or {}).get("id")
                if text.startswith("/admin") and sender == ADMIN_ID:
                    chat_id = (message.get("chat") or {}).get("id")
                    if chat_id:
                        call("sendMessage", {
                            "chat_id": chat_id,
                            "text": admin_panel_text(),
                            "reply_markup": admin_panel_keyboard(),
                            "disable_web_page_preview": True,
                        })
                    continue
                answer(message)
            elif callback:
                data = str(callback.get("data") or "")
                if data.startswith("admin:"):
                    handle_admin(callback)
                    continue
                if data.startswith("unban:"):
                    handle_unban(callback)
                    continue
                if data.startswith("buy:"):
                    handle_buy(callback)
                    continue
                call("answerCallbackQuery", {"callback_query_id": callback.get("id")})
                msg = callback.get("message") or {}
                if (msg.get("chat") or {}).get("id"):
                    answer({"chat": msg["chat"]})


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nОстановлено.", flush=True)
