# BACKUP.md — Flare Faceit

## Экспорт базы

Команда (на сервере):
```
python3 -c "import sqlite3,shutil; shutil.copy('flare_data/flare.db','flare_data/flare.db.bak')"
```
Или через API (только admin/developer): GET /api/admin/backup — возвращает файл flare.db.

## Восстановление

1. Остановить сервер.
2. Скопировать `flare.db.bak` в `flare_data/flare.db`.
3. Запустить сервер. При старте восстанавливаются незавершённые таймеры.

## Файлы

- База: `flare_data/flare.db`
- Скриншоты: `flare_data/screens/`
- Жалобы: `flare_data/reports/`
- Демки: `flare_data/demos/`

Перед любым переносом сделайте копию папки `flare_data/`.