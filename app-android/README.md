# Xeroox Cleaner (Android)

Приложение в стиле магазина: находит Minecraft (включая несколько клиентов), по кнопке
«Удалить все данные» за пару секунд очищает папки игры. «Прокси» — визуальный переключатель,
IP меняется только через VPN в настройках телефона.

## Что чистится
- `Android/data/com.mojang.minecraftpe` (и папки других клиентов Minecraft)
- `games/com.mojang` (миры старых версий)
- `Android/media`, `Android/obb` этих пакетов

Удаляются миры, настройки и кэш на внешнем хранилище. Внутренние данные игры без root
недоступны. Закрой Minecraft перед очисткой.

## Сборка APK
GitHub Actions собирает APK автоматически (`.github/workflows/android-apk.yml`):
после пуша открой **Actions → build-apk → artifact `xeroox-cleaner-apk`**.
Ещё APK лежит в **Releases** (последний релиз) — ссылка для страницы магазина.

Локально: открыть папку `app-android` в Android Studio и `Build → Build APK`.

## Разрешения
- `MANAGE_EXTERNAL_STORAGE` — «Доступ ко всем файлам» (Android 11+ спрашивает в настройках).
  Для Google Play такое разрешение требует обоснования, поэтому APK ставится вручную.
- `QUERY_ALL_PACKAGES` — чтобы найти несколько установленных Minecraft.
