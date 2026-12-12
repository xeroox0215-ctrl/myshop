"""Запуск: cloudflared tunnel (HTTPS) + main.py.

SillyDev не даёт Startup Command, поэтому туннель поднимаем здесь.
PY_FILE в настройках SillyDev = start.py
Ссылка туннеля пишется в tunnel_url.txt — её читает API.
"""
import os
import re
import subprocess
import sys
import threading
import urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
CLOUDFLARED = os.path.join(BASE, "cloudflared")
PORT = os.environ.get("SERVER_PORT", "8371")
URL = f"http://localhost:{PORT}"
URLFILE = os.path.join(BASE, "tunnel_url.txt")

if not os.path.isfile(CLOUDFLARED):
    print("Скачиваю cloudflared...", flush=True)
    try:
        urllib.request.urlretrieve(
            "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64",
            CLOUDFLARED,
        )
        os.chmod(CLOUDFLARED, 0o755)
        print("cloudflared готов", flush=True)
    except Exception as exc:  # noqa: BLE001
        print(f"cloudflared не скачался: {exc}", flush=True)

if os.path.isfile(CLOUDFLARED):
    print(f"Запускаю tunnel на {URL}", flush=True)
    proc = subprocess.Popen(
        [CLOUDFLARED, "tunnel", "--url", URL, "--no-autoupdate"],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )

    def _watch() -> None:
        for line in proc.stdout:
            print(line, end="", flush=True)
            match = re.search(r"https://[-a-z0-9]+\.trycloudflare\.com", line)
            if match:
                with open(URLFILE, "w", encoding="utf-8") as fh:
                    fh.write(match.group(0))
                print("TUNNEL_URL=" + match.group(0), flush=True)

    threading.Thread(target=_watch, daemon=True).start()

sys.exit(subprocess.call([sys.executable, os.path.join(BASE, "main.py")]))
