"""Бот для запуска в Termux (хост на телефоне). Без зависимостей — только python3.

Логика (заказы, промокоды, тикеты) остаётся на Render, мини-апп берёт её оттуда.
Этот файл только отвечает в Telegram на /start и кнопку магазина.

Запуск:  python bot.py
"""

import json
import os
import time
import urllib.error
import urllib.request

TOKEN = os.environ.get("BOT_TOKEN", "9272871777:AAGp-nfdwn-92-WW7Yza0NPK-5ChUiWBUzk")
WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://xeroox0215-ctrl.github.io/myshop/")
API_BASE = os.environ.get("API_BASE", "https://myshop-o4pl.onrender.com")
API = f"https://api.telegram.org/bot{TOKEN}"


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


KEYBOARD = {
    "inline_keyboard": [
        [{"text": "Открыть магазин", "web_app": {"url": WEBAPP_URL}}],
    ]
}

GREETING = (
    "Приветствую в магазине Xeroox Store Shop!\n\n"
    "Чтобы перейти в магазин, нажми на нижнюю кнопку."
)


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
        "reply_markup": KEYBOARD,
        "disable_web_page_preview": True,
    })
    ok = bool(result and result.get("ok"))
    stamp = time.strftime("%H:%M:%S")
    print(f"[{stamp}] -> /start чат {chat_id}: {'отправлено' if ok else 'НЕ отправлено'}", flush=True)


def main():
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
                answer(message)
            elif callback:
                if str(callback.get("data") or "").startswith("unban:"):
                    handle_unban(callback)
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
