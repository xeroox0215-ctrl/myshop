"""Запуск: ngrok (постоянный HTTPS) + main.py.

SillyDev не даёт Startup Command, поэтому туннель поднимаем здесь.
PY_FILE в настройках SillyDev = start.py
Если заданы NGROK_AUTHTOKEN и NGROK_DOMAIN — постоянный адрес ngrok.
Иначе — временный cloudflared.
WEBAPP_URL в .env обновляется автоматически.
"""
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
PORT = os.environ.get("SERVER_PORT", "8371")
URL = f"http://localhost:{PORT}"
URLFILE = os.path.join(BASE, "tunnel_url.txt")
ENVFILE = os.path.join(BASE, ".env")
NGROK = os.path.join(BASE, "ngrok")
CLOUDFLARED = os.path.join(BASE, "cloudflared")


def load_env() -> None:
    if not os.path.isfile(ENVFILE):
        return
    with open(ENVFILE, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def save_url(url: str) -> None:
    with open(URLFILE, "w", encoding="utf-8") as fh:
        fh.write(url)
    try:
        lines = []
        if os.path.isfile(ENVFILE):
            with open(ENVFILE, encoding="utf-8") as fh:
                lines = [ln for ln in fh.read().splitlines() if not ln.startswith("WEBAPP_URL=")]
        lines.append("WEBAPP_URL=" + url + "/")
        with open(ENVFILE, "w", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")
        os.environ["WEBAPP_URL"] = url + "/"
    except Exception as exc:  # noqa: BLE001
        print(f".env не обновился: {exc}", flush=True)
    print("TUNNEL_URL=" + url, flush=True)


load_env()
NGROK_TOKEN = os.environ.get("NGROK_AUTHTOKEN", "").strip()
NGROK_DOMAIN = os.environ.get("NGROK_DOMAIN", "").strip()

if NGROK_TOKEN and NGROK_DOMAIN and os.path.isfile(NGROK):
    static_url = f"https://{NGROK_DOMAIN}"
    save_url(static_url)
    print(f"Запускаю ngrok на {static_url} -> {URL}", flush=True)
    subprocess.Popen(
        [NGROK, "http", PORT,
         f"--domain={NGROK_DOMAIN}",
         f"--authtoken={NGROK_TOKEN}",
         "--log=stdout", "--log-format=logfmt"],
    )
else:
    if not os.path.isfile(CLOUDFLARED):
        print("Скачиваю cloudflared...", flush=True)
        try:
            urllib.request.urlretrieve(
                "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64",
                CLOUDFLARED,
            )
            os.chmod(CLOUDFLARED, 0o755)
        except Exception as exc:  # noqa: BLE001
            print(f"cloudflared не скачался: {exc}", flush=True)

    if os.path.isfile(CLOUDFLARED):
        print(f"Запускаю tunnel на {URL}", flush=True)
        proc = subprocess.Popen(
            [CLOUDFLARED, "tunnel", "--url", URL, "--no-autoupdate"],
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1,
        )
        found = {}
        ready = threading.Event()

        def _watch() -> None:
            for line in proc.stdout:
                print(line, end="", flush=True)
                match = re.search(r"https://[-a-z0-9]+\.trycloudflare\.com", line)
                if match and "url" not in found:
                    found["url"] = match.group(0)
                    save_url(found["url"])
                    ready.set()

        threading.Thread(target=_watch, daemon=True).start()
        ready.wait(timeout=60)

sys.exit(subprocess.call([sys.executable, os.path.join(BASE, "main.py")]))
