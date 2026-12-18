# AGENTS.md — Flare Faceit

## Что это за проект

Telegram-мини-апп **Flare Faceit** (FACEIT-подобный сервис для CS2):
профили, ELO/уровни 1–10, калибровка (10 матчей), подбор матчей 5v5,
рейтинг топ-50 (уровни 6–10), проверка читов, тикеты поддержки, жалобы,
баны/муты, личные сообщения, ЧСП, магазин украшений/премиума/монет F,
админ/хелпер-панель.

Стек: Flask + Flask-SocketIO + SQLite (`flare_data/flare.db`), фронтенд —
один SPA на чистом JS (`app.js`), авторизация через Telegram WebApp
`initData`.

Исторически репозиторий прошёл через Xeroox Shop (зимний магазин, заказы,
тикеты) и Xeroox Cleaner (Android-приложение VPN/чистилка Minecraft).
Куски старых продуктов остались в репозитории и частично в `main.py`.
Это **не** части Flare Faceit; не путать и не трогать без явной просьбы.

## Рабочие, активные файлы и папки

### Бэкенд

- `main.py` — **точка входа сервера**.
  - Создаёт Flask + SocketIO, отдаёт `/` (`index.html` с no-store),
    статику через `/<path:filename>` (белый список расширений;
    заблокированы `flare_data`, `.git`, `backups`, `.env`, `__pycache__`,
    `app-android`), `/uploads/*`.
  - Подключает Blueprint из `flare_server.py`, вызывает `init_db()`.
  - Запускает фоновый поток `_bg_loop` (из `flare_server.py`, стартует при
    импорте) и фоновый `_poll_bot` (легаси Telegram-поллинг Xeroox).
  - Содержит много легаси-кода Xeroox Shop/Cleaner (см. ниже). При этом
    `/api/orders` GET/POST делегирует во Flare при `mine`/`X-Test-User` или
    теле `{item, price}` — это нужно сохранять.
- `flare_server.py` — **ядро Flare Faceit** (Blueprint, 91 маршрут):
  авторизация (`_verify_init_data`), `/api/me`, профили/каталог/загрузки,
  рейтинг, матчи/история/ELO, жалобы, баны/муты, проверка читов, тикеты,
  магазин/заказы/промокоды, ЛС/блокировки, админка, ЧСП.
  Здесь же `SCHEMA_SQL`, аддитивные миграции `init_db()`, дефолты `config`,
  фоновые потоки (`_bg_loop`, `_expire_loop`), `CODE_VERSION = "v35"`.
  Данные: `FLARE_DATA_DIR` или `./flare_data` (создаётся при импорте).
  Тестовый вход `X-Test-User` работает **только** при `TEST_MODE=1`.
- `start.py` — запуск для SillyDev (`sillydev.conf`: `PY_FILE = "start.py"`):
  читает `.env`, при необходимости скачивает `cloudflared` (linux-amd64),
  поднимает quick-туннель на `http://localhost:$SERVER_PORT` (дефолт 8371),
  пишет URL в `tunnel_url.txt` и переписывает `WEBAPP_URL` в `.env`, затем
  запускает `main.py`.
- `requirements.txt` — `Flask`, `flask-socketio`, `gunicorn`, `pillow`,
  `python-dotenv`.
- `Dockerfile` — `python:3.11-slim`, `PORT=10000`, `CMD ["python", "main.py"]`.
- `Procfile` — `web: python main.py` (для хостингов, читающих Procfile).
- `sillydev.conf` — конфиг SillyDev (Python 3.13, `PY_FILE = "start.py"`,
  `REQUIREMENTS_FILE = "requirements.txt"`).
- `.env.example` — шаблон окружения (неполный, см. «Окружение»).
- `.gitignore` — исключает `.env`, `flare_data/`, рантайм-json, `cloudflared`,
  `tunnel_url.txt` и т.п.
- `.github/workflows/android-apk.yml` — активный workflow сборки APK для
  `app-android/` (отдельный продукт, не сервер Flare).

### Фронтенд Flare Faceit

- `index.html` — оболочка мини-аппа. Подключает `telegram-web-app.js`,
  шрифты, `faceit.css?v=3439637`, `icons.js?v=13`, `app.js?v=3439637`,
  `patch.css?v=3439637`, `patch.js?v=3439637`.
  Замечено: в разметке два одинаковых `<section id="screen-psettings">` —
  не трогать без задачи.
