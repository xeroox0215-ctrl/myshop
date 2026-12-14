import os, json, urllib.request, urllib.error

BASE = os.environ.get("API_BASE", "http://127.0.0.1:3000")


def call(method, path, data=None, user=None, params=None):
    url = BASE + path
    if params:
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        url += "?" + qs
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, method=method)
    req.add_header("Content-Type", "application/json")
    if user is not None:
        req.add_header("X-Test-User", str(user))
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, {"error": str(e)}


def ok(status, body):
    return status < 400 and body.get("ok") is True
