# SCHEMA.md — Flare Faceit

База: SQLite, файл `flare_data/flare.db` (путь через `FLARE_DATA_DIR`, по умолчанию `./flare_data`).

## users
- telegram_id INTEGER PRIMARY KEY
- short_id INTEGER UNIQUE (внутренний ID, 6 цифр)
- nick TEXT
- avatar TEXT (URL или путь)
- banner TEXT
- role TEXT (player/helper/admin/developer)
- elo INTEGER DEFAULT 1000
- level INTEGER DEFAULT 1
- lang TEXT DEFAULT 'ru'
- theme TEXT DEFAULT 'dark'
- created_at INTEGER
- updated_at INTEGER
- premium_until INTEGER (0 = нет)
- equipped_deco TEXT
- equipped_frame_color TEXT
- equipped_bg TEXT
- lang_pref TEXT
- is_banned INTEGER DEFAULT 0
- is_muted INTEGER DEFAULT 0

## user_stats
- user_id INTEGER PK FK users
- matches INTEGER DEFAULT 0
- wins INTEGER DEFAULT 0
- losses INTEGER DEFAULT 0
- kills INTEGER DEFAULT 0
- deaths INTEGER DEFAULT 0
- calibrated_matches INTEGER DEFAULT 0

## map_stats
- user_id INTEGER, map TEXT, matches INTEGER, wins INTEGER
- PK (user_id, map)

## matches
- id INTEGER PK
- mode TEXT
- status TEXT (searching/found/confirming/mapvote/side/host/code/running/results/helper/finished/cancelled)
- created_at INTEGER
- team1_ids TEXT (json array)
- team2_ids TEXT (json array)
- confirmed_ids TEXT (json)
- map_votes TEXT (json {user_id: map})
- side_votes TEXT (json)
- map TEXT
- side TEXT (КТ/Т for team2)
- host_id INTEGER
- room_code TEXT
- code_at INTEGER
- results_open_at INTEGER
- helper_transfer_at INTEGER
- winner_team INTEGER (1/2)
- elo_applied INTEGER DEFAULT 0
- cancel_reason TEXT
- helper_id INTEGER
- helper_result INTEGER
- helper_comment TEXT
- helper_changed_at INTEGER
- created_by INTEGER

## match_players
- match_id INTEGER, user_id INTEGER PK composite
- team INTEGER (1/2)
- confirmed INTEGER DEFAULT 0
- vote_map TEXT
- vote_side TEXT
- kills INTEGER
- deaths INTEGER
- submitted_result INTEGER (1 win / 0 loss)
- screenshot_path TEXT
- submitted_at INTEGER

## match_events
- id INTEGER PK
- match_id INTEGER
- type TEXT
- payload TEXT (json)
- ts INTEGER

## elo_log
- id INTEGER PK
- match_id INTEGER
- user_id INTEGER
- before_elo INTEGER
- after_elo INTEGER
- delta INTEGER
- reason TEXT
- changed_by INTEGER
- ts INTEGER

## bans
- id INTEGER PK
- user_id INTEGER
- reason TEXT
- duration TEXT (hour/day/7d/30d/permanent)
- expires_at INTEGER (0 = permanent)
- issued_by INTEGER
- status TEXT (active/expired/lifted)
- ts INTEGER

## mutes
- id INTEGER PK
- user_id INTEGER
- reason TEXT
- expires_at INTEGER
- issued_by INTEGER
- ts INTEGER

## tickets
- id INTEGER PK
- user_id INTEGER
- target TEXT (helper/developer)
- category TEXT
- title TEXT
- status TEXT (open/in_progress/closed)
- assigned_to INTEGER
- created_at INTEGER
- updated_at INTEGER
- reopened_until INTEGER
- closed_by INTEGER
- close_reason TEXT

## ticket_messages
- id INTEGER PK
- ticket_id INTEGER
- sender_id INTEGER
- role TEXT
- text TEXT
- attachment TEXT
- ts INTEGER
- hidden INTEGER DEFAULT 0

## ticket_reads
- ticket_id INTEGER, user_id INTEGER, last_read_ts INTEGER
- PK (ticket_id, user_id)

## complaints
- id INTEGER PK
- reporter_id INTEGER
- target_id INTEGER
- match_id INTEGER
- reason TEXT
- comment TEXT
- screenshot TEXT
- status TEXT (active/closed)
- taken_by INTEGER
- resolution TEXT
- resolver_id INTEGER
- ts INTEGER
- resolved_at INTEGER

## cheat_checks
- id INTEGER PK
- helper_id INTEGER
- target_id INTEGER
- discord TEXT
- started_at INTEGER
- expires_at INTEGER
- status TEXT (active/banned_refused/banned_cheat/released/expired)
- resolution TEXT
- ts INTEGER

## dm_threads
- id INTEGER PK
- user_a INTEGER
- user_b INTEGER
- created_at INTEGER
- UNIQUE(user_a, user_b)

## dm_messages
- id INTEGER PK
- thread_id INTEGER
- sender_id INTEGER
- text TEXT
- attachment TEXT
- ts INTEGER
- read INTEGER DEFAULT 0

## blocks
- blocker_id INTEGER, blocked_id INTEGER, ts INTEGER
- PK (blocker_id, blocked_id)

## notifications
- id INTEGER PK
- user_id INTEGER
- type TEXT (match_result/complaint_resolved/ticket_reply/order_done/premium_ending/premium_ended)
- title TEXT
- body TEXT
- data_json TEXT
- clickable INTEGER DEFAULT 1
- read INTEGER DEFAULT 0
- ts INTEGER

## orders
- id INTEGER PK
- user_id INTEGER
- item TEXT
- price_stars INTEGER
- status TEXT (pending/paid/cancelled)
- created_at INTEGER
- paid_at INTEGER
- paid_by INTEGER

## purchases
- id INTEGER PK
- user_id INTEGER
- type TEXT (deco/premium)
- item TEXT
- expires_at INTEGER
- ts INTEGER

## equipped (columns in users) — see users

## promo_codes
- code TEXT PK
- type TEXT (discount/deco/premium_days)
- value TEXT
- limit_total INTEGER
- limit_per_user INTEGER
- expires_at INTEGER
- enabled INTEGER DEFAULT 1
- created_by INTEGER
- ts INTEGER

## promo_uses
- id INTEGER PK
- code TEXT
- user_id INTEGER
- ts INTEGER

## audit_log
- id INTEGER PK
- actor_id INTEGER
- action TEXT
- target_id INTEGER
- old_value TEXT
- new_value TEXT
- ts INTEGER

## config
- key TEXT PK
- value TEXT