- `app.js` (~5.9 тыс. строк) — **весь рабочий фронтенд**: экраны, API-вызовы
  на same-origin `/api/*`, кэш пользователя в `localStorage`, `versionGate`
  (сверяет `CLIENT_VERSION = 'v35'` с `/api/version`).
  Панели профиля «Время на Flare», «Пиковый ELO», «Пиковый K/D» рисуются
  здесь (`openTimePanel`, `openPeakEloPanel`, `openKdPanel`) — это источник
  правды. Поддерживается `?demo=1` (см. «Фейки/демо»).
- `faceit.css` — основные стили Flare.
- `patch.css` — небольшие активные оверрайды, подключается последним
  (цвета кнопок, позиция тоста, debug-панель).
- `icons.js` — SVG-иконки Flare.
- `patch.js` — **подключён, но авто-наблюдатель намеренно отключён**
  (пустой IIFE в конце; см. NOTES.md «Конфликт patch.js»). Оставлены только
  `window.__patch.*` и debug-логика, которые никто не вызывает. Это
  легаси этапа 0; не считать источником правды для панелей профиля и не
  удалять без задачи.
- `assets/`:
  - рабочие: `avatar/flare-faceit-avatar.png`, `decorations/*` +
    `decorations.json` (пути `assets/decorations/...`), `faceit/level-*.svg`,
    `maps/*.jpg`, `sides/ct.jpg` и `t.jpg`, `fonts/DejaVuSans*.ttf`
    (используются рендером чеков в `main.py`).
  - `cleaner-avatar.jpg` — только для старого `cleaner.html`.
  - `bot-avatar.jpg`, `avatar/flare-faceit-avatar-512.png`,
    `fonts/Nunito-Bold.ttf` — ссылок в рабочем коде не найдено;
    назначение **неясно**, похоже на остатки (не трогать).
  - Комментарий в `flare_server.py` упоминает `assets/decor/*`, но реальные
    файлы лежат в `assets/decorations/`.

### Тесты и утилиты

- `tests/` — интеграционные sim-скрипты Flare (`sim_*.py`, 16 шт. +
  `common.py`). Работают по HTTP с сервером в `TEST_MODE=1`, пользователь
  задаётся заголовком `X-Test-User`, `API_BASE` по умолчанию
  `http://127.0.0.1:3000`. **Пишут фикстуры напрямую в локальную БД**
  `flare_data/flare.db` и рассчитывают на локальный тестовый сервер/БД,
  не на прод. Часть тестов зависит от порядка/соседних тестов. Список в
  `MANUAL_TEST.md` неполный (там 10 из 16).
- `pre-commit.js` — ручная проверка `node --check` всех JS-файлов. Git-хук
  не установлен (`.git/hooks/pre-commit` отсутствует), в CI не подключён.

### Документация (справочно, местами устарела)

- `README.md` — описание проекта, но устарело: ссылается на несуществующие
  `flare-app.js`, `flare-v2.css`, `flare.css`; называет `bot.py` ботом
  Flare (на деле это бот Xeroox Cleaner); пишет «топ-100», а сервер отдаёт
  топ-50 (уровни 6–10).
- `NOTES.md` — длинный журнал сессий разработки; полезные детали по
  фиксам, но часть утверждений историческая/устаревшая.
- `DESIGN.md`, `PERMISSIONS.md`, `ACCEPTANCE.md`, `MANUAL_TEST.md`,
  `BACKUP.md` — дизайн-система, права, приёмка/ручные сценарии, бэкап БД.
  `MANUAL_TEST.md` местами устарел (например, пишет об отсутствии карт и
  украшений, хотя файлы уже есть).
- `SCHEMA.md` — неполная: в `flare_server.py` есть более новые таблицы и
  колонки (`match_chat`, `queue_cooldowns`, `chsp_entries`,
  `complaint_messages`, `is_test`, `is_bot`, `balance_f`,
  `time_milestones`, `deleted`/`archived_at`, `dm_messages.hidden` и др.).

### Рантайм-данные (создаются при запуске, сейчас отсутствуют)

- `flare_data/` — `flare.db`, `uploads/`, `screens/`, `reports/`
  (в `.gitignore`, не коммитить; бэкапы — см. `BACKUP.md`).
- `orders_store.json`, `notify_queue.json`, `admin_fake.json`,
  `cleaner_used.json` — файлы легаси-кода Xeroox в `main.py`/`bot.py`.
