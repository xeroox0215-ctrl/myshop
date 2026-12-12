"""Запуск: cloudflared tunnel (HTTPS) + main.py.

SillyDev не даёт Startup Command, поэтому туннель поднимаем здесь.
PY_FILE в настройках SillyDev = start.py
Ссылка туннеля пишется в tunnel_url.txt и в WEBAPP_URL в .env.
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
ENVFILE = os.path.join(BASE, ".env")
found = {}
ready = threading.Event()


def _save_url(url: str) -> None:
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
        bufsize=1,
    )

    def _watch() -> None:
        for line in proc.stdout:
            print(line, end="", flush=True)
            match = re.search(r"https://[-a-z0-9]+\.trycloudflare\.com", line)
            if match and "url" not in found:
                found["url"] = match.group(0)
                _save_url(found["url"])
                ready.set()

    threading.Thread(target=_watch, daemon=True).start()
    ready.wait(timeout=60)

sys.exit(subprocess.call([sys.executable, os.path.join(BASE, "main.py")]))
