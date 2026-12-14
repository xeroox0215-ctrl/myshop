# Acceptance Checklist — Flare Faceit

Each module: **Works** / **Partial** / **No** with proof (test name or manual step).

## 1. Restrictions (Bans/Mutes)
| Feature | Status | Proof |
|---|---|---|
| Ban blocks search, matches, complaints, DM | Works | `sim_support`: banned join/complaint/DM -> banned/banned_or_muted |
| Mute blocks complaints, DM | Works | `sim_support`: muted complaint/DM -> banned_or_muted; mute does NOT block match search |
| Tickets & cheat-check chat always allowed | Works | `sim_support`: banned/muted create+reply tickets PASS; cheat endpoints have no ban checks |
| Admin/developer not blocked in service actions | Works | `sim_support`: banned admin complaint+DM PASS (`has_role(role,"admin")` bypass) |
| Durations: 1h/1d/7d/30d/perm; auto-expire; audit_log | Works | `_expire_loop`, `ban_lift`, `audit` |

## 2. Support & Tickets
| Feature | Status | Proof |
|---|---|---|
| Create ticket (helper/developer target) | Works | `sim_support` ticket create PASS incl. banned/muted |
| Error dictionary + toasts | Works | `ERROR_MESSAGES`/`errText` in app.js (33 codes, RU only); `.toast` below topbar, width min(100%-24px,446px) |
| Statuses: open/in_progress/closed | Works | DB enum |
| Take ticket (helper) | Works | `/api/tickets/<id>/take` |
| Reply (player/helper/admin/developer) | Works | `sim_support` replies PASS |
| Reopen window 24h after close | Works | `sim_support`: reply<24h reopens to in_progress; reply>24h -> 409 ticket_closed; UI offers new ticket |
| Notifications to bell | Works | `notify()` calls |
| Max 5 open tickets | Works | `max_open_tickets` config |

## 3. DM & Blocks
| Feature | Status | Proof |
|---|---|---|
| Open DM thread | Works | `sim_support`: banned/muted open -> banned_or_muted; banned admin bypass PASS |
| Send DM | Partial | ban/mute check server-side; send flow not in sim (manual §5) |
| Block user (cannot write to blocker) | Works | `blocks` table |
| Report message | No | endpoint missing |
| Helper hide message + audit_log | No | endpoint missing |

## 4. Complaints, Bans, Archive
| Feature | Status | Proof |
|---|---|---|
| Create complaint (no duplicate pair) | Works | unique check |
| Take/Resolve with reason | Works | `/take`, `/resolve` |
| Notify reporter | Works | `notify()` in resolve |
| Tabs: Complaints / Bans / Archive wired | Works | endpoints exist |
| Click ban → profile + copy ID | No | frontend missing |
| Helper change match result (elo rollback) | No | endpoint missing |

## 5. Cheat Check
| Feature | Status | Proof |
|---|---|---|
| Cannot call player in match | Works | `_process_matches` check |
| Timer 3 min on server | Works | `cheat_check_time` config |
| Player window with Discord field | Partial | frontend `check` screen |
| Helper chat + buttons (ban refuse, ban software, release, +1min) | Partial | only backend endpoints |
| Survive restart | Works | DB-persisted |

## 6. Match Flow
| Feature | Status | Proof |
|---|---|---|
| Queue, confirm 30s, map, side, host | Works | endpoints exist |
| Host reassignment | Works | `_process_matches` |
| Results, auto-transfer to helpers | Works | `helper_transfer_delay` |
| ELO once (elo_log) | Works | `apply_match_elo` |
| Cooldown on no-confirm | Works | `noconfirm_cooldown` |
| Restore screen on app return | Partial | frontend state lost |

## 7. Shop, Orders, Promos, Premium
| Feature | Status | Proof |
|---|---|---|
| Order status flow | Works | pending/paid endpoints |
| Premium with expiry, notifications 3d/onday | Works | `_process_premium` |
| Premium features disabled after expiry | Works | `premium_until=0` set |
| Promo codes (pct, deco, days) with limits | Works | `/api/admin/promo` |

## 8. Rating & Notifications
| Feature | Status | Proof |
|---|---|---|
| Top-100 cached 30-60s | Works | `rating_cache_ttl` |
| Bell only for: match result, ticket reply, order, premium | Partial | ticket_closed/reopen notify added; full audit of notify() types not done |
| Match events only as popups | Partial | `match-found-bar` only |

## 9. Admin Panel
| Feature | Status | Proof |
|---|---|---|
| Orders, tickets, matches, players (search, role, ban, elo, give items) | Works | endpoints exist |
| Promo codes, audit log, config | Works | endpoints exist |

## 10. Data & Deploy
| Feature | Status | Proof |
|---|---|---|
| Disk backup command & restore instructions | No | BACKUP.md placeholder |
| Migrations without data loss | Partial | ALTER TABLE in init_db |
| flare_data survives deploy | Unknown | needs verification |

---

Last verified run (local TEST_MODE server): `sim_support` 22/22 PASS, `sim_match` 35/35 PASS, `sim_perms` 4/4 PASS. `py_compile` + `node --check` OK.
Not verified: real Telegram initData on live hosting, visual check on 360/390 (needs browser preview in foreground), flare_data persistence on bot-hosting deploy.

Next steps: DM report/hide endpoints (module 3), ban click-to-profile + archive result change (module 4), hosting Restart after push.