- `tunnel_url.txt`, `cloudflared` — создаёт `start.py`.

## Старое / другое / фейки / мусор — НЕ ТРОГАТЬ

Это не означает «удалить»; наоборот, без явной просьбы не менять и не
удалять:

- `bot.log` — неотслеживаемый git лог старого бота Xeroox Cleaner
  (`@xerooxstor_bot`, polling, встречаются 409 Conflict). Мусорный
  рантайм-лог; не коммитить, не редактировать, не удалять.
- `bot.py` — **старый/отдельный** Telegram-бот Xeroox Cleaner для Termux
  (polling, тарифы STD/PRM, «админ-фейк» бесплатных ключей, отправка
  Shizuku APK, разбан через старый `API_BASE`). Не является ботом Flare,
  несмотря на README. Не запускать одновременно с polling в `main.py` с тем
  же `BOT_TOKEN` (будет 409, как в `bot.log`).
- `cleaner.html` — старая страница-лендинг Xeroox Cleaner (скачивание APK),
  отдаётся статикой по `/cleaner.html`, из Flare-приложения не ссылается.
- `style.css` — старая зимняя тема Xeroox Shop; в `index.html` не
  подключена, к текущему UI Flare отношения не имеет.
- `app-android/` — отдельное Android-приложение Xeroox Cleaner / «NT Clear»
  (WARP VPN, Shizuku, чистка Minecraft, авто-кликер). Сервером не
  используется; собирается workflow `android-apk.yml`.
- `shorts/` — материалы для промо-ролика FlareFaceit (`intro.html`,
  `render.js` со ссылкой на `/tmp/node_modules/playwright-core`, кадры/
  обложки, скриншоты). Сервером не используется; окружение для рендера
  здесь отсутствует. Вспомогательное/старое, не трогать.
- `test-peak-elo.js` — старый разовый jsdom-тест блока Peak ELO (требует
  `jsdom`, он не установлен; в CI не входит; проверяет логику
  отключённого `patch.js`). Не путать с `tests/`.
- `.github/workflows/keepalive.yml` — старый cron-пинг Render-бэкенда
  `https://myshop-o4pl.onrender.com/` каждые 5 минут; текущая конфигурация
  деплоя — SillyDev/`start.py`. Легаси, не трогать.
- **Легаси внутри `main.py`** (файл рабочий, но эти блоки — старый
  Xeroox Shop/Cleaner): Telegram-поллинг/вебхук `/{TOKEN}`, `/set_webhook`,
  `/api/ai/support`, `/api/moderation/unban`, `/api/moderation/bans`,
  `/api/cleaner/activate|inspect|admin/unuse`, `/api/presence`,
  `/api/restore`, `/api/reward`, `/api/orders/<tx>/receipt.png`,
  `/api/orders/status`, `/get_orders`, `/get_tickets`, SocketIO-обработчики
  (`join`, `new_order`, `send_ticket_msg` и т.п.), рендер чеков через PIL,
  `admin_fake`, очередь уведомлений и `orders_store.json`. Не удалять и не
  рефакторить вслепую: `_poll_bot` стартует при запуске, а `/api/orders`
  частично делегирует во Flare.

### Фейковые/демо-данные (намеренные, не считать реальными)

- `?demo=1` в `app.js` (и `?demo=1`/`X-Demo` на сервере) — демо-режим с
  выдуманными `DEMO_PLAYERS`, `DEMO_MATCH`, `DEMO_TICKETS`; без реальной
  авторизации, действия ограничены.
- `TEST_MODE=1` + `X-Test-User` — тестовый обход Telegram-авторизации для
  `tests/`; **никогда не включать на публичном сервере**.
- «Админ-фейк» в легаси-боте (`main.py`/`bot.py`) — бесплатная выдача
  тестовых ключей Cleaner для `ADMIN_ID`, не настоящая оплата.
- URL по умолчанию `https://xeroox0215-ctrl.github.io/myshop/` и
  `https://myshop-o4pl.onrender.com` — старые значения; реальный прод-URL
  берётся из `.env`/туннеля, какой сейчас хостинг — **неясно**.

## Как запускается сервер

### Локально

```bash
pip install -r requirements.txt
cp .env.example .env   # заполнить; для реального Telegram нужен BOT_TOKEN
python main.py
```

- Порт: `PORT`, иначе `SERVER_PORT`, иначе `10000`; слушает `0.0.0.0`
  через `socketio.run(..., allow_unsafe_werkzeug=True)`.
- При старте создаётся `flare_data/` и БД, подключается Blueprint Flare,
  стартуют фоновые потоки (`_bg_loop`, `_poll_bot`).
- `main.py` сразу запускает `_poll_bot` (снимает webhook и делает
  `getUpdates`), даже если `BOT_TOKEN` пустой/неверный — просто будут
  ошибки в логе. С валидным токеном не запускать второй polling-бот с тем
  же токеном.

### Тестовый режим

```bash
TEST_MODE=1 PORT=3000 python3 main.py
TEST_MODE=1 API_BASE=http://127.0.0.1:3000 python3 tests/sim_support.py
```

(аналогично другие `tests/sim_*.py`; см. `MANUAL_TEST.md`). Тесты меняют
локальную `flare_data/flare.db`, поэтому только на локальной/тестовой БД.

### SillyDev (текущий конфиг в репозитории)

- `sillydev.conf`: `PY_FILE = "start.py"`, Python 3.13.
- `start.py`: читает `.env`, скачивает `cloudflared`, поднимает туннель на
  `http://localhost:$SERVER_PORT` (дефолт `8371`), пишет `tunnel_url.txt`,
  обновляет `WEBAPP_URL` в `.env` и запускает `main.py`.
- Нюанс: `start.py` смотрит только `SERVER_PORT` (дефолт 8371), а
  `main.py` — `PORT`, затем `SERVER_PORT`, затем 10000. Если панель не
  задаёт эти переменные согласованно, туннель и сервер могут смотреть на
  разные порты. Задаёт ли их SillyDev — **неясно**, проверять на хостинге,
  не «исправлять» наугад.

### Docker / Procfile

```bash
docker build -t myshop .
docker run -p 10000:10000 --env-file .env myshop
```

`Dockerfile`: Python 3.11, `PORT=10000`, `CMD python main.py` (без
`start.py`/туннеля). `Procfile`: `web: python main.py`.

### Окружение (по коду)

Используются: `BOT_TOKEN` (нужен для проверки Telegram `initData`, легаси-
бота и тестовых сессий), `ADMIN_ID`, `ADMIN_USERNAME`, `DEVELOPER_ID`,
`WEBAPP_URL`, `SECRET_KEY`, `TOKEN_SECRET`, `CLEANER_TOKEN_SECRET`,
`AI_API_URL`, `AI_MODEL`, `OPENAI_API_KEY`, `PUBLIC_API_URL`, `API_BASE`,
`PORT`, `SERVER_PORT`, `FLARE_DATA_DIR`, `TEST_MODE`,
`MAX_ACTIVE_TICKETS`, `SHIZUKU_APK_URL` (легаси-бот).
В `.env.example` нет, в частности, `DEVELOPER_ID`, `FLARE_DATA_DIR`,
`TEST_MODE`, `SERVER_PORT`, `MAX_ACTIVE_TICKETS`.
Пакет `sillydev` опционален (импорт в `try/except`, в requirements его нет);
`python-dotenv` тоже опционален — есть ручной fallback-парсер `.env`.

## Что ещё важно знать / «неясно»

- Источник правды по Flare: `flare_server.py`, `main.py` (только
  сервер/статика/делегирование), `index.html`, `app.js`, `faceit.css`,
  `icons.js`, `assets/` (рабочие подпапки). Документация в `*.md` вторична
  и местами устарела.
- Кэш-бастинг: версии `?v=...` в `index.html` и пара
  `CODE_VERSION`/`CLIENT_VERSION = v35` участвуют в сбросе кэша WebView;
  при правках фронта учитывать.
- Синтаксис `main.py`, `flare_server.py`, `start.py`, `bot.py` и JS-файлов
  проверен без запуска (`ast.parse`/`node --check`) — OK. Сервер и тесты не
  запускались, чтобы не создавать `flare_data/` и не менять БД; текущий
  статус прохождения `tests/` не проверялся.
- `неясно`: используется ли ещё отдельный продукт Xeroox (бот/`app-android`/
  `cleaner.html`) владельцем; реальный прод-хостинг/URL; согласованность
  портов `start.py` и `main.py` на SillyDev; назначение неиспользуемых
  ассетов (`bot-avatar.jpg`, `flare-faceit-avatar-512.png`,
  `Nunito-Bold.ttf`); вызывают ли внешние клиенты легаси-эндпоинты
  `main.py`.
