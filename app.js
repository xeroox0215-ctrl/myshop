/* ============================================================
   Flare Faceit — фронтенд с нуля
   ============================================================ */

const DEMO = new URLSearchParams(location.search).get('demo') === '1';

const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
const API_BASE = '';
let INIT_DATA = tg ? (tg.initData || '') : '';
function getInitData() {
  if (INIT_DATA) return INIT_DATA;
  if (tg && tg.initData) { INIT_DATA = tg.initData; return INIT_DATA; }
  if (window.__INIT_DATA__) return window.__INIT_DATA__;
  return '';
}
const IS_TEST = new URLSearchParams(location.search).get('test') === '1' || !!localStorage.getItem('flare_test_user');
function getTestUser() {
  return localStorage.getItem('flare_test_user') || new URLSearchParams(location.search).get('testuser') || '';
}

async function api(method, path, body) {
  const opts = { method: method, headers: {}, cache: 'no-store' };
  const _id = getInitData();
  if (_id) opts.headers['X-Telegram-Init-Data'] = _id;
  if (IS_TEST) {
    const tu = getTestUser();
    if (tu) opts.headers['X-Test-User'] = tu;
  }
  const testSession = localStorage.getItem('flare_test_session');
  if (testSession) opts.headers['X-Test-Session'] = testSession;
  if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  // таймаут запроса: без него кнопка «ОТПРАВКА...» может висеть на плохом соединении
  let controller = null, timer = null;
  if (typeof AbortController !== 'undefined') {
    controller = new AbortController();
    opts.signal = controller.signal;
    timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, 15000);
  }
  try {
    const r = await fetch(API_BASE + path, opts);
    let j = null;
    try { j = await r.json(); } catch (e) { j = { ok: false, error: 'bad_json' }; }
    // глобальный кеш: после любого изменяющего запроса тихо обновляем /api/me (без морганий)
    if (method !== 'GET' && r.status < 500 && typeof scheduleSilentMe === 'function') scheduleSilentMe();
    return { status: r.status, body: j };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ---------- данные ----------
const DEMO_PLAYERS = [
  { id: 1, name: 'xeroox',   elo: 1842, level: 10, kd: 1.42, wins: 128, matches: 210, frame: 'Империал', banner: 'neon',   search: true  },
  { id: 2, name: 'kaito',    elo: 1710, level: 9,  kd: 1.21, wins: 96,  matches: 178, frame: 'Дракон',   banner: 'fire',   search: true  },
  { id: 3, name: 'mira',     elo: 1655, level: 9,  kd: 1.18, wins: 84,  matches: 160, frame: 'Феникс',   banner: 'aurora', search: false },
  { id: 4, name: 'denis',    elo: 1580, level: 8,  kd: 1.05, wins: 71,  matches: 150, frame: 'Алмаз',    banner: 'ice',    search: true  },
  { id: 5, name: 'sasha',    elo: 1520, level: 8,  kd: 1.00, wins: 65,  matches: 142, frame: 'Аврора',   banner: 'aurora', search: false },
  { id: 6, name: 'roma',     elo: 1490, level: 7,  kd: 0.98, wins: 60,  matches: 138, frame: 'Неон',     banner: 'neon',   search: true  },
  { id: 7, name: 'lina',     elo: 1430, level: 7,  kd: 0.95, wins: 55,  matches: 130, frame: 'Империал', banner: 'fire',   search: false },
  { id: 8, name: 'vova',     elo: 1390, level: 6,  kd: 0.92, wins: 50,  matches: 125, frame: 'Дракон',   banner: 'ice',    search: true  },
  { id: 9, name: 'anya',     elo: 1350, level: 6,  kd: 0.90, wins: 47,  matches: 120, frame: 'Феникс',   banner: 'aurora', search: false },
  { id: 10,name: 'kirill',   elo: 1310, level: 5,  kd: 0.88, wins: 44,  matches: 118, frame: 'Алмаз',    banner: 'neon',   search: true  }
];

const DEMO_MATCH = {
  mapPool: ['Dust2', 'Mirage', 'Vertigo', 'Inferno'],
  mode: 'Обычная',
  rounds: 24,
  mySide: 'КТ',
  map: 'Mirage',
  score: '13:9',
  eloDelta: +40,
  host: 'xeroox',
  code: 'FLR-7K2P'
};

const DEMO_COMPLAINTS = [
  { id: 1, player: 'kaito',  reason: 'Оскорбления в чате', status: 'Активна' },
  { id: 2, player: 'roma',   reason: 'Подозрение на читы', status: 'На рассмотрении' },
  { id: 3, player: 'vova',   reason: 'Тимкилл',           status: 'Закрыта' }
];

const DEMO_TICKETS = [
  { id: 1, title: 'Не начислился эло', status: 'Ожидает ответа' },
  { id: 2, title: 'Вопрос по промокоду', status: 'Закрыта' }
];

const REAL_USER = {
  name: '—', id: '—', elo: 0, level: 1,
  kd: null, wins: null, matches: null
};

// ---------- состояние ----------
const state = {
  user: DEMO ? { name: 'xeroox', id: '377382', elo: 1842, level: 10, kd: 1.42, wins: 128, matches: 210, frame: 'Империал', banner: 'neon' } : { ...REAL_USER },
  searchCount: DEMO ? 4 : 0,
  notifCount: DEMO ? 2 : 0,
  mode: 'Обычная',
  currentScreen: 'home',
  profileViewId: null,
  prevScreen: 'home',
  _ticketPoll: null
};

// ---------- утилиты ----------
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}
function $(id) { return document.getElementById(id); }
// Текст с числами ELO: оборачивает фрагменты «1200 ELO» / «ELO +25» в переливающийся градиент
function appendTextWithElo(parent, text) {
  text = String(text == null ? '' : text);
  const re = /(\d+\s*→\s*\d+|→\s*[+-]?\d+|[+-]?\d+\s*ELO|ELO\s*[+-]?\d+)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
    const s = el('span', 'elo-gradient', '');
    s.textContent = m[0];
    parent.appendChild(s);
    last = m.index + m[0].length;
  }
  if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
}

function haptic() {
  try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light'); } catch (e) {}
}

// Единый словарь кодов ошибок сервера -> русский текст для тостов.
// Ключи — все error="..." из flare_server.py + алиасы из ТЗ (rate_limited, not_allowed).
const ERROR_MESSAGES = {
  banned_or_muted: 'Действие недоступно: у вас активно ограничение. Для обжалования напишите в поддержку.',
  banned: 'Действие недоступно: у вас активен бан. Для обжалования напишите в поддержку.',
  muted: 'Действие недоступно: у вас активен мут. Для обжалования напишите в поддержку.',
  ticket_closed: 'Заявка закрыта. В течение 24 часов можно написать ещё раз, позже создайте новую заявку.',
  closed: 'Заявка закрыта. В течение 24 часов можно написать ещё раз, позже создайте новую заявку.',
  rate_limit: 'Слишком много действий. Подождите немного и повторите.',
  rate_limited: 'Слишком много действий. Подождите немного и повторите.',
  not_allowed: 'Действие недоступно.',
  forbidden: 'Нет прав для этого действия.',
  auth_required: 'Сессия устарела. Переоткройте приложение.',
  not_found: 'Не найдено.',
  bad_json: 'Ошибка соединения с сервером.',
  bad_state: 'Действие сейчас недоступно.',
  bad_role: 'Некорректная роль.',
  bad_type: 'Неподдерживаемый тип файла.',
  empty: 'Введите текст сообщения.',
  already_in_match: 'Вы уже в матче или очереди.',
  cannot_leave: 'Сейчас нельзя выйти из матча.',
  blocked: 'Этот пользователь заблокирован.',
  player_banned: 'Игрок заблокирован — написать ему нельзя.',
  bad_target: 'Некорректный игрок.',
  cannot_send: 'Нельзя отправить сообщение этому пользователю.',
  cannot_leave: 'Нельзя выйти из матча.',
  duplicate: 'Такая жалоба уже есть.',
  too_many_open: 'Слишком много открытых заявок. Закройте текущие.',
  too_large: 'Файл слишком большой (максимум 10 МБ).',
  no_file: 'Файл не выбран.',
  player_in_match: 'Игрок сейчас в матче.',
  invalid_code: 'Неверный код.',
  expired: 'Срок истёк.',
  limit_reached: 'Лимит попыток исчерпан.',
  user_limit: 'Лимит для вашего аккаунта исчерпан.',
  not_host: 'Вы не организатор матча.',
  invalid_map: 'Такой карты нет в пуле.',
  invalid_lang: 'Такого языка нет.',
  bad_avatar: 'Аватар можно загрузить только файлом или из Telegram.',
  invalid_frame: 'Такой обводки нет.',
  invalid_deco: 'Такого украшения нет.',
  invalid_bg: 'Такого фона нет.',
  anim_too_long: 'Анимация длиннее 10 секунд.',
  chsp_blocked: 'Ваш аккаунт внесён в чёрный список проекта. Доступ ограничен.',
  queue_cooldown: 'Вы не подтвердили прошлый матч. Поиск временно недоступен.',
  too_long: 'Сообщение слишком длинное.',
  invalid_side: 'Такой стороны нет.',
  chsp_cooldown: 'Повторное обжалование доступно позже (кулдаун ЧСП).',
  chsp_no_appeal: 'Обжалование ЧСП для вашего аккаунта недоступно.',
  no_rights: 'У вас нет прав.',
  reason_too_short: 'Причина должна быть не короче 10 символов.',
  bad_punishment: 'Выберите тип наказания.',
  bad_duration: 'Некорректный срок наказания.',
  already_taken: 'Жалобу уже взял другой хелпер.',
  results_not_open: 'Результаты ещё недоступны.',
  invalid_result: 'Выберите итог матча.',
  invalid_kd: 'Укажите K и D целыми числами от 0 до 99.',
  screenshot_required: 'Приложите скриншот таблицы матча.',
  invalid_screenshot: 'Скриншот нужно загрузить файлом.',
  start_locked: 'Матч ещё нельзя начать — подождите немного.',
  demo: 'Демо-режим недоступен.',
  demo_readonly: 'В демо-режиме действия недоступны.',
  test_mode_off: 'Тестовый режим выключен на сервере. Для тестового бота нужен TEST_MODE=1 и перезапуск.',
  premium_required: 'Нужен активный Flare Premium или купленное украшение.',
  reason_required: 'Обязательно укажите причину.'
};
function errText(code) {
  if (!code) return 'Ошибка. Повторите позже.';
  if (typeof code === 'object') code = code.error || code.message || '';
  const s = String(code).trim();
  return ERROR_MESSAGES[s] || (s && /^[a-z_]+$/.test(s) ? 'Ошибка. Повторите позже.' : s);
}
function showToast(msg, type) {
  const t = $('toast');
  if (!t) return;
  const iconName = type === 'success' ? 'check' : (type === 'error' ? 'close' : '');
  t.innerHTML = (iconName && window.icon ? '<span class="ticon">' + icon(iconName, 17) + '</span>' : '') + '<span></span>';
  t.querySelector('span:last-child').textContent = errText(msg);
  t.className = 'toast show' + (type ? ' ' + type : '');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.classList.remove('show'); }, 3500);
}
function toastError(bodyOrCode, fallback) {
  const code = (bodyOrCode && typeof bodyOrCode === 'object') ? bodyOrCode.error : bodyOrCode;
  showToast(code ? errText(code) : (fallback || 'Ошибка. Повторите позже.'), 'error');
}
// Алиас: по коду ~45 вызовов toast(...). Без него идентификатор резолвился
// в <div id="toast"> через window named access, и вызов падал с TypeError,
// обрывая обработчики после успешного действия (например, снятие бана).
function toast(msg, type) { return showToast(msg, type); }

function levelIcon(level) {
  const lvl = Math.max(1, Math.min(10, level || 1));
  return 'assets/faceit/level-' + lvl + '.svg';
}

// ---------- Telegram init ----------
function initTelegram() {
  if (!tg) return;
  try {
    if (typeof tg.ready === 'function') tg.ready();
    tg.setHeaderColor('#060507');
    tg.setBackgroundColor('#060507');
    tg.expand();
    if (typeof tg.disableVerticalSwipes === 'function') tg.disableVerticalSwipes();
    if (typeof tg.onEvent === 'function') {
      tg.onEvent('viewportChanged', () => {
        // Пересчитать высоту без перерисовки списков — только отступ под меню
        const nav = $('bottom-nav');
        const app = $('app');
        if (nav && app) {
          app.style.paddingBottom = (nav.offsetHeight + 24 + parseInt(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom') || '0')) + 'px';
        }
      });
    }
  } catch (e) {}
  // initData может появиться после ready()
  try { if (!INIT_DATA && tg.initData) { window.__INIT_DATA__ = tg.initData; } } catch (e) {}
}

// ---------- иконки в навигации ----------
function fillNavIcons() {
  $('ni-home').innerHTML = icon('play');
  $('ni-rating').innerHTML = icon('trophy');
  $('ni-dm').innerHTML = icon('chat');
  $('ni-shop').innerHTML = icon('bag');
  $('ni-profile').innerHTML = icon('user');
  $('ni-more').innerHTML = icon('dots');
  $('icon-bell').innerHTML = icon('bell', 18);
}

// ---------- i18n: словарь интерфейса RU↔EN + проход по видимому тексту ----------
const I18N = {
  'Главная': 'Home', 'Рейтинг': 'Rating', 'Чаты': 'Chats', 'Магазин': 'Shop', 'Профиль': 'Profile', 'Ещё': 'More',
  'Поиск матча': 'Match search', 'Ищем игроков…': 'Searching for players…', 'Подберём матч вашего уровня': 'We will find a match at your level',
  'игроков найдено': 'players found', 'ОТМЕНА': 'CANCEL', 'ИГРАТЬ': 'PLAY', 'ВЕРНУТЬСЯ В ПОДБОР': 'RETURN TO SEARCH', 'ВЕРНУТЬСЯ В МАТЧ': 'RETURN TO MATCH',
  'Режим': 'Mode', 'Квалификация': 'Qualification', 'Премьер-лига': 'Premier League', 'СВОДКА': 'SUMMARY', 'В ПОИСКЕ': 'IN QUEUE', 'ЭЛО': 'ELO', 'УРОВЕНЬ': 'LEVEL',
  'Последний матч': 'Last match', 'Матчей пока нет': 'No matches yet', 'Сообщество Flare Faceit': 'Flare Faceit Community',
  'Новости, ивенты, розыгрыши — в нашем Telegram': 'News, events and draws in our Telegram', 'ПЕРЕЙТИ В НАШ ТГК': 'JOIN OUR TELEGRAM',
  'Зал славы': 'Hall of Fame', 'Сообщения': 'Messages', 'Подтверждение': 'Confirmation', 'Матч найден': 'Match found',
  'Подтверди участие': 'Confirm your participation', 'Открыть': 'Open', 'ПОДТВЕРДИТЬ УЧАСТИЕ': 'CONFIRM PARTICIPATION',
  'УЧАСТИЕ ПОДТВЕРЖДЕНО': 'PARTICIPATION CONFIRMED', 'ПОКИНУТЬ МАТЧ': 'LEAVE MATCH', 'ВЫЙТИ ИЗ МАТЧА': 'LEAVE MATCH',
  'Голосование за карту': 'Map vote', 'Выбор стороны': 'Side selection', 'Матч': 'Match', 'Итоги матча': 'Match results',
  'Уведомления': 'Notifications', 'Поддержка': 'Support', 'Настройки': 'Settings', 'Действия': 'Actions',
  'Пожаловаться на игрока': 'Report player', 'Написать в личные сообщения': 'Message', 'НАПИСАТЬ В ЛИЧНЫЕ СООБЩЕНИЯ': 'MESSAGE',
  'Заблокировать': 'Block', 'ЗАБЛОКИРОВАТЬ': 'BLOCK', 'Разблокировать': 'Unblock', 'РАЗБЛОКИРОВАТЬ': 'UNBLOCK',
  'Вызвать на проверку читов': 'Call for cheat check', 'Забанить': 'Ban', 'ЗАБАНИТЬ': 'BAN', 'Замутить': 'Mute', 'ЗАМУТИТЬ': 'MUTE',
  'НАЧАТЬ МАТЧ': 'START MATCH', 'ВСТАВИТЬ КОД': 'ENTER CODE', 'ОТПРАВИТЬ РЕЗУЛЬТАТ': 'SUBMIT RESULT', 'ОТПРАВИТЬ': 'SEND',
  'НАЗАД': 'BACK', 'ВЫБРАТЬ': 'SELECT', 'ВЫБРАНО': 'SELECTED', 'КУПИТЬ': 'BUY', 'НАДЕТЬ': 'EQUIP', 'СНЯТЬ': 'REMOVE',
  'АКТИВИРОВАТЬ': 'ACTIVATE', 'Промокод': 'Promo code', 'Язык': 'Language', 'Аватар': 'Avatar', 'Украшение аватара': 'Avatar decoration',
  'Цвет обводки': 'Frame color', 'Фон профиля': 'Profile background', 'Мои заявки': 'My tickets', 'Поддержка 24/7': 'Support 24/7',
  'Чат с оператором': 'Chat with support', 'История матчей': 'Match history', 'Все ваши матчи': 'All your matches', 'О нас': 'About us', 'Правила': 'Rules',
  'Прикрепить файл': 'Attach file', 'Прикрепить скриншот': 'Attach screenshot', 'Файл не выбран': 'No file selected',
  'Команда 1': 'Team 1', 'Команда 2': 'Team 2', 'Ваша команда': 'Your team', 'Чат матча': 'Match chat', 'Проблемы с матчем? Поддержка 24/7': 'Problems with the match? Support 24/7',
  'Карты в пуле': 'Maps in pool', 'Обычная': 'Casual', 'Загрузить аватар': 'Upload avatar', 'Загрузить свой фон': 'Upload background',
  'Ранее активированные': 'Previously activated', 'Нет данных': 'No data', 'Загрузка...': 'Loading...', 'Ошибка соединения': 'Connection error',
  'Выйти в главное меню': 'Go to main menu', 'ВЫЙТИ В ГЛАВНОЕ МЕНЮ': 'GO TO MAIN MENU', 'Вернуться в матч': 'Return to match',
  'Вернуться в главное меню': 'Back to main menu', 'К матчу': 'To match', 'К МАТЧУ': 'TO MATCH', 'Понятно': 'Got it',
  'Подтвердили участие': 'Participation confirmed', 'Матч начался': 'Match started', 'Код сервера': 'Server code',
  'Жалоба': 'Complaint', 'Жалобы': 'Complaints', 'Баны': 'Bans', 'Профиль автора': 'Author profile', 'Профиль обвиняемого': 'Accused profile',
};
const I18N_PATTERNS_EN = [
  [/^Подтвердили (\d+)\/10$/, 'Confirmed $1/10'],
  [/^Итоги подтвердили (\d+)\/10$/, 'Submitted results $1/10'],
  [/^Осталось: (\d+) с$/, 'Left: $1 s'],
  [/^Осталось (\d+) с$/, '$1 s left'],
  [/^Ваше эло: (.+)$/, 'Your ELO: $1'],
  [/^Ожидание подтверждения…$/, 'Waiting for confirmation…'],
  [/^Прикрепить результаты · откроется через (.+)$/, 'Attach results · opens in $1'],
];
const I18N_PATTERNS_RU = I18N_PATTERNS_EN.map(([re, en]) => [new RegExp('^' + en.replace('$1', '(\\d+)').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\\\d\\+', '\\d+') + '$'), null]).filter(x => x[0]);
let _langApplying = false;
function applyLangPass() {
  const lang = (state.user && state.user.lang) || 'ru';
  if (_langApplying) return;
  _langApplying = true;
  const toEn = lang === 'en';
  const dict = toEn ? I18N : Object.fromEntries(Object.entries(I18N).map(([k, v]) => [v, k]));
  // (шаблонные строки обрабатываются внутри tr)
  const tr = (txt) => {
    const t = txt.trim();
    if (dict[t]) return txt.replace(t, dict[t]);
    if (toEn) {
      for (const [re, rep] of I18N_PATTERNS_EN) { if (re.test(t)) return txt.replace(t, t.replace(re, rep)); }
    } else {
      const rev = { 'Confirmed (\\d+)/10': 'Подтвердили $1/10', 'Submitted results (\\d+)/10': 'Итоги подтвердили $1/10', 'Left: (\\d+) s': 'Осталось: $1 с', '(\\d+) s left': 'Осталось $1 с' };
      for (const [enPat, ruRep] of Object.entries(rev)) {
        const re2 = new RegExp('^' + enPat + '$');
        if (re2.test(t)) return txt.replace(t, t.replace(re2, ruRep));
      }
      if (/^Your ELO: (.+)$/.test(t)) return txt.replace(t, t.replace(/^Your ELO: (.+)$/, 'Ваше эло: $1'));
      if (t === 'Waiting for confirmation…') return txt.replace(t, 'Ожидание подтверждения…');
    }
    return txt;
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => {
    const p = n.parentElement;
    if (!p || ['SCRIPT','STYLE','TEXTAREA'].includes(p.tagName) || p.closest('input,textarea')) return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT;
  }});
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(n => { const nv = tr(n.nodeValue); if (nv !== n.nodeValue) n.nodeValue = nv; });
  document.querySelectorAll('[placeholder]').forEach(elm => {
    const ph = elm.getAttribute('placeholder');
    if (ph && dict[ph]) elm.setAttribute('placeholder', dict[ph]);
  });
  _langApplying = false;
}
let _langTimer = null;
function startLangObserver() {
  const obs = new MutationObserver(() => {
    if (_langApplying) return;
    clearTimeout(_langTimer);
    _langTimer = setTimeout(applyLangPass, 120);
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
}

// ---------- роутер ----------
const FULLSCREEN = new Set(['search','matchfound','mapvote','side','match','results','check','verdict','matchadmin','chsp']);
function showScreen(name) {
  // Игрок в ЧСП: единственная возможная навигация — экран ЧСП и своя заявка обжалования
  if (state.chsp && state.chsp.active && !['chsp','ticket'].includes(name)) name = 'chsp';
  state.prevScreen = state.currentScreen;
  if (name !== 'ticket' && state._ticketPoll) { clearInterval(state._ticketPoll); state._ticketPoll = null; }
  if (name !== 'dmchat' && state._dmPoll) { clearInterval(state._dmPoll); state._dmPoll = null; }
  if (name !== 'check' && state._cheatTimer) { clearInterval(state._cheatTimer); state._cheatTimer = null; }
  if (name !== 'check' && state._cheatPoll) { clearInterval(state._cheatPoll); state._cheatPoll = null; }
  if (!['matchfound','mapvote','side','match'].includes(name) && typeof _stagePoll !== 'undefined' && _stagePoll) { clearInterval(_stagePoll); _stagePoll = null; }
  if (name !== 'matchadmin' && state._matchAdminPoll) { clearInterval(state._matchAdminPoll); state._matchAdminPoll = null; }
  if (!['matchfound','mapvote','side','match'].includes(name) && state._mcPoll) { clearInterval(state._mcPoll); state._mcPoll = null; }
  if (name !== 'complaint' && state._cpPoll) { clearInterval(state._cpPoll); state._cpPoll = null; }
  if (['matchfound','mapvote','side','match','matchadmin'].includes(name) && typeof hideMatchFoundBar === 'function') hideMatchFoundBar();
  if (name !== 'profile' && name !== 'psettings') state.profileViewId = null;
  if (name !== 'helper') state.helperMatchId = null;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const scr = $('screen-' + name);
  if (scr) scr.classList.add('active');
  const nav = $('bottom-nav');
  if (FULLSCREEN.has(name)) nav.style.display = 'none'; else nav.style.display = '';
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.nav === name));
  state.currentScreen = name;
  if (name !== 'search' && _matchPoll) { clearInterval(_matchPoll); _matchPoll = null; }
  if (name !== 'search' && typeof _searchTick !== 'undefined' && _searchTick) { clearInterval(_searchTick); _searchTick = null; }
  // topbar скрыт на полноэкранных
  $('topbar').style.display = FULLSCREEN.has(name) ? 'none' : '';
  haptic();
  // рендер
  renderScreen(name);
  injectCloseX(name);
}

// Крестик X: на всех панелях/модалках, где его ещё нет (полноэкранные экраны матча,
// чат, профиль, тикеты и т.д.). Существующие кнопки «Закрыть» не дублируются.
const CLOSE_X_TARGETS = { search:'leave', matchfound:'home', mapvote:'home', side:'home', match:'home', results:'home', check:'home', verdict:'home', matchadmin:'admin', helper:'more', admin:'more', dmchat:'dm', dm:'home', profile:'home', psettings:'profile', support:'home', ticket:'home', notif:'home' };
function injectCloseX(name) {
  const target = CLOSE_X_TARGETS[name];
  if (!target) return;
  const root = $('screen-' + name);
  if (!root) return;
  const add = () => {
    if (state.currentScreen !== name) return;
    if (root.querySelector('.screen-close-x') || root.querySelector('button[aria-label="Закрыть"]')) return;
    const btn = el('button', 'screen-close-x', icon('close', 18));
    btn.setAttribute('aria-label', 'Закрыть');
    btn.addEventListener('click', async () => {
      if (target === 'leave') {
        if (!DEMO) { try { await api('POST', '/api/match/leave', {}); } catch(e){} }
        state.currentMatchId = null; state.myMatch = null;
        showScreen('home');
      } else showScreen(target);
    });
    root.insertBefore(btn, root.firstChild);
  };
  add();
  setTimeout(add, 200);
  setTimeout(add, 700);
  if (state._closeObs) { state._closeObs.disconnect(); state._closeObs = null; }
  if (typeof MutationObserver !== 'undefined') {
    state._closeObs = new MutationObserver(() => add());
    state._closeObs.observe(root, { childList: true });
  }
}

function renderScreen(name) {
  const fn = SCREEN_RENDERERS[name];
  if (fn) fn();
}

const SCREEN_RENDERERS = {};

// ---------- баннер-хелпер ----------
function banner(opts) {
  // opts: {icon, title, sub, right, primary, danger, onClick}
  const b = document.createElement('div');
  b.className = 'banner' + (opts.primary ? ' primary' : '') + (opts.danger ? ' danger' : '');
  b.innerHTML =
    '<div class="tile">' + (opts.icon || '') + '</div>' +
    '<div class="body"><div class="title">' + (opts.title || '') + '</div>' +
    (opts.sub ? '<div class="sub">' + opts.sub + '</div>' : '') + '</div>' +
    (opts.right ? '<div class="right">' + opts.right + '</div>' : '') +
    '<div class="chev">' + icon('chevron-right', 18) + '</div>';
  if (opts.onClick) b.addEventListener('click', opts.onClick);
  if (opts.noChevron) { const c = b.querySelector('.chev'); if (c) c.remove(); }
  return b;
}

// ---------- topbar ----------
function isCalibrated() {
  const c = state.user && state.user.statsCalibrated;
  // неизвестно (null/undefined) или <10 — калибровка не пройдена
  return !(c === false || c === null || c === undefined || (typeof c === 'number' && c < 10));
}
function calibDone() {
  const c = state.user && state.user.statsCalibrated;
  return typeof c === 'number' ? Math.max(0, Math.min(10, c)) : 0;
}
function updateTopbar() {
  const u = state.user;
  $('tb-name').textContent = u.name || '—';
  $('tb-sub').textContent = 'ID ' + (u.id || '—');
  const lvSlot = $('tb-level-slot');
  if (lvSlot) {
    lvSlot.innerHTML = '';
    if (isCalibrated()) {
      const li = el('img',''); li.src = levelIcon(u.level || 1); li.alt = ''; li.style.cssText = 'width:24px;height:24px'; lvSlot.appendChild(li);
      const tb = $('tb-elo'); tb.textContent = (u.elo || 0) + ' ELO'; tb.style.cssText = ''; tb.classList.add('elo-gradient');
    } else {
      const lk = el('span',''); lk.innerHTML = icon('lock',20); lk.style.cssText = 'display:inline-flex;color:var(--muted)'; lvSlot.appendChild(lk);
      const tb = $('tb-elo'); tb.textContent = 'КАЛИБР. ' + calibDone() + '/10'; tb.style.cssText = 'font-size:11px;font-weight:800;letter-spacing:.08em;color:var(--muted);max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'; tb.classList.remove('elo-gradient');
    }
  }
  const avSlot = $('tb-avatar-slot');
  if (avSlot) {
    const avKey = [u.avatar || '', u.equipped_frame_color || '', u.equipped_deco || ''].join('|');
    if (avSlot.dataset.avKey !== avKey) { avSlot.dataset.avKey = avKey; avSlot.innerHTML = ''; avSlot.appendChild(PlayerAvatar(u, 60)); }
  }
  const tb = $('topbar');
  if (tb) {
    // пересобираем фон только когда он реально изменился — иначе видео-баннер сбрасывается каждый опрос (фликер)
    const bgKey = u.equipped_bg || '';
    if (tb.dataset.bgKey !== bgKey) {
      tb.dataset.bgKey = bgKey;
      tb.querySelectorAll('.card-bg-video').forEach(v => v.remove()); tb.classList.remove('bgpreset-neon','bgpreset-fire','bgpreset-aurora','bgpreset-ice'); tb.style.backgroundImage = ''; applyPlayerBg(tb, bgKey);
    }
    // баланс — широкая прозрачная стеклянная пилюля
    if (u.balanceF !== undefined) {
      let bal = document.getElementById('tb-balance');
      if (!bal) {
        const b = el('div','tb-bal-pill'); b.id = 'tb-balance';
        b.innerHTML = '<span class="f-coin">F</span><span class="tb-bal-val" data-balance-f></span>';
        const actions = document.querySelector('#topbar .actions');
        if (actions) actions.prepend(b);
        bal = b;
      } else if (!bal.classList.contains('tb-bal-pill')) {
        bal.className = 'tb-bal-pill';
        bal.style.cssText = '';
        bal.innerHTML = '<span class="f-coin">F</span><span class="tb-bal-val" data-balance-f></span>';
      }
      document.querySelectorAll('[data-balance-f]').forEach(n => { n.textContent = u.balanceF || 0; });
    }
  }
  const badge = $('tb-bell-badge');
  if (badge) {
    badge.textContent = state.notifCount;
    badge.style.display = state.notifCount > 0 ? 'flex' : 'none';
  }
  const bellBtn = $('tb-bell');
  if (bellBtn) bellBtn.classList.toggle('has-notif', (state.notifCount || 0) > 0);
}

// Тихое обновление кеша: /api/me без тостов и перерисовки экрана; обновляет только числа (баланс и т.п.)
let _silentMeTimer = null;
function scheduleSilentMe() { if (_silentMeTimer) clearTimeout(_silentMeTimer); _silentMeTimer = setTimeout(silentRefreshMe, 900); }
function meSigOf(body) {
  return JSON.stringify({ ban: body.active_ban, mute: body.active_mute, cheat: body.active_cheat ? body.active_cheat.id : null, role: body.role, mm: body.my_match, chsp: body.chsp ? body.chsp.active : false, notif: body.notif_count });
}
function restrictionSheet(kind, info) {
  const isBan = kind === 'ban';
  const until = info.expires_at ? ('до ' + new Date(info.expires_at * 1000).toLocaleString('ru-RU')) : (isBan ? 'навсегда' : 'постоянно');
  return showSheet({ title: isBan ? 'Вам выдан бан' : 'Вам выдан мут', text: 'Причина: ' + (info.reason || '—') + '\nСрок: ' + until + '\nОбжалование — в поддержке.', confirmLabel: 'Понятно', cancelLabel: null, danger: true, onConfirm: (c2) => { c2(); } });
}
async function silentRefreshMe() {
  if (DEMO) return;
  try {
    const { status, body } = await api('GET', '/api/me');
    if (status === 200 && body.ok) {
      const u = body.user;
      const prevBan = state.activeBan, prevMute = state.activeMute;
      Object.assign(state.user, Object.assign({
        name: u.nick, avatar: u.avatar,
        equipped_deco: u.equipped_deco || '', equipped_frame_color: u.equipped_frame_color || '', equipped_bg: u.equipped_bg || '',
        premiumUntil: u.premium_until, balanceF: u.balance_f || 0, ratingRank: u.rating_rank || null,
        statsCalibrated: u.stats ? u.stats.calibrated : null, peakElo: u.peak_elo || null, peakKd: u.peak_kd || null, playDays: u.play_days || null, playHours: u.play_hours || null, lastMatchKills: u.last_match_kills != null ? u.last_match_kills : null, lastMatchDeaths: u.last_match_deaths != null ? u.last_match_deaths : null, online: u.online || null
      }, mergeUserData(u)));
      state.searchCount = body.search_count || 0; state.notifCount = body.notif_count || 0;
      state.activeBan = body.active_ban || null; state.activeMute = body.active_mute || null; state.activeCheat = body.active_cheat || null;
      state.chsp = body.chsp || null;
      state.role = body.role || state.role;
      state.myMatch = body.my_match || null;
      state.isDeveloper = body.is_developer === true;
      state._meSig = meSigOf(body);
      mergeFromMe(u);
      maybeShowCalibrationDone();
      updateTopbar();
      document.querySelectorAll('[data-balance-f]').forEach(elm => { elm.textContent = state.user.balanceF || 0; });
      const banStarted = body.active_ban && !prevBan;
      const muteStarted = body.active_mute && !prevMute;
      const banEnded = !body.active_ban && !!prevBan;
      const muteEnded = !body.active_mute && !!prevMute;
      if (banStarted) restrictionSheet('ban', body.active_ban);
      else if (muteStarted) restrictionSheet('mute', body.active_mute);
      if (banStarted || muteStarted || banEnded || muteEnded) {
        const skipScreens = ['search','matchfound','mapvote','side','match','ticket','complaint','dmchat','chsp','check'];
        if (!skipScreens.includes(state.currentScreen) && SCREEN_RENDERERS[state.currentScreen]) {
          const sv = captureViewState();
          await SCREEN_RENDERERS[state.currentScreen]();
          restoreViewState(sv);
        }
      }
    }
  } catch (e) {}
}
function updateSummaryDom() {
  try {
    const su = state.user || {};
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('sum-elo-val', String(su.elo || 0));
    set('sum-search-val', String(state.searchCount || 0));
    set('sum-online-val', String((su.online != null ? su.online : 0) + (DEMO ? 12 : 0)));
    const calibrating = !isCalibrated();
    const done = calibDone();
    const lv = Math.min(10, Math.max(1, su.level || 1));
    const thr = [0, 500, 700, 900, 1100, 1300, 1500, 1700, 1900, 2100];
    const elo = su.elo || 0;
    let pct = 0;
    if (calibrating) pct = Math.min(100, done * 10);
    else if (lv >= 10) pct = 100;
    else {
      const lo = thr[lv-1] != null ? thr[lv-1] : 0, hi = thr[lv] != null ? thr[lv] : lo + 200;
      pct = Math.max(0, Math.min(100, Math.round((elo - lo) / Math.max(hi - lo, 1) * 100)));
    }
    const lvl = document.getElementById('sum-level');
    if (lvl) {
      const mode = calibrating ? 'lock' : 'level';
      if (lvl.dataset.mode !== mode) {
        lvl.dataset.mode = mode;
        lvl.innerHTML = '<div class="fx-level-ring" id="sum-level-ring"><div class="fx-level-ring-core" id="sum-level-core"></div></div>';
      }
      const ring = document.getElementById('sum-level-ring');
      if (ring) ring.style.setProperty('--p', pct + '%');
      const core = document.getElementById('sum-level-core');
      if (core) {
        if (calibrating) {
          if (core.dataset.k !== 'lock') { core.dataset.k = 'lock'; core.innerHTML = '<span class="fx-level-lock">' + icon('lock',24) + '<b>' + done + '/10</b></span>'; }
          else { const b = core.querySelector('b'); if (b) b.textContent = done + '/10'; }
        } else {
          if (core.dataset.k !== 'level') { core.dataset.k = 'level'; core.innerHTML = '<img class="fx-level-img" id="sum-level-img" alt="">'; }
          const img = document.getElementById('sum-level-img');
          if (img) { const want = levelIcon(lv); if (img.getAttribute('src') && img.getAttribute('src') !== want) img.dataset.mismatch = '1'; if (img.getAttribute('src') !== want) img.src = want; }
        }
      }
    }
    if (calibrating) set('sum-sub', 'Игр до калибровки: ' + (10 - done));
    else if (lv < 10) set('sum-sub', pct + '% до уровня ' + (lv + 1));
    else set('sum-sub', 'Максимальный уровень');
  } catch (e) {}
}
function saveUserSnapshot() {
  try { localStorage.setItem('flare_user_cache', JSON.stringify({ u: state.user, ts: Date.now() })); } catch (e) {}
}
function restoreUserSnapshot() {
  if (DEMO) return;
  try {
    const raw = localStorage.getItem('flare_user_cache');
    if (!raw) return;
    const snap = JSON.parse(raw);
    if (snap && snap.u && snap.u.name && snap.u.name !== '—') {
      state.user = Object.assign({}, REAL_USER, snap.u);
      updateTopbar();
    }
  } catch (e) {}
}
function mergeFromMe(u) {
  const prevElo = state.user.elo, prevCal = state.user.statsCalibrated;
  Object.assign(state.user, Object.assign({
    name: u.nick, avatar: u.avatar,
    equipped_deco: u.equipped_deco || '', equipped_frame_color: u.equipped_frame_color || '', equipped_bg: u.equipped_bg || '',
    premiumUntil: u.premium_until, balanceF: u.balance_f || 0, ratingRank: u.rating_rank || null,
    statsCalibrated: u.stats ? u.stats.calibrated : null, peakElo: u.peak_elo || null, peakKd: u.peak_kd || null, playDays: u.play_days || null, playHours: u.play_hours || null, lastMatchKills: u.last_match_kills != null ? u.last_match_kills : null, lastMatchDeaths: u.last_match_deaths != null ? u.last_match_deaths : null, online: u.online || null
  }, mergeUserData(u)));
  updateTopbar();
  document.querySelectorAll('[data-balance-f]').forEach(elm => { elm.textContent = state.user.balanceF || 0; });
  updateSummaryDom();
  saveUserSnapshot();
  const changed = prevElo !== state.user.elo || prevCal !== state.user.statsCalibrated;
  if (changed && !document.hidden) {
    const safe = { home: 1, rating: 1, shop: 1, profile: 1, more: 1, notif: 1 };
    if (safe[state.currentScreen] && SCREEN_RENDERERS[state.currentScreen]) {
      clearTimeout(state._dataRerender);
      state._dataRerender = setTimeout(() => { try { renderScreen(state.currentScreen); } catch (e) {} }, 300);
    }
  }
}
function mergeUserData(u) {
  // защита от глитчей: не даём обнулить эло/уровень, если приходящий байт битый
  const prev = state.user || {};
  const elo = (u.elo || 0) > 0 ? u.elo : (prev.elo || 0);
  const level = (u.level || 0) > 0 ? u.level : (prev.level || 1);
  return { elo: elo, level: level };
}

// ---------- универсальные модальные окна ----------
function showSheet(opts) {
  const old = $('app-sheet'); if (old) old.remove();
  const wrap = el('div', ''); wrap.id = 'app-sheet';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:400;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.62)';
  const card = el('div', 'glass app-sheet-card', '');
  const head = el('div', 'app-sheet-head');
  const ttl = el('div', 'app-sheet-title', opts.title || '');
  const x = el('button', 'screen-close-x static-x', icon('close', 18)); x.setAttribute('aria-label', 'Закрыть');
  x.addEventListener('click', () => wrap.remove());
  head.appendChild(ttl); head.appendChild(x);
  card.appendChild(head);
  if (opts.text) {
    const tx = el('div', 'app-sheet-text', '');
    tx.textContent = opts.text;
    card.appendChild(tx);
  }
  if (opts.bodyEl) card.appendChild(opts.bodyEl);
  const row = el('div', 'app-sheet-actions');
  if (opts.cancelLabel !== null) {
    const cb = el('button', 'btn glass', opts.cancelLabel || 'ОТМЕНА');
    cb.style.flex = '1';
    cb.addEventListener('click', () => wrap.remove());
    row.appendChild(cb);
  }
  if (opts.confirmLabel) {
    const ok = el('button', 'btn ' + (opts.danger ? 'danger' : 'primary'), opts.confirmLabel);
    ok.style.flex = '1';
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      try { await opts.onConfirm(() => wrap.remove(), ok); } catch (e) { ok.disabled = false; }
    });
    row.appendChild(ok);
  }
  if (row.childNodes.length) card.appendChild(row);
  wrap.appendChild(card);
  wrap.addEventListener('click', (e) => { if (e.target === wrap && !opts.modal) wrap.remove(); });
  document.body.appendChild(wrap);
  return wrap;
}
function formSheet(opts) {
  const body = el('div', ''); body.style.cssText = 'display:flex;flex-direction:column;gap:8px';
  const refs = {};
  (opts.fields || []).forEach(f => {
    if (f.label) { const lb = el('div', 'form-lbl', ''); lb.textContent = f.label; body.appendChild(lb); }
    const inp = f.multiline ? el('textarea', 'input', '') : el('input', 'input', '');
    inp.placeholder = f.placeholder || '';
    if (f.multiline) inp.style.cssText = 'min-height:64px;resize:none';
    if (f.value) inp.value = f.value;
    refs[f.key] = inp;
    body.appendChild(inp);
  });
  if (opts.extraEl) body.appendChild(opts.extraEl);
  let armed = false;
  showSheet({ title: opts.title, bodyEl: body, confirmLabel: opts.confirmLabel || 'ОТПРАВИТЬ', danger: opts.danger, cancelLabel: opts.cancelLabel, onConfirm: async (close, okBtn) => {
    if (opts.armConfirm && !armed) {
      armed = true; okBtn.textContent = 'ВЫ УВЕРЕНЫ?';
      setTimeout(() => { armed = false; okBtn.textContent = opts.confirmLabel || 'ОТПРАВИТЬ'; }, 5000);
      throw new Error('arm');
    }
    const vals = {};
    Object.keys(refs).forEach(k => { vals[k] = refs[k].value; });
    if (opts.chips && opts.chips.get) vals._chip = opts.chips.get();
    await opts.onSubmit(vals);
    close();
  }});
}
function chipRow(options, initial) {
  const row = el('div', 'row', '');
  let cur = initial;
  const btns = {};
  options.forEach(([v, label]) => {
    const b = el('button', 'btn ' + (v === cur ? 'primary' : 'glass') + ' inline compact', label.toUpperCase());
    b.style.flex = '1';
    b.addEventListener('click', () => { cur = v; Object.entries(btns).forEach(([k, bb]) => { bb.classList.toggle('primary', k === v); bb.classList.toggle('glass', k !== v); }); });
    btns[v] = b; row.appendChild(b);
  });
  return { el: row, get: () => cur };
}
// ---------- панели сводки профиля ----------
function openPanelSheet(title) {
  // аккордеон: панель строится в контейнер под строкой сводки (inline, без модалки)
  const sheet = el('div','glass fx-panel','');
  const h = el('div','fx-panel-title','');
  h.textContent = title;
  sheet.appendChild(h);
  return sheet;
}
function flameSvg(fillFrac, lit) {
  // fillFrac 0..1 — заполнение огня цветом; lit — полностью выполнен (красный + частицы)
  const id = 'fg' + Math.random().toString(36).slice(2, 8);
  const stopY = Math.round((1 - Math.max(0, Math.min(1, fillFrac))) * 100);
  return '<svg viewBox="0 0 24 28" width="44" height="52" aria-hidden="true">' +
    '<defs><linearGradient id="' + id + '" x1="0" y1="1" x2="0" y2="0">' +
    '<stop offset="' + (lit ? 0 : stopY) + '%" stop-color="#FF4A1A"/>' +
    '<stop offset="' + (lit ? 0 : stopY) + '%" stop-color="#FF7A1A"/>' +
    '<stop offset="' + (lit ? 100 : Math.min(100, stopY + 2)) + '%" stop-color="rgba(255,255,255,.10)"/>' +
    '</linearGradient></defs>' +
    '<path d="M12 1 C8.5 6 4.5 9.5 4.5 15.5 a7.5 7.5 0 0 0 15 0 C19.5 9.5 15.5 6 12 1 Z" fill="url(#' + id + ')" stroke="rgba(255,122,26,' + (lit ? '.85' : '.35') + ')" stroke-width="1"/>' +
    '<path d="M12 12 c-2 2.4-3.4 4-3.4 6.2 a3.4 3.4 0 0 0 6.8 0 C15.4 16 14 14.4 12 12 Z" fill="rgba(255,235,200,' + (lit ? '.95' : (fillFrac > .5 ? '.8' : '.25')) + ')"/>' +
    '</svg>';
}
function patchSetHeader(sheet, text) {
  const h = sheet.children[0];
  if (h) {
    h.className = 'fx-panel-title';
    h.textContent = text;
    h.style.cssText = '';
  }
}

function openTimePanel(mount) {
  try {
    const su = state.user;
    const hours = su.playHours != null ? su.playHours : (su.playDays || 0) * 24;
    const milestones = [24, 42, 62, 72, 82, 100];
    const sheet = mount || openPanelSheet('Время на Фларе');
    while (sheet.children.length > 1) {
      sheet.removeChild(sheet.children[sheet.children.length - 1]);
    }
    patchSetHeader(sheet, 'ВРЕМЯ НА FLARE');

    let nextMilestone = null;
    for (let m = 0; m < milestones.length; m++) {
      if (hours < milestones[m]) { nextMilestone = milestones[m]; break; }
    }
    const doneCount = milestones.filter(function(m) { return hours >= m; }).length;
    const pct = Math.max(0, Math.min(100, (hours / 100) * 100));

    // Hero: крупное число часов + следующая веха
    const hero = el('div','fx-time-hero');
    const bigWrap = el('div','');
    const big = el('div','fx-big-num');
    big.textContent = String(Math.floor(hours));
    const unit = el('div','fx-big-unit');
    unit.textContent = 'ч сыграно на Flare';
    bigWrap.appendChild(big); bigWrap.appendChild(unit);
    hero.appendChild(bigWrap);

    const badge = el('div','fx-next-badge');
    const badgeVal = el('b');
    const badgeLbl = el('span');
    if (nextMilestone != null) {
      badgeVal.textContent = Math.max(0, Math.ceil(nextMilestone - hours)) + ' ч';
      badgeLbl.textContent = 'до вехи ' + nextMilestone + ' ч';
    } else {
      badgeVal.textContent = 'MAX';
      badgeLbl.textContent = 'все вехи пройдены';
    }
    badge.appendChild(badgeVal); badge.appendChild(badgeLbl);
    hero.appendChild(badge);
    sheet.appendChild(hero);

    // Угловая полоса прогресса до 100 часов с метками вех
    const bar = el('div','fx-time-bar');
    const fill = el('div','fx-time-bar-fill');
    fill.style.width = pct + '%';
    bar.appendChild(fill);
    const ticks = el('div','fx-time-ticks');
    milestones.forEach(function(m) {
      const t = el('span');
      t.style.left = Math.min(99.5, m) + '%';
      if (hours >= m) t.classList.add('passed');
      ticks.appendChild(t);
    });
    bar.appendChild(ticks);
    sheet.appendChild(bar);

    // Полоса мини-фактов
    const strip = el('div','fx-stat-strip');
    const daysVal = su.playDays != null ? su.playDays : Math.floor(hours / 24);
    const addMini = function(label, val) {
      const s = el('div','fx-mini-stat');
      const b = el('b'); b.textContent = String(val);
      const l = el('span'); l.textContent = label;
      s.appendChild(b); s.appendChild(l);
      strip.appendChild(s);
    };
    addMini('Дней на Flare', daysVal);
    addMini('Пройдено вех', doneCount + ' / ' + milestones.length);
    addMini('Бонус за вехи', (doneCount * 10) + ' F');
    sheet.appendChild(strip);

    // Сетка вех: ромбы с подписями
    const grid = el('div','fx-milestones');
    milestones.forEach(function(m) {
      const done = hours >= m;
      const isNext = (nextMilestone === m);
      const col = el('div','fx-ms-item' + (done ? ' done' : '') + (isNext ? ' next' : ''));
      const diamond = el('div','fx-diamond' + (done ? ' done' : '') + (isNext ? ' next' : '') + (!done && !isNext ? ' future' : ''));

      const svgNS = 'http://www.w3.org/2000/svg';
      const check = document.createElementNS(svgNS, 'svg');
      check.setAttribute('viewBox','0 0 14 14');
      check.setAttribute('width','11'); check.setAttribute('height','11');
      check.className = 'fx-check';
      const cpath = document.createElementNS(svgNS, 'path');
      cpath.setAttribute('d','M2 7 L4.5 9.5 L9.5 4');
      cpath.setAttribute('fill','none');
      cpath.setAttribute('stroke', done ? '#1a0b00' : 'transparent');
      cpath.setAttribute('stroke-width','2');
      cpath.setAttribute('stroke-linecap','round');
      cpath.setAttribute('stroke-linejoin','round');
      check.appendChild(cpath);
      diamond.appendChild(check);
      col.appendChild(diamond);

      const lbl = el('div','fx-ms-lbl');
      lbl.textContent = m + ' ч';
      col.appendChild(lbl);

      const bonus = el('div','fx-ms-bonus');
      bonus.textContent = done ? '+10 F ✓' : '+10 F';
      col.appendChild(bonus);

      grid.appendChild(col);
    });
    sheet.appendChild(grid);

    const note = el('div','fx-note');
    note.textContent = 'За каждую пройденную веху времени на Flare автоматически начисляется +10 F на баланс.';
    sheet.appendChild(note);
  } catch(e) {
    const sheet = mount || openPanelSheet('Время на Фларе');
    const err = el('div','');
    err.style.cssText = 'color:var(--red);font-size:12px;text-align:center;padding:16px';
    err.textContent = 'Ошибка блока: ' + (e && e.message ? e.message : String(e));
    sheet.appendChild(err);
  }
}
function openPeakEloPanel(mount) {
  try {
    const su = state.user;
    const sheet = mount || openPanelSheet('ПИКОВЫЙ ELO');
    while (sheet.children.length > 1) {
      sheet.removeChild(sheet.children[sheet.children.length - 1]);
    }
    patchSetHeader(sheet, 'ПИКОВЫЙ ELO');

    const loading = el('div','fx-loading','Загружаем историю…');
    sheet.appendChild(loading);

    api('GET', '/api/me/history').then(function(res) {
      if (loading.parentNode === sheet) sheet.removeChild(loading);

      let items = [];
      let error = null;
      if (res.status === 200 && res.body && res.body.ok) {
        items = res.body.items || [];
      } else {
        error = 'HTTP ' + res.status + ': ' + (res.body && res.body.error ? res.body.error : 'unknown');
      }

      const showPanelError = function(msg) {
        const errWrap = el('div','fx-panel-error');
        const msgEl = el('div',''); msgEl.textContent = msg;
        const retryBtn = el('button','btn glass inline compact','ПОВТОРИТЬ');
        retryBtn.addEventListener('click', function() { openPeakEloPanel(sheet); });
        errWrap.appendChild(msgEl); errWrap.appendChild(retryBtn);
        sheet.appendChild(errWrap);
      };
      if (error) { showPanelError('Не удалось загрузить историю'); return; }
      if (!items || items.length < 2) {
        sheet.appendChild(el('div','fx-loading','Недостаточно данных для графика'));
        return;
      }

      const MONTHS_SHORT = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
      const pad2 = function(n) { return (n < 10 ? '0' : '') + n; };
      const fmtShort = function(d) { return d ? (pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1)) : '—'; };
      const fmtFull = function(d) { return d ? (pad2(d.getDate()) + ' ' + MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear()) : '—'; };
      const pluralM = function(n) {
        const a = Math.abs(n) % 100, b = a % 10;
        if (a > 10 && a < 20) return 'матчей';
        if (b === 1) return 'матч';
        if (b >= 2 && b <= 4) return 'матча';
        return 'матчей';
      };
      const signed = function(n) { return (n > 0 ? '+' : (n < 0 ? '−' : '')) + Math.abs(n); };
      const mapFile = function(map) {
        return 'assets/maps/' + String(map || '').toLowerCase().replace(/[^a-z0-9_-]/g, '') + '.jpg';
      };

      // Точки истории: старые -> новые
      const pts = items.map(function(m) {
        return {
          id: m.id,
          ts: m.finished_at || 0,
          date: m.finished_at ? new Date(m.finished_at * 1000) : null,
          map: m.map || '—',
          mode: m.mode || '',
          eloDelta: Number(m.elo_delta) || 0,
          won: m.won,
          kills: (m.kills != null ? m.kills : null),
          deaths: (m.deaths != null ? m.deaths : null),
          afterElo: (typeof m.after_elo === 'number' ? m.after_elo : (m.after_elo != null && m.after_elo !== '' ? Number(m.after_elo) : null))
        };
      }).filter(function(p) { return isFinite(p.eloDelta); })
        .sort(function(a, b) { return (a.ts - b.ts) || ((a.id || 0) - (b.id || 0)); });

      if (pts.length < 2) {
        sheet.appendChild(el('div','fx-loading','Недостаточно данных для графика'));
        return;
      }

      // Восстанавливаем ELO после каждого матча (after_elo из elo_log, иначе от текущего назад)
      const cur = su.elo || 0;
      let running = cur;
      for (let i = pts.length - 1; i >= 0; i--) {
        if (pts[i].afterElo == null || !isFinite(pts[i].afterElo)) pts[i].afterElo = running;
        running = pts[i].afterElo - pts[i].eloDelta;
      }
      pts.forEach(function(p, i) {
        p.eloBefore = (i > 0) ? pts[i - 1].afterElo : (p.afterElo - p.eloDelta);
      });

      const lastIndex = pts.length - 1;
      const allElos = pts.map(function(p) { return p.afterElo; });
      let peakIndex = 0;
      let peakFromPoints = pts[0].afterElo;
      for (let i = 1; i < pts.length; i++) {
        if (pts[i].afterElo > peakFromPoints) { peakFromPoints = pts[i].afterElo; peakIndex = i; }
      }
      const peakElo = Math.max(peakFromPoints, su.peakElo || 0, cur);
      const lost = Math.max(0, peakElo - cur);
      const matchesSincePeak = lastIndex - peakIndex;

      // Первый матч с потерей ELO после пика
      let firstLossIndex = null;
      for (let i = peakIndex + 1; i < pts.length; i++) {
        if ((pts[i].eloDelta || 0) < 0) { firstLossIndex = i; break; }
      }

      // Лучшие серии подъёма и падения (подряд идущие матчи одного знака)
      const bestRun = function(sign) {
        let best = null;
        let curRun = null;
        for (let i = 0; i < pts.length; i++) {
          const d = pts[i].eloDelta || 0;
          const match = sign > 0 ? d > 0 : d < 0;
          if (match) {
            if (!curRun) curRun = { start: i, end: i, sum: 0, count: 0 };
            curRun.end = i; curRun.sum += d; curRun.count++;
            if (!best || Math.abs(curRun.sum) > Math.abs(best.sum)) best = { start: curRun.start, end: curRun.end, sum: curRun.sum, count: curRun.count };
          } else {
            curRun = null;
          }
        }
        return best;
      };
      const bestRise = bestRun(1);
      const bestFall = bestRun(-1);

      // Заголовок: уровень + пик + статус
      const lv = Math.max(1, Math.min(10, su.level || 1));
      const lvlRing = el('div','fx-ico');
      { const li = el('img','fx-ico-img'); li.src = levelIcon(lv); li.alt = ''; lvlRing.appendChild(li); }

      const hero = el('div','fx-elo-hero');
      hero.appendChild(lvlRing);

      const info = el('div','fx-elo-info');
      const kicker = el('div','fx-elo-kicker'); kicker.textContent = 'Максимум за всё время';
      const peakText = el('div','fx-elo-peak elo-gradient'); peakText.textContent = String(peakElo);
      const nowText = el('div','fx-elo-now'); appendTextWithElo(nowText, 'Сейчас ' + cur + ' ELO');
      info.appendChild(kicker); info.appendChild(peakText); info.appendChild(nowText);
      hero.appendChild(info);

      const status = el('div','fx-elo-status' + (lost > 0 ? '' : ' up'));
      const statusB = el('b');
      const statusS = el('span');
      if (lost > 0) {
        appendTextWithElo(statusB, '−' + lost + ' ELO');
        statusS.textContent = 'от пика · ' + matchesSincePeak + ' ' + pluralM(matchesSincePeak);
      } else {
        statusB.textContent = 'НА ПИКЕ';
        statusS.textContent = 'максимум';
      }
      status.appendChild(statusB); status.appendChild(statusS);
      hero.appendChild(status);
      sheet.appendChild(hero);

      // Карточки лучшего подъёма / максимального падения
      const runs = el('div','fx-elo-runs');
      const mkRun = function(kind, run) {
        const isFall = kind === 'fall';
        const btn = el('button','fx-elo-run ' + (isFall ? 'fall' : 'rise'));
        btn.type = 'button';
        const k = el('div','run-k'); k.textContent = isFall ? 'Макс. падение' : 'Лучший подъём';
        const v = el('div','run-v');
        const s = el('div','run-s');
        if (run) {
          v.className = 'run-v elo-gradient';
          v.textContent = signed(run.sum) + ' ELO';
          const p = pts[run.start];
          s.textContent = p.map + ' · ' + run.count + ' ' + pluralM(run.count) + ' · ' + fmtShort(p.date);
          btn.addEventListener('click', function() { selectIndex(run.start); });
          btn.setAttribute('aria-label', (isFall ? 'Показать начало падения: ' : 'Показать начало подъёма: ') + p.map);
        } else {
          v.textContent = '—';
          s.textContent = isFall ? 'Падений не было' : 'Роста не было';
          btn.disabled = true;
          btn.style.opacity = '.55';
        }
        btn.appendChild(k); btn.appendChild(v); btn.appendChild(s);
        return btn;
      };
      runs.appendChild(mkRun('rise', bestRise));
      runs.appendChild(mkRun('fall', bestFall));
      sheet.appendChild(runs);

      // ---------- Интерактивный график ELO ----------
      const NS = 'http://www.w3.org/2000/svg';
      const mkSvg = function(tag, attrs) {
        const node = document.createElementNS(NS, tag);
        if (attrs) Object.keys(attrs).forEach(function(key) { node.setAttribute(key, attrs[key]); });
        return node;
      };
      const W = 320, H = 176, padL = 34, padR = 8, padT = 16, padB = 20;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      const minElo = Math.min.apply(null, allElos);
      const maxChart = Math.max.apply(null, allElos, peakElo);
      const spread = Math.max(40, maxChart - minElo);
      const scaleMin = minElo - spread * 0.14;
      const scaleMax = maxChart + spread * 0.18;
      const scaleRange = (scaleMax - scaleMin) || 100;
      function xFor(i) { return padL + (lastIndex > 0 ? (i / lastIndex) * plotW : plotW / 2); }
      function yFor(elo) { return padT + (1 - (elo - scaleMin) / scaleRange) * plotH; }
      const baseY = padT + plotH;

      const chartWrap = el('div','fx-elo-chart');
      const svg = mkSvg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'fx-elo-svg', role: 'img', 'aria-label': 'График изменения ELO по матчам' });

      // defs: градиент заливки
      const gradId = 'fxEloArea' + Math.random().toString(36).slice(2, 7);
      const defs = mkSvg('defs');
      const grad = mkSvg('linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' });
      grad.appendChild(mkSvg('stop', { offset: '0%', 'stop-color': '#FFB547', 'stop-opacity': '.26' }));
      grad.appendChild(mkSvg('stop', { offset: '100%', 'stop-color': '#FFB547', 'stop-opacity': '0' }));
      defs.appendChild(grad);
      svg.appendChild(defs);

      // горизонтальные линии и подписи ELO
      const midElo = Math.round((minElo + maxChart) / 2);
      [minElo, midElo, maxChart].forEach(function(val, idx) {
        const y = yFor(val);
        svg.appendChild(mkSvg('line', { x1: padL, x2: W - padR, y1: y, y2: y, stroke: 'rgba(255,255,255,.08)', 'stroke-width': '1', 'stroke-dasharray': idx === 1 ? '2 5' : 'none' }));
        const tx = mkSvg('text', { x: padL - 5, y: y + 3, 'text-anchor': 'end', 'font-size': '8', fill: '#8A828E', 'font-family': 'Onest, sans-serif', 'font-weight': '600' });
        tx.textContent = String(Math.round(val));
        svg.appendChild(tx);
      });

      // заливка под линией
      let areaD = '';
      for (let i = 0; i <= lastIndex; i++) {
        areaD += (i === 0 ? 'M' : 'L') + ' ' + xFor(i).toFixed(2) + ' ' + yFor(pts[i].afterElo).toFixed(2) + ' ';
      }
      areaD += 'L ' + xFor(lastIndex).toFixed(2) + ' ' + baseY + ' L ' + xFor(0).toFixed(2) + ' ' + baseY + ' Z';
      svg.appendChild(mkSvg('path', { d: areaD, fill: 'url(#' + gradId + ')', stroke: 'none' }));

      // сегменты: зелёный рост / красный спад
      for (let i = 1; i <= lastIndex; i++) {
        const d = pts[i].eloDelta || 0;
        const color = d > 0 ? '#E0A62F' : (d < 0 ? '#C0464B' : '#6E6673');
        const seg = mkSvg('line', {
          x1: xFor(i - 1).toFixed(2), y1: yFor(pts[i - 1].afterElo).toFixed(2),
          x2: xFor(i).toFixed(2), y2: yFor(pts[i].afterElo).toFixed(2),
          stroke: color, 'stroke-width': '2.4', 'stroke-linecap': 'round', opacity: '.95'
        });
        svg.appendChild(seg);
      }

      // точки матчей
      const dotRadius = pts.length > 44 ? '1.3' : '2';
      pts.forEach(function(p, i) {
        const d = p.eloDelta || 0;
        const color = d > 0 ? '#E0A62F' : (d < 0 ? '#C0464B' : '#8A828E');
        svg.appendChild(mkSvg('circle', {
          cx: xFor(i).toFixed(2), cy: yFor(p.afterElo).toFixed(2), r: dotRadius,
          fill: color, stroke: '#0B0B0F', 'stroke-width': '.7', opacity: '.9'
        }));
      });

      // маркер пика
      const peakX = xFor(peakIndex), peakY = yFor(pts[peakIndex].afterElo);
      svg.appendChild(mkSvg('line', { x1: peakX, x2: peakX, y1: padT, y2: baseY, stroke: 'rgba(255,181,71,.28)', 'stroke-width': '1', 'stroke-dasharray': '3 4' }));
      svg.appendChild(mkSvg('circle', { cx: peakX, cy: peakY, r: '4.2', fill: '#FFB547', stroke: '#0B0B0F', 'stroke-width': '1.6' }));
      const peakLbl = mkSvg('text', {
        x: Math.max(padL + 18, Math.min(W - padR - 18, peakX)),
        y: Math.max(10, peakY - 9),
        'text-anchor': peakX > W - 64 ? 'end' : (peakX < padL + 40 ? 'start' : 'middle'),
        'font-size': '7.5', fill: '#FFB547', 'font-family': 'Unbounded, sans-serif', 'font-weight': '800', 'letter-spacing': '.04em'
      });
      peakLbl.textContent = 'ПИК ' + peakElo;
      svg.appendChild(peakLbl);

      // маркер начала падения от пика
      if (firstLossIndex != null && firstLossIndex !== peakIndex) {
        const fl = pts[firstLossIndex];
        const flX = xFor(firstLossIndex), flY = yFor(fl.afterElo);
        svg.appendChild(mkSvg('line', { x1: flX, x2: flX, y1: padT, y2: baseY, stroke: 'rgba(255,77,90,.5)', 'stroke-width': '1', 'stroke-dasharray': '3 4' }));
        svg.appendChild(mkSvg('circle', { cx: flX, cy: flY, r: '3.8', fill: '#C0464B', stroke: '#0B0B0F', 'stroke-width': '1.4' }));
        const lossLbl = mkSvg('text', {
          x: Math.max(padL, Math.min(W - padR - 2, flX)),
          y: H - 4,
          'text-anchor': flX > W - 76 ? 'end' : (flX < padL + 44 ? 'start' : 'middle'),
          'font-size': '6.8', fill: '#FF6B73', 'font-family': 'Unbounded, sans-serif', 'font-weight': '700', 'letter-spacing': '.04em'
        });
        lossLbl.textContent = 'СТАРТ ПАДЕНИЯ';
        svg.appendChild(lossLbl);
      }

      // динамический слой выделения
      const dyn = mkSvg('g');
      svg.appendChild(dyn);

      // прозрачный слой для касаний/мыши
      const overlay = mkSvg('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent', style: 'cursor:crosshair' });
      overlay.setAttribute('pointer-events', 'all');
      svg.appendChild(overlay);

      // всплывающая подсказка над графиком
      const tip = el('div','fx-elo-tip');
      tip.style.display = 'none';
      chartWrap.appendChild(tip);
      chartWrap.appendChild(svg);
      sheet.appendChild(chartWrap);

      // подписи дат под графиком
      const dateLabels = el('div','fx-chart-dates');
      const firstDate = el('div',''); firstDate.textContent = pts[0].date ? fmtFull(pts[0].date) : '—';
      const lastDate = el('div',''); lastDate.textContent = pts[lastIndex].date ? fmtFull(pts[lastIndex].date) : '—';
      dateLabels.appendChild(firstDate); dateLabels.appendChild(lastDate);
      sheet.appendChild(dateLabels);

      // карточка выбранного матча
      const detail = el('div','fx-elo-detail');
      const mapBox = el('div','fx-elo-map');
      const mapImg = el('img',''); mapImg.alt = ''; mapImg.loading = 'lazy';
      const mapTxt = el('span','fx-elo-map-txt');
      mapBox.appendChild(mapImg); mapBox.appendChild(mapTxt);
      const dMain = el('div','fx-elo-d-main');
      const dTop = el('div','fx-elo-d-top');
      const dMap = el('div','fx-elo-d-map');
      const dDate = el('div','fx-elo-d-date');
      const dTag = el('span','fx-elo-d-tag');
      dTop.appendChild(dMap); dTop.appendChild(dDate); dTop.appendChild(dTag);
      const dSub = el('div','fx-elo-d-sub');
      dMain.appendChild(dTop); dMain.appendChild(dSub);
      const dDelta = el('div','fx-elo-d-delta');
      detail.appendChild(mapBox); detail.appendChild(dMain); detail.appendChild(dDelta);
      sheet.appendChild(detail);

      // шкала от пика до текущего
      const scaleStart = Math.min(minElo, peakElo - 200);
      const scaleSpan = Math.max(1, peakElo - scaleStart);
      const pctCur = Math.max(0, Math.min(100, ((cur - scaleStart) / scaleSpan) * 100));
      const pctLost = Math.max(0, Math.min(100 - pctCur, (lost / scaleSpan) * 100));
      const scaleBox = el('div','fx-scale-box');
      const scaleTitle = el('div','fx-scale-title'); scaleTitle.textContent = 'Шкала от пика';
      const scaleTrack = el('div','fx-scale-track');
      const scaleFill = el('div','fx-scale-fill'); scaleFill.style.flex = '0 0 ' + pctCur + '%';
      scaleTrack.appendChild(scaleFill);
      if (lost > 0) {
        const scaleLost = el('div','fx-scale-lost'); scaleLost.style.flex = '0 0 ' + pctLost + '%';
        scaleTrack.appendChild(scaleLost);
      }
      const scaleRest = el('div','fx-scale-rest'); scaleRest.style.flex = '1';
      scaleTrack.appendChild(scaleRest);
      scaleBox.appendChild(scaleTitle); scaleBox.appendChild(scaleTrack);
      const scaleLabels = el('div','fx-scale-labels');
      const sl1 = el('span',''); appendTextWithElo(sl1, 'Сейчас ' + cur);
      const sl2 = el('span',''); appendTextWithElo(sl2, lost > 0 ? ('Потеряно ' + lost + ' ELO') : 'Без потерь');
      const sl3 = el('span',''); appendTextWithElo(sl3, 'Пик ' + peakElo);
      scaleLabels.appendChild(sl1); scaleLabels.appendChild(sl2); scaleLabels.appendChild(sl3);
      scaleBox.appendChild(scaleLabels);
      scaleBox.addEventListener('click', function() {
        selectIndex(firstLossIndex != null ? firstLossIndex : peakIndex);
      });
      sheet.appendChild(scaleBox);

      // строка «где началось падение» + переход к матчу
      const lossBtn = el('button','fx-elo-loss');
      lossBtn.type = 'button';
      if (firstLossIndex != null) {
        const fl = pts[firstLossIndex];
        const dstr = fl.eloDelta < 0 ? String(fl.eloDelta) : '±0';
        lossBtn.innerHTML = '';
        const line1 = el('div','fx-loss-main');
        appendTextWithElo(line1, 'Падение началось ' + fmtFull(fl.date) + ' · ' + fl.map + ' · ' + dstr + ' ELO');
        const line2 = el('div','fx-loss-sub');
        appendTextWithElo(line2, 'С пика потеряно ' + lost + ' ELO за ' + matchesSincePeak + ' ' + pluralM(matchesSincePeak) + '. Нажмите, чтобы открыть этот матч на графике.');
        lossBtn.appendChild(line1); lossBtn.appendChild(line2);
        lossBtn.addEventListener('click', function() { selectIndex(firstLossIndex); });
      } else {
        lossBtn.classList.add('good');
        const l1 = el('div','fx-loss-main');
        l1.textContent = 'Вы на пике: ELO ещё не падал';
        const l2 = el('div','fx-loss-sub');
        l2.textContent = 'Продолжайте в том же духе — каждый матч обновляет график.';
        lossBtn.appendChild(l1); lossBtn.appendChild(l2);
        lossBtn.disabled = true;
      }
      sheet.appendChild(lossBtn);

      // ---------- выбор матча и обновление деталей ----------
      let selectedIdx = peakIndex;
      let lastMapKey = '';

      function updateDetail(idx) {
        const p = pts[idx];
        const delta = p.eloDelta || 0;
        const peakDiff = Math.max(0, peakElo - p.afterElo);
        dMap.textContent = p.map || '—';
        dDate.textContent = p.date ? fmtFull(p.date) : '';
        dDelta.textContent = signed(delta);
        dDelta.className = 'fx-elo-d-delta elo-gradient ' + (delta > 0 ? 'pos' : (delta < 0 ? 'neg' : 'zero'));

        // тег события
        let tagText = delta > 0 ? 'ПОДЪЁМ' : (delta < 0 ? 'ПАДЕНИЕ' : 'БЕЗ ИЗМЕНЕНИЙ');
        let tagCls = delta > 0 ? 'win' : (delta < 0 ? 'loss' : 'neutral');
        if (idx === peakIndex) { tagText = 'ПИК ELO'; tagCls = 'note'; }
        else if (firstLossIndex === idx) { tagText = 'НАЧАЛО ПАДЕНИЯ'; tagCls = 'loss'; }
        else if (bestRise && idx === bestRise.start) { tagText = 'СТАРТ ПОДЪЁМА'; tagCls = 'win'; }
        else if (bestFall && idx === bestFall.start) { tagText = 'СТАРТ ПАДЕНИЯ'; tagCls = 'loss'; }
        else if (idx === lastIndex) { tagText = 'ПОСЛЕДНИЙ МАТЧ'; tagCls = 'note'; }
        dTag.textContent = tagText;
        dTag.className = 'fx-elo-d-tag ' + tagCls;

        const subParts = ['ELO ' + p.eloBefore + ' → ' + p.afterElo];
        if (peakDiff > 0) subParts.push('−' + peakDiff + ' от пика');
        else if (idx === peakIndex) subParts.push('максимум');
        if (bestRise && idx === bestRise.start) subParts.push('серия ' + bestRise.count + ' ' + pluralM(bestRise.count));
        if (bestFall && idx === bestFall.start) subParts.push('серия ' + bestFall.count + ' ' + pluralM(bestFall.count));
        if (p.kills != null && p.deaths != null) subParts.push('K/D ' + p.kills + '/' + p.deaths);
        if (p.mode) subParts.push(p.mode);
        dSub.innerHTML = ''; appendTextWithElo(dSub, subParts.join(' · '));

        // миниатюра карты
        const mapKey = String(p.map || '').toLowerCase();
        if (mapKey !== lastMapKey) {
          lastMapKey = mapKey;
          mapTxt.textContent = String(p.map || '—').toUpperCase();
          if (p.map && p.map !== '—') {
            mapImg.style.display = '';
            mapImg.src = mapFile(p.map);
            mapImg.onerror = function() { mapImg.style.display = 'none'; };
          } else {
            mapImg.style.display = 'none';
            mapImg.removeAttribute('src');
          }
        }

        // всплывающая подсказка
        tip.innerHTML = '';
        const tTop = el('div','fx-tip-top');
        tTop.textContent = (p.date ? fmtShort(p.date) : '—') + ' · ' + (p.map || '—');
        const tLine = el('div','fx-tip-line');
        const tDelta = el('span','fx-tip-delta ' + (delta >= 0 ? 'pos' : 'neg'));
        appendTextWithElo(tDelta, signed(delta) + ' ELO');
        const tAfter = el('span','fx-tip-after elo-gradient');
        tAfter.textContent = '→ ' + p.afterElo;
        tLine.appendChild(tDelta); tLine.appendChild(tAfter);
        tip.appendChild(tTop); tip.appendChild(tLine);
        if (peakDiff > 0) {
          const tPeak = el('div','fx-tip-peak');
          tPeak.textContent = '−' + peakDiff + ' от пика';
          tip.appendChild(tPeak);
        } else if (idx === peakIndex) {
          const tPeak = el('div','fx-tip-peak good');
          tPeak.textContent = 'ПИК ELO';
          tip.appendChild(tPeak);
        }
        tip.style.display = 'block';
        // позиционируем подсказку над выбранной точкой в пределах карточки
        const wrapW = chartWrap.clientWidth || 320;
        const pointPx = (xFor(idx) / W) * wrapW;
        const tipW = tip.offsetWidth || 120;
        const leftPx = Math.max(4, Math.min(wrapW - tipW - 4, pointPx - tipW / 2));
        tip.style.left = leftPx + 'px';
        tip.style.top = '0px';
      }

      function renderSelection() {
        while (dyn.firstChild) dyn.removeChild(dyn.firstChild);
        const p = pts[selectedIdx];
        const sx = xFor(selectedIdx), sy = yFor(p.afterElo);
        const color = (p.eloDelta || 0) < 0 ? '#C0464B' : '#FFB547';
        dyn.appendChild(mkSvg('line', { x1: sx, x2: sx, y1: padT, y2: baseY, stroke: color, 'stroke-width': '1', 'stroke-dasharray': '4 4', opacity: '.85' }));
        dyn.appendChild(mkSvg('circle', { cx: sx, cy: sy, r: '8', fill: 'none', stroke: color, 'stroke-width': '1.2', opacity: '.4' }));
        dyn.appendChild(mkSvg('circle', { cx: sx, cy: sy, r: '4.6', fill: color, stroke: '#0B0B0F', 'stroke-width': '2' }));
        updateDetail(selectedIdx);
      }

      function selectIndex(idx) {
        idx = Math.max(0, Math.min(lastIndex, idx));
        selectedIdx = idx;
        renderSelection();
      }

      function indexFromClientX(clientX) {
        const rect = svg.getBoundingClientRect();
        if (!rect.width) return selectedIdx;
        const xView = ((clientX - rect.left) / rect.width) * W;
        const frac = Math.max(0, Math.min(1, (xView - padL) / plotW));
        return Math.round(frac * lastIndex);
      }
      function selectFromEvent(e) { selectIndex(indexFromClientX(e.clientX)); }

      overlay.addEventListener('pointerdown', function(e) {
        selectFromEvent(e);
        try { overlay.setPointerCapture(e.pointerId); } catch (err) {}
      });
      overlay.addEventListener('pointermove', function(e) {
        if (e.pointerType === 'mouse' || e.pressure > 0 || e.buttons) selectFromEvent(e);
      });
      overlay.addEventListener('click', selectFromEvent);

      renderSelection();
    }).catch(function(e) {
      if (loading.parentNode === sheet) sheet.removeChild(loading);
      const errWrap = el('div','fx-panel-error');
      const msg = el('div',''); msg.textContent = 'Не удалось загрузить историю';
      const retryBtn = el('button','btn glass inline compact','ПОВТОРИТЬ');
      retryBtn.addEventListener('click', function() { openPeakEloPanel(sheet); });
      errWrap.appendChild(msg); errWrap.appendChild(retryBtn);
      sheet.appendChild(errWrap);
    });
  } catch(e) {
    const sheet = mount || openPanelSheet('ПИКОВЫЙ ELO');
    const err = el('div','');
    err.style.cssText = 'color:var(--red);font-size:12px;text-align:center;padding:16px';
    err.textContent = 'Ошибка блока: ' + (e && e.message ? e.message : String(e));
    sheet.appendChild(err);
  }
}
function kdColor(kd) {
  if (kd < 0.95) return '#8A5A5C';
  if (kd < 1.05) return '#9A7A4E';
  if (kd < 1.15) return '#B58A3E';
  if (kd < 1.25) return '#C99A35';
  if (kd < 1.35) return '#D9A52E';
  return '#E0A62F';
}
function openKdPanel(mount) {
  try {
    const su = state.user;
    const sheet = mount || openPanelSheet('ПИКОВЫЙ K/D');
    while (sheet.children.length > 1) {
      sheet.removeChild(sheet.children[sheet.children.length - 1]);
    }
    patchSetHeader(sheet, 'ПИКОВЫЙ K/D');

    const kd = Math.round((su.peakKd != null ? su.peakKd : 0) * 100) / 100;
    const zones = [
      { label: '0.9', color: '#6B5B58' },
      { label: '1.0', color: '#8C6A4A' },
      { label: '1.1', color: '#A97C36' },
      { label: '1.2', color: '#C08A2E' },
      { label: '1.3', color: '#D79A24' },
      { label: '1.4+', color: '#E0A62F' }
    ];
    const zoneLabels = ['Ниже нормы', 'Норма', 'Хорошо', 'Сильно', 'Топ', 'Легенда'];

    if (kd <= 0 && !su.peakKd) {
      const na = el('div','fx-empty','Пиковый K/D появится после первых матчей');
      sheet.appendChild(na);
      return;
    }

    let idx = zones.findIndex(function(z) { return kd < parseFloat(z.label) + (zones.indexOf(z) === zones.length - 1 ? 1 : 0); });
    idx = Math.max(0, idx);
    const zoneName = zoneLabels[idx] || zoneLabels[zoneLabels.length - 1];
    const zoneColor = zones[idx].color || '#6B5B58';

    // Hero: крупное значение K/D + бейдж зоны
    const hero = el('div','fx-kd-hero');
    const left = el('div','fx-kd-hero-left');
    const kicker = el('div','fx-kicker');
    kicker.textContent = 'Лучший результат';
    const big = el('div','fx-big-num fx-kd-big');
    big.style.color = zoneColor;
    big.textContent = kd.toFixed(2);
    const caption = el('div','fx-kd-cap');
    caption.textContent = 'пиковый K/D за всё время';
    left.appendChild(kicker); left.appendChild(big); left.appendChild(caption);
    hero.appendChild(left);

    const badge = el('div','fx-kd-zone');
    badge.style.borderColor = zoneColor;
    badge.style.color = zoneColor;
    const bVal = el('b'); bVal.textContent = zoneName;
    const bSub = el('span'); bSub.textContent = 'зона K/D';
    badge.appendChild(bVal); badge.appendChild(bSub);
    hero.appendChild(badge);
    sheet.appendChild(hero);

    // Шкала K/D: SVG с цветными зонами и маркером пикового значения
    const kdScaleWrap = el('div','fx-kd-scale');
    const kdSvgNS = 'http://www.w3.org/2000/svg';
    const kdSvg = document.createElementNS(kdSvgNS, 'svg');
    kdSvg.setAttribute('viewBox', '0 0 300 68');
    kdSvg.setAttribute('class', 'fx-kd-svg');
    kdSvg.setAttribute('role', 'img');
    kdSvg.setAttribute('aria-label', 'Шкала K/D: значение ' + kd.toFixed(2));

    const kdZones = [
      { lo: 0.8, hi: 0.9, color: '#6B5B58', label: '0.9' },
      { lo: 0.9, hi: 1.0, color: '#8C6A4A', label: '1.0' },
      { lo: 1.0, hi: 1.1, color: '#A97C36', label: '1.1' },
      { lo: 1.1, hi: 1.2, color: '#C08A2E', label: '1.2' },
      { lo: 1.2, hi: 1.3, color: '#D79A24', label: '1.3' },
      { lo: 1.3, hi: 1.5, color: '#E0A62F', label: '1.4+' }
    ];
    const zoneWidth = 300 / kdZones.length;
    kdZones.forEach(function(z, i) {
      const rect = document.createElementNS(kdSvgNS, 'rect');
      rect.setAttribute('x', (i * zoneWidth + 1).toFixed(2));
      rect.setAttribute('y', '16');
      rect.setAttribute('width', (zoneWidth - 3).toFixed(2));
      rect.setAttribute('height', '14');
      rect.setAttribute('fill', z.color);
      rect.style.opacity = i <= idx ? '.95' : '.24';
      kdSvg.appendChild(rect);

      const lbl = document.createElementNS(kdSvgNS, 'text');
      lbl.setAttribute('x', (i * zoneWidth + zoneWidth / 2).toFixed(2));
      lbl.setAttribute('y', '48');
      lbl.setAttribute('text-anchor', 'middle');
      lbl.setAttribute('class', 'fx-kd-svg-label');
      lbl.textContent = z.label;
      kdSvg.appendChild(lbl);
    });

    const kdPct = Math.max(0, Math.min(100, (kd - 0.8) / (1.5 - 0.8) * 100));
    const kdX = kdPct / 100 * 300;
    const kdMarker = document.createElementNS(kdSvgNS, 'line');
    kdMarker.setAttribute('x1', kdX.toFixed(2)); kdMarker.setAttribute('y1', '4');
    kdMarker.setAttribute('x2', kdX.toFixed(2)); kdMarker.setAttribute('y2', '58');
    kdMarker.setAttribute('stroke', '#FFD27A');
    kdMarker.setAttribute('stroke-width', '1.5');
    kdMarker.setAttribute('stroke-dasharray', '4 4');
    kdSvg.appendChild(kdMarker);

    const kdMarkerDot = document.createElementNS(kdSvgNS, 'circle');
    kdMarkerDot.setAttribute('cx', kdX.toFixed(2)); kdMarkerDot.setAttribute('cy', '12');
    kdMarkerDot.setAttribute('r', '4.5');
    kdMarkerDot.setAttribute('fill', zoneColor);
    kdMarkerDot.setAttribute('stroke', '#0B0B0F');
    kdMarkerDot.setAttribute('stroke-width', '1.5');
    kdSvg.appendChild(kdMarkerDot);

    kdScaleWrap.appendChild(kdSvg);
    sheet.appendChild(kdScaleWrap);

    // Последний матч: K / D и K/D
    const lk = su.lastMatchKills != null ? su.lastMatchKills : null;
    const ld = su.lastMatchDeaths != null ? su.lastMatchDeaths : null;
    let matchKdVal = '—';
    if (lk != null && ld != null && ld > 0) {
      matchKdVal = (lk / ld).toFixed(2);
    } else if (lk != null && ld === 0) {
      // deaths=0 — K/D математически не определён, не показываем фейковое «10.00»
      matchKdVal = '—';
    }

    const lastBox = el('div','fx-kd-last');
    const lastHead = el('div','fx-kd-last-head');
    const lhL = el('span','fx-kicker'); lhL.textContent = 'Последний матч';
    const lhR = el('span','fx-kd-last-kd'); lhR.textContent = 'K/D ' + matchKdVal;
    lastHead.appendChild(lhL); lastHead.appendChild(lhR);
    lastBox.appendChild(lastHead);

    const lastGrid = el('div','fx-kd-last-grid');
    const addFact = function(label, val, cls) {
      const f = el('div','fx-kd-fact ' + (cls || ''));
      const v = el('b'); v.textContent = val;
      const l = el('span'); l.textContent = label;
      f.appendChild(v); f.appendChild(l);
      lastGrid.appendChild(f);
    };
    addFact('Убийств', lk != null ? String(lk) : '—', 'kills');
    addFact('K/D матча', matchKdVal, 'ratio');
    addFact('Смертей', ld != null ? String(ld) : '—', 'deaths');
    lastBox.appendChild(lastGrid);

    if (lk != null || ld != null) {
      const total = Math.max(1, (lk || 0) + (ld || 0));
      const kp = Math.round(((lk || 0) / total) * 100);
      const bars = el('div','fx-kd-bars');
      const bk = el('span','k'); bk.style.width = kp + '%';
      const bd = el('span','d'); bd.style.width = (100 - kp) + '%';
      bars.appendChild(bk); bars.appendChild(bd);
      lastBox.appendChild(bars);
    } else {
      const no = el('div','fx-note'); no.textContent = 'Сыграйте матч, чтобы увидеть разбор последнего боя.';
      lastBox.appendChild(no);
    }
    sheet.appendChild(lastBox);
  } catch(e) {
    const sheet = mount || openPanelSheet('ПИКОВЫЙ K/D');
    const err = el('div','');
    err.style.cssText = 'color:var(--red);font-size:12px;text-align:center;padding:16px';
    err.textContent = 'Ошибка блока: ' + (e && e.message ? e.message : String(e));
    sheet.appendChild(err);
  }
}
// Модалка результата калибровки: спиннер 3с → уровень + эло
function showCalibrationResultModal(finalElo, level) {
  const old = $('calib-modal'); if (old) old.remove();
  const wrap = el('div',''); wrap.id = 'calib-modal';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:320;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.6)';
  const sheet = el('div','glass','');
  sheet.style.cssText = 'width:100%;max-width:380px;padding:24px;display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;border-color:rgba(255,179,71,.5)';
  const t = el('div',''); t.style.cssText = 'font-weight:900;font-size:19px'; t.textContent = 'Вы прошли калибровку!';
  sheet.appendChild(t);
  const spinWrap = el('div',''); spinWrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:10px';
  const spin = el('div',''); spin.style.cssText = 'width:44px;height:44px;border-radius:50%;border:4px solid rgba(255,179,71,.2);border-top-color:var(--amber);animation:calibSpin 1s linear infinite';
  const spinT = el('div',''); spinT.style.cssText = 'font-size:13px;color:var(--muted)'; spinT.textContent = 'Подсчитываем результаты...';
  spinWrap.appendChild(spin); spinWrap.appendChild(spinT);
  sheet.appendChild(spinWrap);
  const resWrap = el('div',''); resWrap.style.cssText = 'display:none;align-items:center;justify-content:center;gap:14px';
  const lvlImg = el('img',''); lvlImg.src = levelIcon(level || 1); lvlImg.style.cssText = 'width:56px;height:56px';
  const eloNum = el('div','elo-gradient'); eloNum.style.cssText = 'font-size:30px;font-variant-numeric:tabular-nums'; eloNum.textContent = String(finalElo || 0);
  const eloLbl = el('div',''); eloLbl.style.cssText = 'font-size:13px;color:var(--muted);font-weight:700'; eloLbl.textContent = 'ELO';
  const eloCol = el('div',''); eloCol.style.cssText = 'display:flex;flex-direction:column;align-items:flex-start'; eloCol.appendChild(eloNum); eloCol.appendChild(eloLbl);
  resWrap.appendChild(lvlImg); resWrap.appendChild(eloCol);
  const thanks = el('div',''); thanks.style.cssText = 'font-size:13px;color:var(--muted);line-height:1.5;display:none'; thanks.textContent = 'Спасибо, что играете на нашем проекте — ваша калибровка закончена!';
  const ok = el('button','btn primary inline','ОТЛИЧНО'); ok.style.cssText = 'display:none'; ok.addEventListener('click', () => wrap.remove());
  sheet.appendChild(resWrap); sheet.appendChild(thanks); sheet.appendChild(ok);
  wrap.appendChild(sheet);
  document.body.appendChild(wrap);
  setTimeout(() => {
    spinWrap.style.display = 'none';
    resWrap.style.display = 'flex'; thanks.style.display = ''; ok.style.display = '';
  }, 3000);
}
function maybeShowCalibrationDone() {
  const prev = state._prevCal;
  const cur = state.user.statsCalibrated;
  state._prevCal = cur;
  if ((prev === false || (typeof prev === 'number' && prev < 10)) && (typeof cur === 'number' && cur >= 10)) {
    showCalibrationResultModal(state.user.elo || 0, state.user.level || 1);
  }
}
async function loadMe() {
  if (DEMO) return;
  try {
    const { status, body } = await api('GET', '/api/me');
    if (status !== 200) { toast('Сервер ' + status + ': ' + (body && body.error ? body.error : 'нет initData?')); return; }
    if (status === 200 && body.ok) {
      const u = body.user;
      state.user = {
        name: u.nick, id: u.short_id, tgId: u.telegram_id, elo: u.elo, level: u.level,
        kd: u.stats ? (u.stats.deaths > 0 ? u.stats.kills / u.stats.deaths : (u.stats.kills > 0 ? null : 0)) : null,
        wins: u.stats ? u.stats.wins : null,
        matches: u.stats ? u.stats.matches : null,
        avatar: u.avatar, banner: u.banner,
        frame: u.equipped_deco, frameColor: u.equipped_frame_color,
        lang: u.lang || 'ru', equipped_deco: u.equipped_deco || '', equipped_frame_color: u.equipped_frame_color || '', equipped_bg: u.equipped_bg || '',
        mapStats: u.map_stats || [],
        premiumUntil: u.premium_until, balanceF: u.balance_f || 0, ratingRank: u.rating_rank || null,
        statsCalibrated: u.stats ? u.stats.calibrated : null, peakElo: u.peak_elo || null, peakKd: u.peak_kd || null, playDays: u.play_days || null, playHours: u.play_hours || null, lastMatchKills: u.last_match_kills != null ? u.last_match_kills : null, lastMatchDeaths: u.last_match_deaths != null ? u.last_match_deaths : null, online: u.online || null
      };
      Object.assign(state.user, mergeUserData(u));
      state.searchCount = body.search_count || 0;
      state.notifCount = body.notif_count || 0;
      state.role = body.role || 'player';
      try { const cfg = await api('GET', '/api/config'); if (cfg.body && cfg.body.ok && cfg.body.config && cfg.body.config.map_pool) state.mapPool = cfg.body.config.map_pool; } catch(e){}
      state.activeBan = body.active_ban || null;
      state.activeMute = body.active_mute || null;
      state.activeCheat = body.active_cheat || null;
      state.chsp = body.chsp || null;
      state.isDeveloper = body.is_developer === true;
      state.myMatch = body.my_match || null;
      state._meSig = meSigOf(body);
      try { const cfg2 = await api('GET', '/api/config'); if (cfg2.body && cfg2.body.ok && cfg2.body.config) state._config = cfg2.body.config; } catch(e){}
      try { const cat2 = await api('GET', '/api/profile/catalog'); if (cat2.body && cat2.body.ok && cat2.body.decos) { window.__DECOR_MAP__ = {}; cat2.body.decos.forEach(d => { if (d.file) { window.__DECOR_MAP__[d.id] = d.file; window.__DECOR_MAP__[d.name] = d.file; } }); state._catalog = cat2.body; } } catch(e){}
      if (state.chsp && state.chsp.active && state.currentScreen !== 'chsp' && state.currentScreen !== 'ticket') showScreen('chsp');
      maybeShowCalibrationDone();
      state.user.is_banned = u.is_banned; state.user.is_muted = u.is_muted;
      { const eb = $('exit-bot-btn'); if (eb && localStorage.getItem('flare_test_session')) eb.textContent = 'Вы вошли как ' + (u.nick || 'бот') + ' — выйти'; }
      updateTopbar();
      saveUserSnapshot();
      state._meFails = 0;
      try { if (!state._verChecked) { state._verChecked = true; versionGate(); } } catch (e) {}
      // re-render current screen
      try { renderScreen(state.currentScreen); } catch (renderErr) { console.warn('render after loadMe failed', renderErr); try { renderScreen(state.currentScreen); } catch (e2) {} }
    }
  } catch (e) {
    console.warn('loadMe failed', e);
    // тихие ретраи: не спамим тостами, данные подтянутся при успехе
    state._meFails = (state._meFails || 0) + 1;
    if (state._meFails <= 6) setTimeout(loadMe, 2000 * state._meFails);
    else toast('Ошибка соединения');
  }
}

// Восстановление состояния матча при возврате в приложение (таймеры живут на сервере, в БД).
async function restoreMatchState() {
  if (DEMO || !state.user.tgId) return;
  try {
    const {body} = await api('GET', '/api/match/state?active=1');
    if (!body || !body.ok || !body.match) return;
    const m = body.match;
    if (m.status !== 'finished' && m.status !== 'cancelled') state.myMatch = { id: m.id, status: m.status, mode: m.mode }; else state.myMatch = null;
    if (m.status === 'searching') {
      if (state.currentScreen === 'home') showScreen('search');
    } else if (m.status === 'found' || m.status === 'confirming') {
      if (state._mfMatchId === m.id && state.currentScreen !== 'matchfound') return;
      state._mfMatchId = m.id;
      if (state.currentScreen === 'matchfound') return;
      const _off = m.server_now ? (m.server_now - Math.floor(Date.now() / 1000)) : 0;
      const left = m.confirm_deadline_at ? Math.max(5, m.confirm_deadline_at - (Math.floor(Date.now() / 1000) + _off)) : 30;
      if (state.currentScreen === 'search') { showScreen('matchfound'); }
      else { showMatchFoundBar(left); }
    }
  } catch(e){}
}


// Снег на canvas: один rAF-цикл на все .snow-canvas, пауза при скрытом экране / reduced-motion / вне viewport
const _snowState = new WeakMap();
let _snowRaf = null;
function startSnow(canvas) {
  if (!canvas) return;
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;
  if (!_snowState.has(canvas)) _snowState.set(canvas, { flakes: [], w: 0, h: 0, visible: true });
  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver((es) => { es.forEach(en => { const st = _snowState.get(canvas); if (st) st.visible = en.isIntersecting; }); }, { threshold: 0.05 });
    io.observe(canvas);
  }
  if (!_snowRaf) {
    const step = () => {
      _snowRaf = requestAnimationFrame(step);
      if (document.hidden) return;
      document.querySelectorAll('canvas.snow-canvas').forEach(cv => {
        const st = _snowState.get(cv);
        if (!st || !st.visible) return;
        const rect = cv.getBoundingClientRect();
        if (!rect.width) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = Math.round(rect.width * dpr), H = Math.round(rect.height * dpr);
        if (cv.width !== W || cv.height !== H) {
          cv.width = W; cv.height = H;
          st.w = W; st.h = H; st.flakes = [];
          const n = 52;
          for (let i = 0; i < n; i++) st.flakes.push({ x: Math.random() * W, y: Math.random() * H, r: (0.8 + Math.random() * 1.8) * dpr, s: (0.35 + Math.random() * 1.1) * dpr, sw: Math.random() * Math.PI * 2 });
        }
        const ctx = cv.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        st.flakes.forEach(f => {
          f.y += f.s; f.sw += 0.01; f.x += Math.sin(f.sw) * 0.4 * dpr;
          if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
          if (f.x > W + 4) f.x = -4; else if (f.x < -4) f.x = W + 4;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
        });
      });
    };
    _snowRaf = requestAnimationFrame(step);
  }
}

// ---------- экран: Главная ----------
SCREEN_RENDERERS.home = function () {
  const root = $('screen-home');
  root.innerHTML = '';
  // баннер сообщества: строгий, без наклонов и canvas-снега (они дёргали прокрутку)
  const slider = el('div', 'glass fx-community', '');
  slider.setAttribute('role', 'button');
  slider.setAttribute('aria-label', 'Перейти в наш Telegram-канал');
  slider.innerHTML =
    '<div class="fx-community-glow" aria-hidden="true"></div>' +
    '<div class="fx-community-inner">' +
    '<div class="fx-eyebrow"><span class="fx-spark"></span> FLARE FACEIT · COMMUNITY</div>' +
    '<div class="fx-community-title">Сообщество Flare Faceit</div>' +
    '<div class="fx-community-sub">Новости, ивенты и розыгрыши — в нашем Telegram</div>' +
    '<div class="fx-community-foot">' +
    '<button class="btn primary inline compact fx-tgc" id="tgc-btn">ПЕРЕЙТИ В НАШ ТГК</button></div></div>';
  const openChannel = () => {
    const url = (state._config && state._config.tg_channel_url) || 'https://t.me/flarefaceit';
    try { if (tg && tg.openTelegramLink) { tg.openTelegramLink(url); return; } } catch(e){}
    window.open(url, '_blank');
  };
  slider.addEventListener('click', openChannel);
  root.appendChild(slider);

  // Режим чипами
  root.appendChild(makeSection('Режим'));
  const chips = el('div', 'chips', '');
  ['Обычная','Квалификация','Премьер-лига'].forEach(m => {
    const c = el('button', 'chip' + (state.mode === m ? ' active' : ''), m);
    c.addEventListener('click', () => { state.mode = m; haptic(); SCREEN_RENDERERS.home(); });
    chips.appendChild(c);
  });
  root.appendChild(chips);

  // СВОДКА: настоящий значок уровня слева, крупные показатели справа
  root.appendChild(makeSection('Сводка'));
  {
    const sum = el('div','glass fx-summary-card','');
    const lvlWrap = el('div','fx-summary-level');
    lvlWrap.id = 'sum-level';
    sum.appendChild(lvlWrap);
    const col = el('div','fx-summary-col');
    const mkRow = (label, val, big, id, pre, post, cls) => {
      const r = el('div','fx-summary-row' + (big ? ' big' : ''));
      const a = el('span','sum-label'); a.textContent = label;
      const valWrap = el('span','fx-summary-val-wrap');
      if (pre) valWrap.appendChild(pre);
      const b = el('span','fx-summary-val' + (cls ? ' ' + cls : ''));
      if (id) b.id = id;
      b.textContent = val;
      valWrap.appendChild(b);
      if (post) valWrap.appendChild(post);
      r.appendChild(a); r.appendChild(valWrap);
      return r;
    };
    const sumSpin = el('span', 'sum-spin'); sumSpin.setAttribute('aria-hidden', 'true');
    const sumF = el('span', 'sum-f-blink', 'F'); sumF.setAttribute('aria-hidden', 'true');
    col.appendChild(mkRow('Эло', state.user.elo || 0, true, 'sum-elo-val', null, null, 'elo-gradient'));
    col.appendChild(mkRow('В поиске', state.searchCount || 0, true, 'sum-search-val', sumSpin));
    col.appendChild(mkRow('Онлайн', (state.user.online != null ? state.user.online : 0) + (DEMO ? 12 : 0), true, 'sum-online-val', null, sumF));
    const sub = el('div','fx-summary-sub');
    sub.id = 'sum-sub';
    col.appendChild(sub);
    sum.appendChild(col);
    root.appendChild(sum);
    updateSummaryDom();
  }

  // Баннер активной проверки читов на главном: тап ведёт в окно проверки
  if (!DEMO && state.activeCheat) {
    const cb = el('div', 'mute-banner', '');
    cb.style.cssText += 'background:linear-gradient(120deg, rgba(255,122,26,.22), rgba(255,122,26,.06));border-color:rgba(255,122,26,.55)';
    const cbIcon = el('div',''); cbIcon.style.cssText = 'flex:0 0 auto;display:flex;color:var(--accent)'; cbIcon.innerHTML = icon('shield',26);
    const cbBody = el('div',''); cbBody.style.flex = '1'; cbBody.style.minWidth = '0';
    const cbT = el('div','mb-title', 'Проверка читов'); cbT.style.color = 'var(--accent)';
    const cbS = el('div','mb-sub', 'Хелпер ждёт вас. Нажмите, чтобы открыть проверку.');
    cbBody.appendChild(cbT); cbBody.appendChild(cbS);
    cb.appendChild(cbIcon); cb.appendChild(cbBody);
    cb.addEventListener('click', () => showScreen('check'));
    root.appendChild(cb);
  }

  // Баннер мута на главном (приём компоновки референса, стиль и тексты — наши)
  if (!DEMO && state.activeMute && state.role !== 'admin' && state.role !== 'developer') {
    const mb = el('div', 'mute-banner', '');
    const mbIcon = el('div',''); mbIcon.style.cssText = 'flex:0 0 auto;display:flex;color:#FF8A7A'; mbIcon.innerHTML = icon('mute',26);
    const mbBody = el('div',''); mbBody.style.flex = '1'; mbBody.style.minWidth = '0';
    const mbT = el('div','mute-banner-title mb-title', 'Вы замучены');
    const mbS = el('div','mb-sub', '');
    const untilTxt = state.activeMute.expires_at ? ('до ' + new Date(state.activeMute.expires_at * 1000).toLocaleString('ru-RU')) : 'навсегда';
    mbS.textContent = (state.activeMute.reason || 'Причина не указана') + ' · ' + untilTxt + '. Нажмите для подробностей.';
    mbBody.appendChild(mbT); mbBody.appendChild(mbS);
    mb.appendChild(mbIcon); mb.appendChild(mbBody);
    mb.addEventListener('click', () => { state.supportDraft = { subject: 'Обжалование мута', message: 'Прошу рассмотреть мут. Причина: ' + (state.activeMute.reason || '') }; showScreen('support'); });
    root.appendChild(mb);
  }

  // главная кнопка ИГРАТЬ: при активном бане — серая с замком, клик показывает детали бана
  const isStaff = state.role === 'admin' || state.role === 'developer';
  const isLocked = !DEMO && (state.activeBan || state.activeMute) && !isStaff;
  const activeMuteOnly = !DEMO && !state.activeBan && state.activeMute && !isStaff;
  const _mm = state.myMatch;
  const _playLabel = () => _mm ? (_mm.status === 'searching' ? 'ВЕРНУТЬСЯ В ПОДБОР' : 'ВЕРНУТЬСЯ В МАТЧ') : 'ИГРАТЬ';
  const playBtn = el('button', 'btn primary play-main', icon('play',22) + '<span>' + _playLabel() + '</span>');
  playBtn.style.marginTop = '6px';
  playBtn.classList.add('fx-play-big');
  playBtn.addEventListener('click', async () => {
    haptic();
    const liveLocked = !DEMO && (state.activeBan || state.activeMute) && !isStaff;
    if (!DEMO && state.activeBan) loadMe();
    if (liveLocked) {
      if (state.activeMute && !state.activeBan) {
        const mRow = el('div', 'glass', '');
        mRow.style.cssText = 'padding:16px;font-size:14px;display:flex;flex-direction:column;gap:10px;border-color:rgba(255,179,71,.45)';
        const t1 = el('div',''); t1.style.fontWeight = '800'; t1.textContent = 'Мут активен';
        const t2 = el('div',''); t2.style.color = 'var(--muted)'; t2.textContent = 'Причина: ' + (state.activeMute.reason || 'не указана') + ' · Срок: ' + (state.activeMute.expires_at ? new Date(state.activeMute.expires_at * 1000).toLocaleString('ru-RU') : 'навсегда');
        mRow.appendChild(t1); mRow.appendChild(t2);
        playBtn._banDetails = mRow;
        playBtn.after(mRow);
        mRow.style.display = mRow.style.display === 'none' ? '' : 'none';
        return;
      }
      const b = state.activeBan || state.activeMute;
      const kindTxt = state.activeBan ? 'Бан активен' : 'Мут активен';
      const untilTxt = b.expires_at ? ('до ' + new Date(b.expires_at * 1000).toLocaleString('ru-RU')) : 'навсегда';
      if (!playBtn._banDetails) {
        const d = el('div', 'glass', '');
        d.style.cssText = 'padding:16px;font-size:14px;display:flex;flex-direction:column;gap:12px;border-color:rgba(255,74,61,.45)';
        const t1 = el('div',''); t1.style.fontWeight = '800'; t1.textContent = kindTxt;
        const t2 = el('div',''); t2.style.color = 'var(--muted)'; t2.textContent = 'Причина: ' + (b.reason || 'не указана') + ' · Срок: ' + untilTxt;
        d.appendChild(t1); d.appendChild(t2);
        if (state.activeBan) {
          const appeal = el('button','btn glass','ОБЖАЛОВАТЬ В ПОДДЕРЖКЕ');
          appeal.style.cssText = 'padding:14px 16px;font-size:15px;border-radius:18px';
          appeal.addEventListener('click', () => { state.supportDraft = { subject: 'Обжалование бана', message: 'Прошу рассмотреть бан. Причина бана: ' + (b.reason || '') }; showScreen('support'); });
          d.appendChild(appeal);
        }
        playBtn._banDetails = d;
        playBtn.after(d);
      }
      playBtn._banDetails.style.display = playBtn._banDetails.style.display === 'none' ? '' : 'none';
      return;
    }
    if (!state.myMatch) {
      playBtn.innerHTML = icon('play',22) + '<span>ИГРАТЬ</span>';
      playBtn.style.color = '';
      const r0 = await api('POST','/api/match/join', { mode: state.mode });
      if (r0.status === 200 && r0.body.ok && r0.body.match) {
        state.myMatch = r0.body.match;
        state.currentMatchId = r0.body.match.id;
        showScreen(r0.body.match.status === 'searching' ? 'search' : 'matchfound');
        return;
      }
      toastError(r0.body);
      if (r0.body && r0.body.error === 'already_in_match') {
        // сервер считает игрока в матче — забираем состояние и идём в поиск/матч
        try { const ms = await api('GET','/api/match/state?active=1'); const mm = ms.body && ms.body.ok && (ms.body.match || ms.body.my_match); if (mm) { state.myMatch = { id: mm.id, status: mm.status, mode: mm.mode }; state.currentMatchId = mm.id; const d2 = { searching:'search', found:'matchfound', confirming:'matchfound', mapvote:'mapvote', side:'side', host:'match', running:'match', helper:'match', finished:'results' }[mm.status]; if (d2) { showScreen(d2); return; } } } catch(e2){}
        showScreen('search');
        return;
      }
      if (r0.body && r0.body.error === 'banned') loadMe();
      return;
    }
    const fresh = await fetchMyMatch();
    const st = fresh ? fresh.status : state.myMatch.status;
    if (fresh) state.myMatch = { id: fresh.id, status: fresh.status, mode: fresh.mode };
    const dest = { searching:'search', found:'matchfound', confirming:'matchfound', mapvote:'mapvote', side:'side', host:'match', running:'match', helper:'match', finished:'results' }[st];
    if (dest) { showScreen(dest); return; }
    state.myMatch = null;
  });
  if (isLocked) {
    playBtn.className = 'btn play-locked';
    playBtn.innerHTML = icon('lock',22) + '<span>' + (state.activeBan ? 'ЗАБАНЕНЫ' : 'ЗАМУЧЕН') + '</span>';
    playBtn.style.color = 'var(--muted)';
  } else if (activeMuteOnly) {
    playBtn.className = 'btn glass play-main';
    playBtn.innerHTML = icon('play',22) + '<span>ИГРАТЬ</span>';
    playBtn.style.color = 'var(--muted)';
  }
  root.appendChild(playBtn);
  root.appendChild(makeSection('Последний матч'));

  if (DEMO) {
    const lm = el('div', 'glass', '');
    lm.style.padding = '14px';
    lm.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:10px">' +
      '<div class="lm-map-slot"></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center">' +
      '<div><div style="font-weight:700;font-size:15px">' + DEMO_MATCH.map + ' · ' + DEMO_MATCH.mode + '</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-top:2px">' + DEMO_MATCH.rounds + ' раундов · ' + DEMO_MATCH.mySide + '</div></div>' +
      '<div style="text-align:right"><div style="font-weight:900;font-size:20px">' + DEMO_MATCH.score + '</div>' +
      '<div style="font-weight:800;font-size:13px"><span class="elo-gradient">' + (DEMO_MATCH.eloDelta >= 0 ? '+' : '') + DEMO_MATCH.eloDelta + ' ELO</span></div></div></div></div>';
    { const slot = lm.querySelector('.lm-map-slot'); if (slot) slot.appendChild(mapImgEl(DEMO_MATCH.map)); }
    root.appendChild(lm);
  } else {
    root.appendChild(emptyState(icon('clock',32), 'Матчей пока нет'));
  }
  if (isLocked || (state.activeMute && !state.activeBan)) {
    const why = el('div', '', '');
    why.style.cssText = 'text-align:center;font-size:12px;color:var(--muted);line-height:1.4;margin-top:6px';
    why.textContent = (state.activeBan ? 'Игра недоступна из-за активного бана. Нажми «ЗАБАНЕНЫ», чтобы увидеть причину и обжаловать.' : 'Игра недоступна из-за мута. Нажми «ЗАМУЧЕН», чтобы увидеть срок: ' + (state.activeMute.expires_at ? new Date(state.activeMute.expires_at * 1000).toLocaleString('ru-RU') : 'навсегда') + '.');
    root.appendChild(why);
  }
};

function makeSection(text) {
  const d = el('div', 'section-title', text);
  return d;
}
function statTile(iconHtml, label, value, cls) {
  const d = el('div', 'glass fx-stat-tile');
  const ic = el('div', 'tile-icon fx-stat-ico');
  ic.innerHTML = iconHtml;
  const body = el('div', 'fx-stat-body');
  const lb = el('div', 'tile-label');
  lb.textContent = label;
  const tv = el('div', 'tile-value' + (cls ? ' ' + cls : ''));
  tv.textContent = value;
  body.appendChild(lb); body.appendChild(tv);
  d.appendChild(ic); d.appendChild(body);
  const isNum = typeof value === 'number' && isFinite(value);
  if (isNum && !prefersReducedMotion()) {
    // накрутка цифры при появлении
    const raw = String(value);
    const decimals = raw.indexOf('.') >= 0 ? Math.min(2, raw.split('.')[1].length) : 0;
    const t0 = performance.now(), dur = 600;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      const val = value * eased;
      tv.textContent = decimals ? val.toFixed(decimals) : String(Math.round(val));
      if (k < 1) requestAnimationFrame(step); else tv.textContent = raw;
    };
    requestAnimationFrame(step);
  }
  return d;
}
function prefersReducedMotion() {
  try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch(e){ return false; }
}
function emptyState(iconHtml, text) {
  const d = el('div', 'empty', '');
  d.innerHTML = '<div class="ico">' + iconHtml + '</div><div class="txt">' + text + '</div>';
  return d;
}
function ticketStatusText(s) {
  if (s === 'open') return 'Ожидает проверки хелперов';
  if (s === 'in_progress') return 'В работе';
  if (s === 'closed') return 'Закрыто';
  return s || '';
}
function ticketStatusColor(s) {
  if (s === 'archived') return 'var(--muted)';
  if (s === 'open') return 'var(--amber)';
  if (s === 'in_progress') return 'var(--accent)';
  if (s === 'closed') return 'var(--red)';
  return 'var(--muted)';
}
function isDevClient() {
  if (state.isDeveloper === true) return true;
  if (state.role === 'developer') return true;
  const raw = (state._config && state._config.developer_ids) || '';
  const list = Array.isArray(raw) ? raw.map(String) : String(raw).split(/[;,]/).map(x => x.trim()).filter(Boolean);
  return list.includes(String(state.user.tgId || ''));
}
function openUserProfile(uid) {
  if (!uid || DEMO) return;
  state.profileViewId = uid;
  showScreen('profile');
}
function avatarEl(u, size) {
  size = size || 48;
  const wrap = el('div', 'framed-avatar player-avatar fr-' + ((u && u.equipped_frame_color) || 'orange'));
  wrap.style.cssText = 'width:' + size + 'px;height:' + size + 'px;flex:0 0 ' + size + 'px';
  wrap.dataset.loading = '1';
  const LOGO = 'assets/avatar/flare-faceit-avatar.png';
  const src = (u && u.avatar) || LOGO;
  const fallback = (media) => {
    if (media.dataset.fbk) { wrap.dataset.loading = '0'; media.style.opacity = '1'; return; }
    media.dataset.fbk = '1';
    if (media.tagName === 'VIDEO') { media.poster = LOGO; }
    else media.src = LOGO;
  };
  let media;
  if (/\.mp4($|\?)/i.test(src)) {
    media = el('video', 'framed-media');
    media.src = src; media.poster = LOGO;
    media.autoplay = true; media.loop = true; media.muted = true; media.playsInline = true;
    media.addEventListener('canplay', () => { media.classList.add('loaded'); wrap.dataset.loading = '0'; });
    media.addEventListener('error', () => fallback(media));
  } else {
    media = el('img', 'framed-media');
    media.src = src; media.alt = '';
    media.width = size; media.height = size;
    media.decoding = 'async';
    media.loading = 'lazy';
    media.addEventListener('load', () => { media.classList.add('loaded'); wrap.dataset.loading = '0'; });
    media.addEventListener('error', () => fallback(media));
    if (media.complete && media.naturalWidth) { media.classList.add('loaded'); wrap.dataset.loading = '0'; }
  }
  wrap.appendChild(media);
  // украшение поверх аватара (C3): файл из decorations.json
  const decoFile = u && u.equipped_deco ? ((window.__DECOR_MAP__ || {})[u.equipped_deco]) : null;
  if (decoFile) {
    wrap.style.overflow = 'visible';
    const di = el('img', 'decor-layer'); di.src = decoFile; di.alt = ''; di.loading = 'lazy';
    di.onerror = () => di.remove();
    wrap.appendChild(di);
  }
  return wrap;
}
const PlayerAvatar = avatarEl;
// Фон игрока на элементе: пресет-градиент, своя картинка/GIF или видео
function applyPlayerBg(elm, bg) {
  if (!elm) return;
  // сбрасываем прошлый фон, чтобы смена премиум-фона сразу отражалась на карточке
  elm.classList.remove('bgpreset-neon','bgpreset-fire','bgpreset-aurora','bgpreset-ice');
  elm.querySelectorAll('.card-bg-video').forEach(v => v.remove());
  elm.style.backgroundImage = '';
  elm.style.backgroundSize = '';
  elm.style.backgroundPosition = '';
  if (!bg) return;
  elm.style.position = 'relative';
  if (['neon','fire','aurora','ice'].includes(bg)) { elm.classList.add('bgpreset-' + bg); return; }
  if (String(bg).indexOf('/uploads/') === 0) {
    if (/\.mp4($|\?)/i.test(bg)) {
      const v = el('video', 'card-bg-video');
      v.src = bg; v.poster = 'assets/avatar/flare-faceit-avatar.png';
      v.autoplay = true; v.loop = true; v.muted = true; v.playsInline = true;
      v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.45;z-index:0;pointer-events:none';
      elm.prepend(v);
    } else {
      elm.style.backgroundImage = 'linear-gradient(120deg, rgba(6,5,7,.88), rgba(6,5,7,.45)), url(' + bg + ')';
      elm.style.backgroundSize = 'cover'; elm.style.backgroundPosition = 'center';
    }
  }
}
async function uploadMediaFile(file, path) {
  const fd = new FormData(); fd.append('file', file);
  const opts = { method: 'POST', body: fd, headers: {} };
  const _id = getInitData(); if (_id) opts.headers['X-Telegram-Init-Data'] = _id;
  if (IS_TEST) { const tu = getTestUser(); if (tu) opts.headers['X-Test-User'] = tu; }
  const ts = localStorage.getItem('flare_test_session'); if (ts) opts.headers['X-Test-Session'] = ts;
  const r = await fetch(API_BASE + path, opts);
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
// Прикрепить файл: стеклянная плитка с выпадающим списком + превью (без prompt/alert)
function attachFileEl(opts) {
  opts = opts || {};
  const maxMB = opts.maxMB || 10;
  const accept = opts.accept || 'image/*';
  const label = opts.label || 'Прикрепить файл';
  const hint = opts.hint || '';
  const wrap = el('div', '', '');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;width:100%';
  const input = document.createElement('input');
  input.type = 'file'; input.accept = accept; input.style.display = 'none';
  const tile = el('div', 'banner', '');
  tile.style.cursor = 'pointer';
  tile.style.background = 'linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.04))';
  tile.style.border = '1px solid rgba(255,255,255,.14)';
  tile.style.borderRadius = '18px';
  const tileIcon = el('div', 'tile', '');
  tileIcon.style.cssText = 'display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:14px;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.1);color:var(--accent)';
  tileIcon.innerHTML = icon('upload', 22);
  const body = el('div', 'body', '');
  const t = el('div', 'title', ''); t.textContent = label;
  body.appendChild(t);
  if (hint) { const s = el('div', 'sub', ''); s.textContent = hint; body.appendChild(s); }
  const right = el('div', 'right', ''); right.innerHTML = icon('chevron-right', 18);
  tile.appendChild(tileIcon); tile.appendChild(body); tile.appendChild(right);
  const preview = el('div', '', '');
  preview.style.cssText = 'display:none;align-items:center;gap:10px;padding:10px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.25)';
  const pvImg = el('img', '', ''); pvImg.style.cssText = 'width:56px;height:56px;border-radius:12px;object-fit:cover;background:#000';
  const pvInfo = el('div', '', '');
  pvInfo.style.cssText = 'flex:1;min-width:0;font-size:13px;line-height:1.35';
  const pvName = el('div',''); pvName.style.fontWeight = '800'; pvName.style.overflowWrap = 'anywhere';
  const pvSize = el('div',''); pvSize.style.color = 'var(--muted)';
  pvInfo.appendChild(pvName); pvInfo.appendChild(pvSize);
  preview.appendChild(pvImg); preview.appendChild(pvInfo);
  const clear = el('button', 'btn glass inline compact', 'УБРАТЬ');
  clear.style.cssText = 'padding:10px 14px;font-size:13px';
  clear.type = 'button';
  preview.appendChild(pvImg); preview.appendChild(pvInfo); preview.appendChild(clear);
  let chosen = null;
  const reset = () => {
    chosen = null;
    try { input.value = ''; } catch(e){}
    preview.style.display = 'none';
    try { URL.revokeObjectURL(pvImg.src); } catch(e){}
    pvImg.removeAttribute('src');
  };
  input.addEventListener('change', () => {
    const f = input.files && input.files[0];
    if (!f) return;
    if (f.size > maxMB * 1024 * 1024) { toast('Файл больше ' + maxMB + ' МБ'); try { input.value = ''; } catch(e){} chosen = null; preview.style.display = 'none'; return; }
    chosen = f;
    pvImg.src = URL.createObjectURL(f);
    pvName.textContent = f.name || 'файл';
    pvSize.textContent = (f.size / 1048576).toFixed(2) + ' МБ · ' + (f.type || 'файл');
    preview.style.display = 'flex';
  });
  clear.addEventListener('click', (e) => { e.stopPropagation(); reset(); });
  tile.addEventListener('click', () => input.click());
  wrap.appendChild(tile); wrap.appendChild(input); wrap.appendChild(preview);
  return { root: wrap, getFile: () => chosen, input, clear: reset, reset };
}
function makePlayerClickable(elm, uid) {
  if (!elm || !uid || DEMO) return;
  elm.style.cursor = 'pointer';
  elm.addEventListener('click', (e) => { e.stopPropagation(); openUserProfile(uid); });
}
async function uploadImageFile(file) {
  const fd = new FormData(); fd.append('file', file);
  const opts = { method: 'POST', body: fd, headers: {} };
  const _id = getInitData(); if (_id) opts.headers['X-Telegram-Init-Data'] = _id;
  if (IS_TEST) { const tu = getTestUser(); if (tu) opts.headers['X-Test-User'] = tu; }
  const ts = localStorage.getItem('flare_test_session'); if (ts) opts.headers['X-Test-Session'] = ts;
  const r = await fetch(API_BASE + '/api/upload', opts);
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

// ---------- экран: Рейтинг ----------
function renderRatingList(root, rawPlayers) {
  const players = [...rawPlayers].sort((a,b) => (b.elo||0) - (a.elo||0)).map(p => ({
    name: p.nick || p.name || '—', elo: p.elo || 0, level: p.level || 1,
    tgId: p.telegram_id || p.tgId || null,
    equipped_frame_color: p.equipped_frame_color || p.frameColor || '',
    equipped_bg: p.equipped_bg || '', equipped_deco: p.equipped_deco || '',
    frame: p.equipped_deco || p.frame || '',
    avatar: p.avatar || 'assets/avatar/flare-faceit-avatar.png'
  }));
  if (!players.length) { root.appendChild(emptyState(icon('trophy',32), 'Рейтинг пуст')); return; }
  const eloNode = (p, cls) => {
    const e = el('div', cls || 'elo', '');
    const lv = el('img', 'rank-lvl', ''); lv.src = levelIcon(p.level); lv.alt = '';
    const val = el('span', 'elo-gradient', ''); val.textContent = String(p.elo);
    e.appendChild(lv); e.appendChild(val);
    return e;
  };
  // топ-1
  const t1 = players[0];
  const top1 = el('div', 'top1-card', '');
  top1.style.backgroundImage = 'linear-gradient(135deg, rgba(224,166,47,.16), rgba(255,255,255,.03) 55%, rgba(0,0,0,.3))';
  const shim = el('div', 'shimmer', ''); top1.appendChild(shim);
  const top1Row = el('div', 'top1-row');
  const rank1 = el('div', 'rank', '#1');
  const av1 = avatarEl(t1, 68);
  const info1 = el('div', 'top1-info');
  const name1 = el('div', 'name'); name1.textContent = t1.name;
  const frame1 = el('div', 'top1-frame'); frame1.textContent = t1.frame || '';
  info1.appendChild(name1); info1.appendChild(frame1);
  top1Row.appendChild(rank1); top1Row.appendChild(av1); top1Row.appendChild(info1); top1Row.appendChild(eloNode(t1, 'elo'));
  top1.appendChild(top1Row);
  if (t1.equipped_bg) applyPlayerBg(top1, t1.equipped_bg);
  makePlayerClickable(top1, t1.tgId);
  root.appendChild(top1);

  // топ-2 и топ-3 рядом (если есть)
  if (players.length >= 2) {
    const row = el('div', 'row', '');
    players.slice(1,3).forEach((p, i) => {
      const c = el('div', 'glass rating-card', '');
      const rk = el('div', 'rating-rank', '#' + (i + 2));
      const av = el('div', 'rating-av'); av.appendChild(avatarEl(p, 62));
      const nm = el('div', 'rating-name'); nm.textContent = p.name;
      const elo = eloNode(p, 'rating-elo');
      c.appendChild(rk); c.appendChild(av); c.appendChild(nm); c.appendChild(elo);
      if (p.equipped_bg) applyPlayerBg(c, p.equipped_bg);
      makePlayerClickable(c, p.tgId);
      row.appendChild(c);
    });
    root.appendChild(row);
  }

  // с 4 места длинные карточки
  if (players.length >= 4) {
    root.appendChild(makeSection('Рейтинг'));
    players.slice(3).forEach((p, i) => {
      const pc = el('div', 'player-card rating-row', '');
      const awrap = el('div', 'avatar-wrap');
      awrap.appendChild(avatarEl(p, 58));
      const lv = el('img', 'level-icon', ''); lv.src = levelIcon(p.level); lv.alt = ''; awrap.appendChild(lv);
      const mid = el('div', 'rating-mid');
      const nm2 = el('div', 'name'); nm2.textContent = p.name;
      mid.appendChild(nm2); mid.appendChild(eloNode(p, 'elo'));
      const rk = el('div', 'rating-pos', '#' + (i + 4));
      pc.appendChild(awrap); pc.appendChild(mid); pc.appendChild(rk);
      if (p.equipped_bg) applyPlayerBg(pc, p.equipped_bg);
      makePlayerClickable(pc, p.tgId);
      root.appendChild(pc);
    });
  }
}

SCREEN_RENDERERS.rating = function () {
  const root = $('screen-rating');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Топ 50'));
  if (!DEMO) { const sub = el('div',''); sub.style.cssText = 'font-size:11px;color:var(--muted);text-align:center;margin-bottom:8px'; sub.textContent = 'Вход в топы: уровень 6–10 · анимированный фон профиля — только для топ-50'; root.appendChild(sub); }
  if (DEMO) {
    renderRatingList(root, DEMO_PLAYERS);
    return;
  }
  root.appendChild(emptyState(icon('trophy',32), 'Загрузка...'));
  (async () => {
    try {
      const {status,body} = await api('GET','/api/rating');
      if (status !== 200) { root.innerHTML=''; root.appendChild(el('div','screen-title','Зал славы')); root.appendChild(emptyState(icon('trophy',32),'Ошибка ' + status + ': ' + (body && body.error ? body.error : 'нет данных'))); return; }
      if (!body || !body.ok || !body.players || body.players.length === 0) {
        root.innerHTML = ''; root.appendChild(el('div','screen-title','Зал славы'));
        root.appendChild(emptyState(icon('trophy',32),'Рейтинг пуст'));
        return;
      }
      root.innerHTML = ''; root.appendChild(el('div','screen-title','Зал славы'));
      renderRatingList(root, body.players);
    } catch (e) {
      root.innerHTML = ''; root.appendChild(el('div','screen-title','Зал славы'));
      root.appendChild(emptyState(icon('trophy',32),'Ошибка: ' + (e && e.message ? e.message : e)));
    }
  })();
};

// ---------- экран: Магазин ----------
SCREEN_RENDERERS.shop = async function () {
  const root = $('screen-shop');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Магазин'));
  if (state.user.balanceF !== undefined) {
    const balRow = el('div', 'shop-bal-plaque');
    const left = el('div', 'shop-bal-left');
    const nick = el('div', 'shop-bal-nick', '');
    nick.textContent = state.user.name || 'Игрок';
    const balLine = el('div', 'shop-bal-line', '');
    const coin = el('span', 'f-coin shop-bal-coin', 'F');
    const val = el('span', 'shop-bal-val elo-gradient', '');
    val.setAttribute('data-balance-f', '');
    val.textContent = String(state.user.balanceF || 0);
    const lbl = el('span', 'shop-bal-lbl', 'баланс F');
    balLine.appendChild(coin); balLine.appendChild(val); balLine.appendChild(lbl);
    left.appendChild(nick); left.appendChild(balLine);
    const detBtn = el('button', 'btn glass inline compact shop-bal-more', 'ПОДРОБНОСТИ');
    detBtn.addEventListener('click', () => {
      const info = el('div', 'shop-f-info', '');
      info.innerHTML =
        '<div class="shop-f-info-row"><b>Что такое F?</b><span>Игровая валюта Flare Faceit: ею оплачиваются разбан, украшения профиля и Flare Premium.</span></div>' +
        '<div class="shop-f-info-row"><b>Где получить?</b><span>Топ-5–1 рейтинга за сезон получают бесплатные коины. Либо напишите менеджеру и купите нужное количество F.</span></div>';
      showSheet({
        title: 'Монеты F',
        bodyEl: info,
        cancelLabel: 'ЗАКРЫТЬ',
        confirmLabel: 'НАПИСАТЬ МЕНЕДЖЕРУ',
        onConfirm: (close) => { close(); openManagerChat(); }
      });
    });
    balRow.appendChild(left); balRow.appendChild(detBtn);
    root.appendChild(balRow);
  }
  const hasPremium = (state.user.premiumUntil && state.user.premiumUntil > Math.floor(Date.now() / 1000)) || state.role === 'developer';
  // Flare Premium: вытянутый стеклянный баннер в одну строку
  const prem = el('div', 'glass', '');
  prem.style.cssText = 'padding:14px 16px;display:flex;align-items:center;gap:12px;border:1.5px solid rgba(255,122,26,.45);box-shadow:0 0 22px rgba(255,122,26,.16)';
  prem.innerHTML =
    '<div class="tile" style="width:48px;height:48px;flex:0 0 48px;border-radius:16px;background:rgba(0,0,0,.35);border:1px solid rgba(255,122,26,.35);display:flex;align-items:center;justify-content:center;color:var(--amber)">' + icon('star',24) + '</div>' +
    '<div style="flex:1;min-width:0"><div style="font-weight:800;font-size:17px;line-height:1.2">Flare Premium</div><div style="font-size:12px;color:var(--muted);line-height:1.4">30 дней · премиум-украшения и обводки</div></div>' +
    '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex:0 0 auto">' +
    '<div style="font-weight:900;font-size:19px;color:var(--amber);display:flex;align-items:center;gap:5px"><span class="f-coin">F</span>499</div>' +
    '<button class="btn primary inline compact">КУПИТЬ</button></div>';
  root.appendChild(prem);
  const premBuy = prem.querySelector('button');
  if (premBuy) premBuy.addEventListener('click', () => openPurchaseSheet('Flare Premium', '499', {kind:'premium', after: () => SCREEN_RENDERERS.shop()}));

  let catalog = state._catalog;
  if (!DEMO && !catalog) {
    try { const {body} = await api('GET', '/api/profile/catalog'); if (body && body.ok) { catalog = body; state._catalog = body; } } catch(e){}
  }
  const decos = DEMO ? [
    {id:'d5', name:'Дракон', premium:true}, {id:'d10', name:'Астронавт', premium:true}, {id:'d8', name:'Гвоздика', premium:true},
    {id:'d1', name:'Злость', premium:false}, {id:'d3', name:'Гарнитура', premium:false}, {id:'d9', name:'Бабочки', premium:false},
    {id:'d2', name:'Кибер', premium:true}, {id:'d4', name:'Щит', premium:true},
  ] : ((catalog && catalog.decos) || []);
  if (catalog && catalog.decos) { window.__DECOR_MAP__ = window.__DECOR_MAP__ || {}; catalog.decos.forEach(d => { if (d.file) { window.__DECOR_MAP__[d.id] = d.file; window.__DECOR_MAP__[d.name] = d.file; } }); }
  const owned = (catalog && catalog.owned) || [];
  const FEATURED = ['d5', 'd10', 'd8'];
  const featured = decos.filter(d => FEATURED.includes(d.id || d.name));
  const rest = decos.filter(d => !FEATURED.includes(d.id || d.name));
  const decoCard = (dc, mode) => {
    const dcId = dc.id || dc.name;
    const isOwned = owned.includes(dcId) || owned.includes(dc.name);
    const isEquipped = state.user.equipped_deco === dcId || state.user.equipped_deco === dc.name;
    const c = el('div','glass','');
    c.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center';
    const prevW = el('div',''); prevW.style.cssText = 'position:relative';
    prevW.appendChild(avatarEl(Object.assign({}, state.user, {equipped_deco: dcId}), 72));
    c.appendChild(prevW);
    const nm = el('div',''); nm.style.cssText = 'font-weight:700;font-size:14px;overflow-wrap:anywhere';
    nm.textContent = dc.name || dcId;
    c.appendChild(nm);
    if (mode === 'rest' && !isOwned) {
      const pr = el('div',''); pr.style.cssText = 'font-weight:900;font-size:15px;color:var(--amber);display:flex;align-items:center;gap:5px';
      pr.innerHTML = '<span class="f-coin">F</span>100';
      c.appendChild(pr);
    }
    let btn;
    if (isOwned || (mode === 'featured' && hasPremium) || (mode === 'rest' && dc.premium === false)) {
      btn = el('button','btn ' + (isEquipped ? 'glass' : 'primary') + ' inline compact', isEquipped ? 'СНЯТЬ' : 'НАДЕТЬ');
      btn.addEventListener('click', async () => {
        if (DEMO) { toast(isEquipped ? 'Снято' : 'Надето', 'success'); return; }
        btn.disabled = true;
        try {
          const r = await api('POST', '/api/user/update', {equipped_deco: isEquipped ? '' : dcId});
          if (r.status === 200 && r.body.ok) { state.user.equipped_deco = isEquipped ? '' : dcId; toast(isEquipped ? 'Украшение снято' : 'Украшение надето', 'success'); SCREEN_RENDERERS.shop(); }
          else { toastError(r.body); btn.disabled = false; }
        } catch(e){ toast('Ошибка соединения'); btn.disabled = false; }
      });
    } else if (mode === 'featured') {
      btn = el('button','btn glass inline compact','С PREMIUM');
      btn.addEventListener('click', () => openPurchaseSheet('Flare Premium', '499', {kind:'premium', after: () => SCREEN_RENDERERS.shop()}));
    } else {
      btn = el('button','btn primary inline compact','КУПИТЬ · 100 F');
      btn.addEventListener('click', () => openPurchaseSheet('Украшение «' + (dc.name || dcId) + '»', '100', {kind:'deco', item: (dc.id || dcId), after: () => SCREEN_RENDERERS.shop()}));
    }
    btn.style.alignSelf = 'center';
    c.appendChild(btn);
    return c;
  };
  root.appendChild(makeSection('Украшения премиума'));
  if (!featured.length) root.appendChild(emptyState(icon('palette',32), 'Нет данных'));
  else { const g = el('div','grid2',''); featured.forEach(dc => g.appendChild(decoCard(dc, 'featured'))); root.appendChild(g); }
  root.appendChild(makeSection('Все украшения'));
  if (!rest.length) root.appendChild(emptyState(icon('palette',32), 'Нет данных'));
  else { const g2 = el('div','grid2',''); rest.forEach(dc => g2.appendChild(decoCard(dc, 'rest'))); root.appendChild(g2); }
  const note = el('div', '', 'Оплата через менеджера @FlareFaceitManager. 1 F = 1 звезда · 1 грн · 1 рубль. Средства не возвращаются.');
  note.style.cssText = 'font-size:11px;color:var(--muted);text-align:center;margin-top:10px;line-height:1.5';
  root.appendChild(note);
};
const MANAGER_URL = 'https://t.me/FlareFaceitManager';
function openManagerChat() {
  try { if (tg && tg.openTelegramLink) { tg.openTelegramLink(MANAGER_URL); return; } } catch(e){}
  window.open(MANAGER_URL, '_blank');
}
// Окно магазина: баланс F, кнопка менеджера; при активном Premium — 3 украшения с надеванием/снятием сразу здесь
function openShopSheet() {
  const old = $('shop-sheet'); if (old) old.remove();
  const wrap = el('div',''); wrap.id = 'shop-sheet';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:320;display:flex;align-items:flex-end;justify-content:center;padding:12px 12px calc(84px + var(--safe-bottom));background:rgba(0,0,0,.55)';
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  const sheet = el('div','glass shop-sheet-card','');
  const hRow = el('div','shop-sheet-head');
  const h = el('div','shop-sheet-title','Магазин Flare');
  const x = el('button','screen-close-x static-x', icon('close', 18)); x.setAttribute('aria-label','Закрыть'); x.addEventListener('click', () => wrap.remove());
  hRow.appendChild(h); hRow.appendChild(x);
  sheet.appendChild(hRow);
  const bal = el('div','shop-sheet-bal');
  const coin = el('span','f-coin','F'); coin.style.cssText = 'width:28px;height:28px;font-size:15px';
  const balVal = el('span','shop-sheet-bal-val', String(state.user.balanceF || 0));
  const balLbl = el('span','shop-sheet-bal-lbl','баланс F');
  const mgr = el('button','btn primary inline compact shop-sheet-mgr','НАПИСАТЬ МЕНЕДЖЕРУ');
  mgr.addEventListener('click', openManagerChat);
  bal.appendChild(coin); bal.appendChild(balVal); bal.appendChild(balLbl); bal.appendChild(mgr);
  sheet.appendChild(bal);
  const hasPremium = (state.user.premiumUntil && state.user.premiumUntil > Math.floor(Date.now() / 1000)) || state.role === 'developer';
  const body = el('div','shop-sheet-body');
  if (hasPremium) {
    const lbl = el('div','shop-sheet-sec','Доступно с Premium · надень или сними');
    body.appendChild(lbl);
    const fallback = [
      {id:'d5', name:'Дракон'}, {id:'d10', name:'Астронавт'}, {id:'d8', name:'Гвоздика'}
    ];
    const catalog = state._catalog;
    let list = (catalog && catalog.decos) ? catalog.decos.filter(d => ['d5','d10','d8'].includes(d.id || d.name)) : [];
    if (list.length < 3) list = fallback;
    list.slice(0,3).forEach(dc => {
      const id = dc.id || dc.name;
      const eq = state.user.equipped_deco === id || state.user.equipped_deco === dc.name;
      const row = el('div','shop-sheet-item');
      const av = avatarEl(Object.assign({}, state.user, {equipped_deco: id}), 46);
      const nm = el('div','shop-sheet-item-name'); nm.textContent = dc.name || id;
      const btn = el('button','btn ' + (eq ? 'glass' : 'primary') + ' inline compact shop-sheet-item-btn', eq ? 'СНЯТЬ' : 'НАДЕТЬ');
      btn.addEventListener('click', async () => {
        if (DEMO) { toast(eq ? 'Снято' : 'Надето', 'success'); return; }
        btn.disabled = true;
        try {
          const r = await api('POST', '/api/user/update', {equipped_deco: eq ? '' : id});
          if (r.status === 200 && r.body.ok) {
            state.user.equipped_deco = eq ? '' : id;
            toast(eq ? 'Украшение снято' : 'Украшение надето', 'success');
            openShopSheet();
            if (state.currentScreen === 'shop') SCREEN_RENDERERS.shop();
          } else { toastError(r.body); btn.disabled = false; }
        } catch(e){ toast('Ошибка соединения'); btn.disabled = false; }
      });
      row.appendChild(av); row.appendChild(nm); row.appendChild(btn);
      body.appendChild(row);
    });
  } else {
    const note = el('div','shop-sheet-note','С активным Flare Premium здесь появятся 3 премиум-украшения — их можно будет надеть или снять прямо в этом окне.');
    const buyBtn = el('button','btn primary','КУПИТЬ PREMIUM · 499 F');
    buyBtn.addEventListener('click', () => { wrap.remove(); openPurchaseSheet('Flare Premium', '499', {kind:'premium', after: () => { if (state.currentScreen === 'shop') SCREEN_RENDERERS.shop(); }}); });
    body.appendChild(note); body.appendChild(buyBtn);
  }
  const foot = el('div','shop-sheet-note'); foot.textContent = 'Оплата и вопросы по монетам F — в личных сообщениях менеджеру @FlareFaceitManager.';
  body.appendChild(foot);
  sheet.appendChild(body);
  wrap.appendChild(sheet);
  document.body.appendChild(wrap);
}
// Меню оплаты: валюта F (1 F = 1 звезда / 1 грн / 1 рубль), покупка вручную через менеджера @FlareFaceitManager.
function openPurchaseSheet(title, price, opts) {
  opts = opts || {};
  const old = $('purchase-sheet'); if (old) old.remove();
  const wrap = el('div',''); wrap.id = 'purchase-sheet';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:300;display:flex;align-items:flex-end;justify-content:center;padding:12px 12px calc(84px + var(--safe-bottom));background:rgba(0,0,0,.55)';
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  const sheet = el('div','glass','');
  sheet.style.cssText = 'width:100%;max-width:446px;padding:16px;display:flex;flex-direction:column;gap:10px;border-color:rgba(255,179,71,.45)';
  const hRow = el('div',''); hRow.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:8px';
  const h = el('div',''); h.style.cssText = 'font-weight:800;font-size:16px'; h.textContent = 'Покупка: ' + title;
  const sheetX = el('button','screen-close-x static-x', icon('close', 18));
  sheetX.setAttribute('aria-label', 'Закрыть');
  sheetX.addEventListener('click', () => wrap.remove());
  hRow.appendChild(h); hRow.appendChild(sheetX);
  sheet.appendChild(hRow);
  const bal = (state.user && state.user.balanceF) || 0;
  const payBal = el('div','purchase-bal'); payBal.innerHTML = '<span class="f-coin">F</span><b>' + bal + '</b> <span>ваш баланс F</span>';
  sheet.appendChild(payBal);
  const priceNum = parseInt(price, 10) || 0;
  const canAfford = bal >= priceNum && opts.kind;
  if (opts.kind) {
    const q = el('div',''); q.style.cssText = 'font-size:14px;line-height:1.5';
    q.textContent = 'Вы уверены, что хотите приобрести данный товар за ' + priceNum + ' F? С вашего баланса (' + bal + ' F) спишется ' + priceNum + ' F.';
    sheet.appendChild(q);
  } else {
    const p = el('div',''); p.style.cssText = 'font-weight:800;font-size:15px;color:var(--amber);display:flex;align-items:center;gap:5px';
    p.innerHTML = '<span class="f-coin">F</span><span></span>'; p.querySelectorAll('span')[1].textContent = price + ' F';
    sheet.appendChild(p);
  }
  const row = el('div',''); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
  if (canAfford) {
    const msg = el('div',''); msg.style.cssText = 'font-size:12px;color:var(--muted)';
    const confirmBtn = el('button','btn primary inline','ПОДТВЕРДИТЬ');
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true; msg.textContent = 'Покупаю...';
      try {
        const r = await api('POST','/api/shop/buy',{kind: opts.kind, item: opts.item || ''});
        if (r.status === 200 && r.body.ok) {
          wrap.remove();
          if (r.body && r.body.balance_f != null) state.user.balanceF = r.body.balance_f;
          // сбрасываем кеш каталога: купленный товар сразу становится «НАДЕТЬ» без перезагрузки
          if (opts.kind === 'deco' || opts.kind === 'frame') state._catalog = null;
          toast(opts.already || r.body.already_owned ? 'Уже приобретено' : ('Куплено: ' + title + (state.user.balanceF != null ? ' · остаток ' + state.user.balanceF + ' F' : '')), 'success');
          scheduleSilentMe();
          if (opts.after) setTimeout(opts.after, 350);
        } else if (r.body && r.body.error === 'not_enough_coins') {
          confirmBtn.disabled = false; showNoCoins();
        } else { confirmBtn.disabled = false; msg.textContent = 'Ошибка: ' + ((r.body && r.body.error) || r.status); }
      } catch(e){ confirmBtn.disabled = false; msg.textContent = 'Ошибка соединения'; }
    });
    const cancelBtn = el('button','btn glass inline','ОТМЕНА');
    cancelBtn.addEventListener('click', () => wrap.remove());
    const mgrBtn = el('button','btn glass inline','МЕНЕДЖЕР');
    mgrBtn.addEventListener('click', openManagerChat);
    row.appendChild(confirmBtn); row.appendChild(cancelBtn); row.appendChild(mgrBtn);
  } else {
    showNoCoins();
  }
  function showNoCoins() {
    const nc = el('div',''); nc.style.cssText = 'font-size:13px;color:var(--red);line-height:1.5;font-weight:600';
    nc.textContent = canAfford ? '' : 'У вас нет монет. Напишите менеджеру, чтобы купить коины — после начисления товар появится в магазине.';
    const info = el('div',''); info.style.cssText = 'font-size:12px;color:var(--muted);line-height:1.5';
    info.textContent = 'Менеджер @FlareFaceitManager — оплата и все вопросы по монетам и товарам.';
    const writeBtn = el('button','btn primary inline','НАПИСАТЬ МЕНЕДЖЕРУ');
    writeBtn.addEventListener('click', openManagerChat);
    const closeBtn = el('button','btn glass inline','ЗАКРЫТЬ');
    closeBtn.addEventListener('click', () => wrap.remove());
    if (nc.textContent) sheet.appendChild(nc);
    sheet.appendChild(info);
    row.appendChild(writeBtn); row.appendChild(closeBtn);
  }
  sheet.appendChild(row);
  wrap.appendChild(sheet);
  document.body.appendChild(wrap);
}

// ---------- экран: Профиль ----------
SCREEN_RENDERERS.profile = async function () {
  const root = $('screen-profile');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Профиль'));
  let viewUser = null, viewActiveBan = null, viewBlockedByMe = false, viewChsp = null;
  if (state.profileViewId && String(state.profileViewId) !== String(state.user.tgId)) {
    try { const {status,body} = await api('GET','/api/user/' + state.profileViewId); if (status === 200 && body.ok) { viewUser = body.user; viewActiveBan = body.active_ban || null; viewBlockedByMe = !!body.blocked_by_me; viewChsp = body.chsp || null; } } catch(e){}
  }
  const isBannedView = !!(viewUser && viewUser.is_banned);
  const u = viewUser ? {
    name: viewUser.nick, id: viewUser.short_id, tgId: viewUser.telegram_id, elo: viewUser.elo, level: viewUser.level,
    kd: isBannedView ? null : (viewUser.stats ? viewUser.stats.kills / Math.max(viewUser.stats.deaths || 1, 1) : null),
    wins: isBannedView ? null : (viewUser.stats ? viewUser.stats.wins : null),
    winrate: isBannedView ? null : (viewUser.stats ? (viewUser.stats.winrate != null ? viewUser.stats.winrate : null) : null),
    matches: isBannedView ? null : (viewUser.stats ? viewUser.stats.matches : null),
    avatar: viewUser.avatar, banner: viewUser.banner,
    frame: viewUser.equipped_deco, equipped_frame_color: viewUser.equipped_frame_color || '', equipped_bg: viewUser.equipped_bg || '', mapStats: isBannedView ? [] : (viewUser.map_stats || []),
    is_banned: !!viewUser.is_banned
  } : state.user;
  // hero-карточка профиля
  const card = el('div', 'glass fx-profile-hero', '');
  {
    const bgv = u.equipped_bg || (state.user && state.user.equipped_bg) || '';
    if (bgv && ['neon','fire','aurora','ice'].includes(bgv)) card.classList.add('bgpreset-' + bgv);
    else if (bgv && bgv.indexOf('/uploads/') === 0 && !/\.mp4($|\?)/i.test(bgv)) {
      card.style.backgroundImage = 'linear-gradient(120deg, rgba(6,5,7,.80) 0%, rgba(6,5,7,.52) 55%, rgba(6,5,7,.72) 100%), url(' + bgv + ')';
      card.style.backgroundSize = 'cover';
      card.style.backgroundPosition = 'center';
    }
    else if (bgv && /\.mp4($|\?)/i.test(bgv)) {
      const _bv = el('video','card-bg-video');
      _bv.src = bgv; _bv.poster = 'assets/avatar/flare-faceit-avatar.png';
      _bv.autoplay = true; _bv.loop = true; _bv.muted = true; _bv.playsInline = true;
      _bv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.5;z-index:0';
      card.style.overflow = 'hidden';
      card.prepend(_bv);
    }
    else {
      card.style.backgroundImage = 'linear-gradient(135deg, rgba(255,122,26,.14), rgba(255,255,255,.03) 55%, rgba(0,0,0,.25))';
    }
  }
  const shade = el('div', 'fx-profile-shade', '');
  card.appendChild(shade);
  const txtLayer = el('div','fx-profile-body');
  {
    const eyebrow = el('div','fx-eyebrow fx-profile-eyebrow');
    eyebrow.textContent = viewUser ? 'ПРОСМОТР ПРОФИЛЯ' : 'ПРОФИЛЬ ИГРОКА';
    txtLayer.appendChild(eyebrow);
    const rowEl = el('div','fx-profile-row');
    const avEl = avatarEl(u, 88);
    avEl.classList.add('fx-profile-avatar');
    const bodyEl = el('div','fx-profile-info');
    const nmEl = el('div','fx-profile-name');
    nmEl.textContent = u.name || '—';
    const idEl = el('div','fx-profile-id');
    idEl.textContent = 'ID ' + (u.id || '—');
    const eloRow = el('div','fx-profile-elo-row');
    eloRow.innerHTML = (viewUser === null && !isCalibrated()
      ? '<span class="fx-profile-lock">' + icon('lock',20) + '</span>'
      : '<img class="fx-profile-lvl" src="' + levelIcon(u.level) + '" alt="">');
    const eloEl = el('span','fx-profile-elo elo-gradient');
    eloEl.textContent = String(u.elo || 0);
    const eloLbl = el('span','fx-profile-elo-lbl');
    eloLbl.textContent = 'ELO';
    eloRow.appendChild(eloEl); eloRow.appendChild(eloLbl);
    bodyEl.appendChild(nmEl); bodyEl.appendChild(idEl); bodyEl.appendChild(eloRow);
    rowEl.appendChild(avEl); rowEl.appendChild(bodyEl);
    txtLayer.appendChild(rowEl);
    if (viewBlockedByMe) {
      const bl = el('div','fx-blocked-tag');
      bl.textContent = 'ОН ЗАБЛОКИРОВАН У ВАС';
      txtLayer.appendChild(bl);
    }
  }
  card.appendChild(txtLayer);
  // оверлей для забаненного
  var _bannedOverlay = null;
  if (isBannedView) {
    const avImg = card.querySelector('img');
    if (avImg) avImg.style.filter = 'grayscale(1) brightness(.6)';
    const ov = el('div', 'glass banned-overlay fx-banned-overlay', '');
    ov.dataset.place = 'profile-ban';
    _bannedOverlay = ov;
    const big = el('div', 'banned-big', 'Игрок Заблокирован');
    ov.appendChild(big);
    const det = el('div',''); det.style.cssText = 'font-size:13px;color:var(--muted);display:none;overflow-wrap:anywhere';
    det.textContent = viewActiveBan ? ('Причина: ' + (viewActiveBan.reason || 'не указана') + ' · Срок: ' + (viewActiveBan.expires_at ? ('до ' + new Date(viewActiveBan.expires_at * 1000).toLocaleString('ru-RU')) : 'навсегда')) : 'Причина не указана.';
    const detBtn = el('button', 'btn glass inline compact', 'ПОДРОБНОСТИ');
    detBtn.addEventListener('click', () => { det.style.display = det.style.display === 'none' ? '' : 'none'; });
    ov.appendChild(detBtn); ov.appendChild(det);
    ov.addEventListener('click', (e) => e.stopPropagation());
    card.appendChild(ov);
  }
  root.appendChild(card);

  // Баланс F (монеты, покупка через менеджера)
  {
    const balSrc = (viewUser && viewUser.balance_f !== undefined ? viewUser.balance_f : (state.user && state.user.balanceF));
    if (balSrc !== undefined && balSrc !== null) {
      const bal = el('div', 'glass fx-balance');
      const coin = el('div','f-coin fx-balance-coin','F');
      const v = el('span','fx-balance-val'); v.textContent = String(balSrc || 0); v.dataset.balanceF = '1';
      const lbl = el('div','fx-balance-lbl');
      lbl.textContent = 'Flare Coins · покупка через @FlareFaceitManager';
      bal.appendChild(coin); bal.appendChild(v); bal.appendChild(lbl);
      root.appendChild(bal);
    }
  }

  // плитки K/D / Побед / Матчей / ELO
  const tiles = el('div', 'fx-stat-grid');
  const kd = u.kd == null ? '—' : u.kd;
  const wins = u.winrate != null ? (Math.round(u.winrate) + '%') : (u.wins == null ? '—' : u.wins);
  const matches = u.matches == null ? '—' : u.matches;
  const eloVal = u.elo == null ? '—' : u.elo;
  tiles.appendChild(statTile(icon('bolt',20), 'K/D', kd));
  tiles.appendChild(statTile(icon('trophy',20), '% побед', wins));
  tiles.appendChild(statTile(icon('play',20), 'Матчей', matches));
  tiles.appendChild(statTile(icon('star',20), 'ELO', eloVal, 'elo-gradient'));
  root.appendChild(tiles);

  // Сводка аккаунта: панели всегда открыты
  if (!DEMO && !viewUser) {
    root.appendChild(makeSection('Статистика'));
    const openCard = (label, build) => {
      const c = openPanelSheet(label);
      build(c);
      root.appendChild(c);
    };
    openCard('Время на Flare', (c) => openTimePanel(c));
    openCard('Пиковый ELO', (c) => openPeakEloPanel(c));
    openCard('Пиковый K/D', (c) => openKdPanel(c));
    const cal = state.user.statsCalibrated;
    if (cal === false || (typeof cal === 'number' && cal < 10)) {
      const done = Math.max(0, Math.min(10, typeof cal === 'number' ? cal : 0));
      const calCard = el('div','glass fx-calib');
      const calHead = el('div','fx-calib-head');
      const calTitle = el('div','fx-calib-title'); calTitle.textContent = 'Калибровка';
      const calBadge = el('div','fx-calib-badge'); calBadge.textContent = done + ' / 10';
      calHead.appendChild(calTitle); calHead.appendChild(calBadge);
      calCard.appendChild(calHead);
      const calSub = el('div','fx-calib-sub'); calSub.textContent = 'Осталось игр до рейтинга: ' + (10 - done);
      calCard.appendChild(calSub);
      const calBar = el('div','fx-calib-bar');
      const calFill = el('span'); calFill.style.width = (done * 10) + '%';
      calBar.appendChild(calFill);
      calCard.appendChild(calBar);
      const calSteps = el('div','fx-calib-steps');
      for (let i = 0; i < 10; i++) {
        const st = el('span', i < done ? 'done' : '');
        calSteps.appendChild(st);
      }
      calCard.appendChild(calSteps);
      root.appendChild(calCard);
    }
  }

  // Карты
  root.appendChild(makeSection('Карты'));
  const mkMapCard = function(mapName, games, winsN, pct) {
    const losses = Math.max(0, games - winsN);
    const cardM = el('div','glass fx-map-card');
    const img = el('img','fx-map-bg');
    img.src = 'assets/maps/' + String(mapName || '').toLowerCase() + '.jpg';
    img.alt = mapName; img.loading = 'lazy';
    img.onerror = () => { img.style.display = 'none'; };
    cardM.appendChild(img);
    cardM.appendChild(el('div','fx-map-shade'));
    const body = el('div','fx-map-body');
    const top = el('div','fx-map-top');
    const nm = el('div','fx-map-name'); nm.textContent = String(mapName || '—').toUpperCase();
    const pctEl = el('div','fx-map-pct'); pctEl.textContent = Math.round(pct) + '%';
    top.appendChild(nm); top.appendChild(pctEl);
    body.appendChild(top);
    const meta = el('div','fx-map-meta'); meta.textContent = games + ' игр · W ' + winsN + ' / L ' + losses;
    body.appendChild(meta);
    const barW = el('div','fx-map-bar');
    const bar = el('span'); bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    barW.appendChild(bar);
    body.appendChild(barW);
    cardM.appendChild(body);
    return cardM;
  };
  if (DEMO) {
    const mapGrid = el('div','fx-map-grid');
    [['Mirage',62,40],['Inferno',54,32],['Dust2',48,28]].forEach(function(item) {
      const pct = item[1], games = item[2];
      mapGrid.appendChild(mkMapCard(item[0], games, Math.round(games * pct / 100), pct));
    });
    root.appendChild(mapGrid);
  } else if (u.mapStats && u.mapStats.length) {
    const mapGrid = el('div','fx-map-grid');
    u.mapStats.forEach(function(ms) {
      const pct = ms.winrate || 0;
      const games = ms.matches || 0;
      const winsN = ms.wins != null ? ms.wins : Math.round(games * pct / 100);
      mapGrid.appendChild(mkMapCard(ms.map, games, winsN, pct));
    });
    root.appendChild(mapGrid);
  } else {
    root.appendChild(emptyState(icon('map',32), 'Нет данных'));
  }

  if (!viewUser) {
  // баннеры настроек
  root.appendChild(makeSection('Настройки'));
  const FRAME_NAMES = { orange:'Оранжевый', white:'Белый', gray:'Серый', green:'Зелёный', blue:'Синий', red:'Красный', aurora:'Аврора', phoenix:'Феникс', dragon:'Дракон', diamond:'Алмаз', imperial:'Империал' };
  const openPS = (mode) => { state.psettingMode = mode; showScreen('psettings'); };
  const settings = [
    { icon: icon('globe',22), title: 'Язык', sub: state.user.lang === 'en' ? 'English' : 'Русский', action: () => openPS('lang') },
    { icon: icon('camera',22), title: 'Аватар', sub: 'Поставить фото или анимацию', action: () => openPS('avatar') },
    { icon: icon('palette',22), title: 'Цвет обводки', sub: FRAME_NAMES[state.user.equipped_frame_color || 'orange'] || 'Оранжевый', action: () => openPS('frame') },
    { icon: icon('palette',22), title: 'Фон профиля', sub: state.user.equipped_bg || 'По умолчанию', action: () => openPS('bg') },
    { icon: icon('flag',22), title: 'Мои заявки', sub: 'Жалобы и тикеты', action: () => showScreen('support') }
  ];
  settings.forEach(s => {
    const b = banner({ icon: s.icon, title: s.title, sub: s.sub });
    b.querySelector('.chev').innerHTML = icon('chevron-right',18);
    if (s.action) b.addEventListener('click', s.action);
    root.appendChild(b);
  });
  } else {
    // Действия с чужим профилем: жалоба / ЛС / блокировка (+ хелперские)
    root.appendChild(makeSection('Действия'));
    const actBox = el('div','glass',''); actBox.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:8px';
    const mkAct = (label, cls, fn) => { const b = el('button','btn ' + cls, label); b.addEventListener('click', fn); actBox.appendChild(b); return b; };
    // --- жалоба: мини-форма (причина, комментарий, скриншот по желанию) ---
    const reportForm = el('div',''); reportForm.style.cssText = 'display:none;flex-direction:column;gap:8px';
    const repReason = el('input','input',''); repReason.placeholder = 'Причина жалобы *';
    const repComment = el('textarea','input',''); repComment.placeholder = 'Комментарий (необязательно)'; repComment.style.cssText = 'min-height:64px;resize:none';
    const repAttach = attachFileEl({accept:'image/*', label:'Прикрепить скриншот', maxMB:10});
    const repSubmit = el('button','btn primary','ОТПРАВИТЬ ЖАЛОБУ');
    repSubmit.addEventListener('click', async () => {
      const reason = repReason.value.trim();
      if (!reason) { toast('Укажите причину жалобы'); return; }
      repSubmit.disabled = true;
      try {
        let shot = null;
        if (repAttach.getFile()) {
          const up = await uploadImageFile(repAttach.getFile());
          if (up.status === 200 && up.body.ok) shot = up.body.url; else { toastError(up.body); repSubmit.disabled = false; return; }
        }
        const r = await api('POST','/api/complaints',{target_id: u.tgId, reason, comment: repComment.value.trim() || null, screenshot: shot});
        if (r.status === 200 && r.body.ok) { toast('Жалоба отправлена', 'success'); reportForm.style.display = 'none'; }
        else toastError(r.body);
      } catch(e){ toast('Ошибка соединения'); }
      repSubmit.disabled = false;
    });
    reportForm.appendChild(repReason); reportForm.appendChild(repComment); reportForm.appendChild(repAttach.root); reportForm.appendChild(repSubmit);
    mkAct('ПОЖАЛОВАТЬСЯ НА ИГРОКА','glass', () => { reportForm.style.display = reportForm.style.display === 'none' ? 'flex' : 'none'; });
    actBox.appendChild(reportForm);
    if (!isBannedView) mkAct('НАПИСАТЬ В ЛИЧНЫЕ СООБЩЕНИЯ','primary', async () => {
      try { const r = await api('POST','/api/dm/open', {user_id: u.tgId}); if (r.status === 200 && r.body.ok) { state.currentDm = r.body.thread_id; state.currentDmOther = {telegram_id: u.tgId, nick: u.name, avatar: u.avatar, level: u.level, is_banned: !!u.is_banned}; state.profileViewId = null; showScreen('dmchat'); } else toastError(r.body); } catch(e){ toast('Ошибка соединения'); }
    });
    const blockBtn = el('button','btn glass', viewBlockedByMe ? 'РАЗБЛОКИРОВАТЬ' : 'ЗАБЛОКИРОВАТЬ');
    blockBtn.addEventListener('click', async () => {
      blockBtn.disabled = true;
      try {
        const r = viewBlockedByMe ? await api('POST','/api/blocks/unblock',{target_id: u.tgId}) : await api('POST','/api/blocks',{target_id: u.tgId});
        if (r.status === 200 && r.body.ok) { toast(viewBlockedByMe ? 'Разблокировано' : 'Пользователь заблокирован', 'success'); SCREEN_RENDERERS.profile(); }
        else { toastError(r.body); blockBtn.disabled = false; }
      } catch(e){ toast('Ошибка соединения'); blockBtn.disabled = false; }
    });
    actBox.appendChild(blockBtn);
    // --- хелперские действия ---
    const isStaffViewer = ['helper','admin','developer'].includes(state.role);
    if (isStaffViewer && !isBannedView) {
      const armed = (btn, label, fn) => btn.addEventListener('click', async () => {
        if (!btn._armed) { btn._armed = true; btn.textContent = 'ТОЧНО?'; setTimeout(() => { btn._armed = false; btn.textContent = label; }, 4000); return; }
        btn.disabled = true;
        try { await fn(); } catch(e){ toast('Ошибка соединения'); }
        btn.disabled = false; btn._armed = false; btn.textContent = label;
      });
      mkAct('ВЫЗВАТЬ НА ПРОВЕРКУ ЧИТОВ','glass', () => {
        formSheet({ title: 'Вызов на проверку читов', fields: [{key: 'discord', label: 'Discord игрока (необязательно)', placeholder: 'Например, username#1234'}], confirmLabel: 'ВЫЗВАТЬ', onSubmit: async (vals) => {
          const r = await api('POST','/api/cheat_checks',{target_id: u.tgId, discord: (vals.discord || '').trim()});
          if (r.status === 200 && r.body.ok) toast('Игрок вызван на проверку', 'success');
          else { toastError(r.body); throw new Error('no'); }
        }});
      });
      const banDur = chipRow([['hour','1 час'],['day','1 день'],['7d','7 дней'],['30d','30 дней'],['permanent','Навсегда']], 'day');
      const banBtn = el('button','btn danger','ЗАБАНИТЬ'); actBox.appendChild(banBtn);
      banBtn.addEventListener('click', () => {
        formSheet({ title: 'Бан игрока', danger: true, armConfirm: true, confirmLabel: 'ЗАБАНИТЬ', chips: banDur, extraEl: banDur.el, fields: [{key: 'reason', label: 'Причина бана *', placeholder: 'Причина бана *', multiline: true}], onSubmit: async (vals) => {
          const reason = (vals.reason || '').trim();
          if (!reason) { toast('Укажите причину'); throw new Error('no'); }
          const r = await api('POST','/api/bans',{target_id: u.tgId, reason, duration: vals._chip || 'day'});
          if (r.status === 200 && r.body.ok) { toast('Игрок забанен', 'success'); SCREEN_RENDERERS.profile(); }
          else { toastError(r.body); throw new Error('no'); }
        }});
      });
      const muteDur = chipRow([['hour','1 час'],['day','1 день'],['7d','7 дней'],['30d','30 дней']], 'day');
      const muteBtn = el('button','btn glass','ЗАМУТИТЬ'); actBox.appendChild(muteBtn);
      muteBtn.addEventListener('click', () => {
        formSheet({ title: 'Мут игрока', armConfirm: true, confirmLabel: 'ЗАМУТИТЬ', chips: muteDur, extraEl: muteDur.el, fields: [{key: 'reason', label: 'Причина мута *', placeholder: 'Причина мута *', multiline: true}], onSubmit: async (vals) => {
          const reason = (vals.reason || '').trim();
          if (!reason) { toast('Укажите причину'); throw new Error('no'); }
          const r = await api('POST','/api/mutes',{target_id: u.tgId, reason, duration: vals._chip || 'day'});
          if (r.status === 200 && r.body.ok) { toast('Игрок замучен', 'success'); SCREEN_RENDERERS.profile(); }
          else { toastError(r.body); throw new Error('no'); }
        }});
      });
    }
    // ЧСП: кнопка рядом с «Забанить» для ролей из config chsp_roles (по умолчанию admin/developer)
    if (isStaffViewer) {
      const chspSlot = el('div',''); chspSlot.id = 'profile-chsp-slot'; chspSlot.style.cssText = 'display:flex;flex-direction:column;gap:8px';
      actBox.appendChild(chspSlot);
      (async () => {
        let roles = (state._config && state._config.chsp_roles) || ['admin','developer'];
        try { const {body} = await api('GET','/api/config'); if (body && body.ok && body.config && body.config.chsp_roles) { roles = body.config.chsp_roles; state._config = body.config; } } catch(e){}
        const rank = {player:0, helper:1, admin:2, developer:3};
        const canChsp = roles.some(r => (rank[state.role]||0) >= (rank[r]||99));
        if (!canChsp) return;
        if (viewChsp && viewChsp.active) {
          const lb = el('button','btn danger','СНЯТЬ ЧСП');
          lb.addEventListener('click', async () => {
            if (!lb._armed) { lb._armed = true; lb.textContent = 'ТОЧНО СНЯТЬ?'; setTimeout(() => { lb._armed = false; lb.textContent = 'СНЯТЬ ЧСП'; }, 4000); return; }
            lb.disabled = true;
            try { const r = await api('POST','/api/chsp/' + u.tgId + '/lift',{decision:'lift'}); if (r.status === 200 && r.body.ok) { toast('ЧСП снят', 'success'); SCREEN_RENDERERS.profile(); } else { toastError(r.body); lb.disabled = false; } } catch(e){ toast('Ошибка соединения'); lb.disabled = false; }
          });
          chspSlot.appendChild(lb);
        } else {
          const cb = el('button','btn danger','ЧСП');
          const form = el('div',''); form.style.cssText = 'display:none;flex-direction:column;gap:8px';
          const ta = el('textarea','input',''); ta.placeholder = 'Причина ЧСП (минимум 10 символов) *'; ta.style.cssText = 'min-height:64px;resize:none';
          const swRow = el('label',''); swRow.style.cssText = 'display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;cursor:pointer';
          const swInp = el('input','',''); swInp.type = 'checkbox'; swInp.style.cssText = 'width:20px;height:20px;accent-color:var(--accent)';
          const swTxt = el('span',''); swTxt.textContent = 'Без возможности обжалования';
          swRow.appendChild(swInp); swRow.appendChild(swTxt);
          const cf = el('button','btn danger','ВЫДАТЬ ЧСП');
          cf.addEventListener('click', async () => {
            const reason = ta.value.trim();
            if (reason.length < 10) { toast('Причина должна быть не короче 10 символов'); return; }
            if (!cf._armed) { cf._armed = true; cf.textContent = 'ВЫ УВЕРЕНЫ?'; setTimeout(() => { cf._armed = false; cf.textContent = 'ВЫДАТЬ ЧСП'; }, 5000); return; }
            cf.disabled = true;
            try { const r = await api('POST','/api/chsp',{target_id: u.tgId, reason, allow_appeal: !swInp.checked}); if (r.status === 200 && r.body.ok) { toast('Игрок внесён в ЧСП', 'success'); SCREEN_RENDERERS.profile(); } else { toastError(r.body); cf.disabled = false; cf._armed = false; cf.textContent = 'ВЫДАТЬ ЧСП'; } } catch(e){ toast('Ошибка соединения'); cf.disabled = false; }
          });
          form.appendChild(ta); form.appendChild(swRow); form.appendChild(cf);
          cb.addEventListener('click', () => { form.style.display = form.style.display === 'none' ? 'flex' : 'none'; });
          chspSlot.appendChild(cb); chspSlot.appendChild(form);
        }
      })();
    }
    root.appendChild(actBox);
    const back = el('button','btn','НАЗАД');
    back.style.marginTop = '8px';
    back.addEventListener('click', () => { state.profileViewId = null; showScreen(state.prevScreen || 'home'); });
    root.appendChild(back);
  }
};

// ---------- экран: ЧСП (полноэкранное окно, навигации нет) ----------
SCREEN_RENDERERS.chsp = function () {
  const root = $('screen-chsp');
  root.innerHTML = '';
  const info = state.chsp || {};
  const wrapBanner = el('div','chsp-banner');
  const core = el('div','chsp-banner-core');
  const title = el('div',''); title.style.cssText = 'font-weight:900;font-size:22px;text-align:center;line-height:1.35';
  title.textContent = 'Вас занесли в чёрный список проекта (ЧСП)';
  core.appendChild(title);
  const rl = el('div',''); rl.style.cssText = 'font-size:12px;color:var(--muted);text-align:center;margin-top:14px'; rl.textContent = 'Причина:';
  const rv = el('div',''); rv.style.cssText = 'font-weight:700;overflow-wrap:anywhere;text-align:center;line-height:1.5;margin-top:4px'; rv.textContent = info.reason || '—';
  core.appendChild(rl); core.appendChild(rv);
  const noAppeal = info.allow_appeal === false;
  const hasAppeal = !!info.appeal_ticket_id && (info.appeal_status === 'open' || info.appeal_status === 'in_progress');
  if (hasAppeal || info.appeal_ticket_id) {
    const b = banner({ icon: icon('chat',22), title: 'Моя заявка', sub: 'Обжалование ЧСП · ' + (info.appeal_status || '') });
    b.style.cursor = 'pointer'; b.style.marginTop = '14px';
    b.addEventListener('click', () => { state.currentTicket = info.appeal_ticket_id; showScreen('ticket'); });
    core.appendChild(b);
  }
  if (noAppeal) {
    const b = banner({ icon: icon('lock',22), title: 'Обжаловать бан', sub: 'Без возможности обжалования' });
    b.style.opacity = '0.55'; b.style.filter = 'grayscale(1)'; b.style.marginTop = '14px'; b.style.cursor = 'pointer';
    b.addEventListener('click', () => {
      const ov = el('div',''); ov.style.cssText = 'position:fixed;inset:0;z-index:500;background:rgba(6,5,7,.96);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center';
      const big = el('div',''); big.style.cssText = 'font-weight:900;font-size:26px;line-height:1.3;color:var(--red);max-width:480px';
      big.textContent = 'БЕЗ ВОЗМОЖНОСТИ ОБЖАЛОВАНИЯ ЧСП';
      const sub2 = el('div',''); sub2.style.cssText = 'font-size:14px;color:var(--muted);line-height:1.55;max-width:440px';
      sub2.textContent = 'Решение о внесении в чёрный список проекта окончательное и обжалованию не подлежит. Новые заявки по этому аккаунту не принимаются.';
      const cb = el('button','btn primary inline','ПОНЯТНО');
      cb.addEventListener('click', () => ov.remove());
      ov.appendChild(big); ov.appendChild(sub2); ov.appendChild(cb);
      ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
      document.body.appendChild(ov);
    });
    core.appendChild(b);
  } else if (info.can_appeal) {
    const b = banner({ icon: icon('flag',22), title: 'Обжаловать бан', sub: 'Заявка уходит админам и разработчикам' });
    b.style.cursor = 'pointer'; b.style.marginTop = '14px';
    b.addEventListener('click', async () => {
      try {
        const r = await api('POST','/api/tickets',{target:'admin', category:'Обжалование ЧСП', title:'Обжалование ЧСП', message:'Прошу пересмотреть ЧСП'});
        if (r.status === 200 && r.body.ok) {
          state.currentTicket = r.body.ticket_id;
          toast('Заявка создана', 'success');
          showScreen('ticket');
        } else toastError(r.body);
      } catch(e){ toast('Ошибка соединения'); }
    });
    core.appendChild(b);
  }
  const sw = banner({ icon: icon('user',22), title: 'Сменить аккаунт', sub: 'Откройте приложение с другого аккаунта Telegram' });
  sw.style.cursor = 'pointer'; sw.style.marginTop = '10px';
  sw.addEventListener('click', () => {
    toast('Откройте приложение с другого аккаунта Telegram', 'success');
    try { if (tg && tg.close) tg.close(); } catch(e){}
  });
  core.appendChild(sw);
  wrapBanner.appendChild(core);
  root.appendChild(wrapBanner);
};

// ---------- экран: Настройки профиля ----------
SCREEN_RENDERERS.psettings = async function () {
  const root = $('screen-psettings');
  root.innerHTML = '';
  const mode = state.psettingMode || 'lang';
  const titles = { lang: 'Язык', avatar: 'Аватар', deco: 'Украшение аватара', frame: 'Цвет обводки', bg: 'Фон профиля' };
  root.appendChild(el('div', 'screen-title', titles[mode] || 'Настройки'));
  const back = el('button','btn glass','НАЗАД'); back.style.marginTop = '8px';
  back.addEventListener('click', () => showScreen('profile'));
  const finish = () => { root.appendChild(back); };
  const applyUpd = async (fields) => {
    const r = await api('POST','/api/user/update', fields);
    if (r.status === 200 && r.body.ok) { Object.assign(state.user, fields); if (fields.avatar !== undefined) state.user.avatar = fields.avatar; if (fields.lang) { document.documentElement.lang = fields.lang; setTimeout(applyLangPass, 30); } toast('Сохранено', 'success'); return true; }
    toastError(r.body); return false;
  };
  if (DEMO) { root.appendChild(emptyState(icon('shield',32), 'Демо-режим')); finish(); return; }
  let catalog = state._catalog;
  if (!catalog) {
    try { const {body} = await api('GET','/api/profile/catalog'); if (body && body.ok) { catalog = body; state._catalog = body; } } catch(e){}
  }
  const isPremium = !!(catalog && catalog.premium) || (state.user.premium_until && state.user.premium_until > Math.floor(Date.now()/1000));
  if (mode === 'lang') {
    [['ru','Русский'],['en','English']].forEach(([code,label]) => {
      const b = banner({ icon: icon('globe',22), title: label, sub: (state.user.lang === code ? 'Выбран' : ''), noChevron: true });
      const ch = b.querySelector('.chev'); if (ch) ch.remove();
      b.style.cursor = 'pointer';
      b.addEventListener('click', async () => { if (await applyUpd({lang: code})) SCREEN_RENDERERS.psettings(); });
      root.appendChild(b);
    });
  } else if (mode === 'avatar') {
    const prev = el('div','glass',''); prev.style.cssText = 'padding:18px;display:flex;flex-direction:column;align-items:center;gap:14px';
    const curAv = avatarEl(state.user, 96);
    prev.appendChild(curAv);
    const curName = el('div',''); curName.style.cssText = 'font-size:13px;color:var(--muted);text-align:center';
    curName.textContent = 'Сейчас на аватаре: ' + (state.user.avatar || 'иконка по умолчанию');
    prev.appendChild(curName);
    const hint = el('div',''); hint.style.cssText = 'font-size:12px;color:var(--muted);text-align:center;line-height:1.5';
    hint.textContent = 'Выберите обычное фото или анимированную аватарку. После загрузки применяется автоматически. Картинка — всем; анимация — только с премиумом.';
    prev.appendChild(hint);
    const mkUpload = (accept, label, hintTxt, maxMB, btnLabel, animate) => {
      const card = el('div','glass',''); card.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:10px;width:100%';
      if (animate && !isPremium) {
        const lock = el('div',''); lock.style.cssText = 'font-size:13px;font-weight:700;color:var(--amber);text-align:center';
        lock.textContent = 'Нужен Flare Premium — анимированные аватары доступны только с премиумом';
        const openShop = el('button','btn glass','ОТКРЫТЬ МАГАЗИН');
        openShop.style.cssText = 'padding:14px 16px;font-size:15px;border-radius:18px;width:100%';
        openShop.addEventListener('click', () => showScreen('shop'));
        card.appendChild(lock); card.appendChild(openShop);
        return card;
      }
      const att = attachFileEl({accept: accept, label: label, maxMB: maxMB, hint: hintTxt});
      const up = el('button','btn primary', btnLabel);
      up.style.cssText = 'padding:16px;font-size:16px;border-radius:18px;width:100%';
      up.addEventListener('click', async () => {
        const f = att.getFile(); if (!f) { toast('Выберите файл'); return; }
        up.disabled = true;
        try {
          const res = await uploadMediaFile(f, '/api/avatar/upload');
          if (res.status === 200 && res.body.ok && await applyUpd({avatar: res.body.url})) SCREEN_RENDERERS.psettings();
          else if (res.status !== 200 || !res.body.ok) toastError(res.body);
        } catch(e){ toast('Ошибка соединения'); }
        up.disabled = false;
      });
      card.appendChild(att.root); card.appendChild(up);
      return card;
    };
    prev.appendChild(mkUpload('image/png,image/jpeg,image/webp', 'Загрузить фото (JPG/PNG/WEBP)', 'До 10 МБ. Обычная аватарка, без премиума', 10, 'ЗАГРУЗИТЬ ОБЫЧНУЮ АВАТАР', false));
    prev.appendChild(mkUpload('image/gif,video/mp4', 'Анимированный аватар (GIF/MP4)', 'До 15 МБ и 10 секунд · только Flare Premium', 15, 'ЗАГРУЗИТЬ АНИМИРОВАННУЮ АВАТАР', true));
    const note = el('div',''); note.style.cssText = 'font-size:11px;color:var(--muted);text-align:center;line-height:1.4';
    note.textContent = 'Применение автоматическое после загрузки: новое фото/анимация сразу видно в плашке, профиле и рейтинге.';
    prev.appendChild(note);
    root.appendChild(prev);
  } else if (mode === 'deco') {
    const decos = (catalog && catalog.decos) || [];
    if (catalog && catalog.decos) { window.__DECOR_MAP__ = window.__DECOR_MAP__ || {}; catalog.decos.forEach(d => { if (d.file) { window.__DECOR_MAP__[d.id] = d.file; window.__DECOR_MAP__[d.name] = d.file; } }); }
    if (!decos.length) {
      root.appendChild(emptyState(icon('palette',32), 'Украшения пока недоступны: в репозитории нет файлов украшений (нужны assets/decorations/*)'));
    } else {
      const owned = (catalog && catalog.owned) || [];
      const g = el('div','grid2','');
      decos.forEach(dc => {
        const dcId = dc.id || dc.name;
        const c = el('div','glass',''); c.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center';
        const prevWrap = el('div',''); prevWrap.style.cssText = 'position:relative';
        prevWrap.appendChild(avatarEl(Object.assign({}, state.user, {equipped_deco: dcId}), 72));
        c.appendChild(prevWrap);
        const nm = el('div',''); nm.style.cssText = 'font-weight:700;font-size:14px'; nm.textContent = (dc.name || dcId) + (dc.premium ? ' · Premium' : '');
        c.appendChild(nm);
        const isOwned = owned.includes(dcId) || owned.includes(dc.name);
        const isEquipped = state.user.equipped_deco === dcId || state.user.equipped_deco === dc.name;
        if (dc.premium && !isOwned && !isPremium) {
          const buy = el('button','btn glass inline compact','КУПИТЬ'); buy.style.alignSelf = 'center';
          buy.addEventListener('click', () => openPurchaseSheet('Украшение «' + (dc.name||dcId) + '»', '100', {kind:'deco', item: (dc.id||dcId), after: () => SCREEN_RENDERERS.shop()}));
          c.appendChild(buy);
        } else {
          const b = el('button','btn ' + (isEquipped ? 'glass' : 'primary') + ' inline compact', isEquipped ? 'СНЯТЬ' : 'НАДЕТЬ'); b.style.alignSelf = 'center';
          b.addEventListener('click', async () => { if (await applyUpd({equipped_deco: isEquipped ? '' : dcId})) SCREEN_RENDERERS.psettings(); });
          c.appendChild(b);
        }
        g.appendChild(c);
      });
      root.appendChild(g);
    }
  } else if (mode === 'frame') {
    const frames = (catalog && catalog.frames) || [];
    const owned = (catalog && catalog.owned) || [];
    const g = el('div','grid2','');
    frames.forEach(fr => {
      const c = el('div','glass',''); c.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center';
      c.appendChild(avatarEl(Object.assign({}, state.user, {equipped_frame_color: fr.key}), 64));
      const nm = el('div',''); nm.style.cssText = 'font-weight:700;font-size:14px'; nm.textContent = (fr.name || fr.key) + (fr.premium ? ' · Premium' : '');
      c.appendChild(nm);
      const locked = fr.premium && !isPremium && !owned.includes(fr.key);
      if (locked) {
        const buy = el('button','btn glass inline compact','КУПИТЬ'); buy.style.alignSelf = 'center';
        buy.addEventListener('click', () => openPurchaseSheet('Обводка «' + (fr.name||fr.key) + '»', '199', {kind:'frame', item: (fr.key||frKey), after: () => SCREEN_RENDERERS.shop()}));
        c.appendChild(buy);
      } else {
        const isCur = (state.user.equipped_frame_color || 'orange') === fr.key;
        const b = el('button','btn ' + (isCur ? 'glass' : 'primary') + ' inline compact', isCur ? 'ВЫБРАНО' : 'ВЫБРАТЬ'); b.style.alignSelf = 'center'; b.disabled = isCur;
        b.addEventListener('click', async () => { if (await applyUpd({equipped_frame_color: fr.key})) SCREEN_RENDERERS.psettings(); });
        c.appendChild(b);
      }
      g.appendChild(c);
    });
    root.appendChild(g);
  } else if (mode === 'bg') {
    const presets = (catalog && catalog.backgrounds) || [{key:'default'},{key:'neon'},{key:'fire'},{key:'aurora'},{key:'ice'}];
    const g = el('div','grid2','');
    presets.forEach(pr => {
      const c = el('div','glass',''); c.style.cssText = 'padding:10px;display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center';
      const sw = el('div',''); sw.style.cssText = 'width:100%;aspect-ratio:16/9;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06)';
      const BG_GRADS = { neon: 'linear-gradient(120deg, rgba(6,5,7,.88), rgba(168,85,247,.35)), linear-gradient(135deg,#7c3aed,#06b6d4)', fire: 'linear-gradient(120deg, rgba(6,5,7,.88), rgba(234,88,12,.35)), linear-gradient(135deg,#dc2626,#f97316)', aurora: 'linear-gradient(120deg, rgba(6,5,7,.88), rgba(52,211,153,.3)), linear-gradient(135deg,#059669,#22d3ee)', ice: 'linear-gradient(120deg, rgba(6,5,7,.88), rgba(125,211,252,.3)), linear-gradient(135deg,#38bdf8,#e0f2fe)', default: 'linear-gradient(135deg, rgba(255,122,26,.14), rgba(255,255,255,.03) 55%, rgba(0,0,0,.25))' };
      if (pr.key && BG_GRADS[pr.key]) sw.style.backgroundImage = BG_GRADS[pr.key];
      c.appendChild(sw);
      const nm = el('div',''); nm.style.cssText = 'font-weight:700;font-size:14px'; nm.textContent = pr.key === 'default' ? 'По умолчанию' : pr.key;
      c.appendChild(nm);
      const isCur = (state.user.equipped_bg || '') === pr.key || (!state.user.equipped_bg && pr.key === 'default');
      const b = el('button','btn ' + (isCur ? 'glass' : 'primary') + ' inline compact', isCur ? 'ВЫБРАНО' : 'ВЫБРАТЬ'); b.style.alignSelf = 'center'; b.disabled = isCur;
      b.addEventListener('click', async () => { if (await applyUpd({equipped_bg: pr.key === 'default' ? '' : pr.key})) SCREEN_RENDERERS.psettings(); });
      c.appendChild(b);
      g.appendChild(c);
    });
    root.appendChild(g);
    root.appendChild(makeSection('Свой фон (анимированный баннер)'));
    const upCard = el('div','glass',''); upCard.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:8px';
    const myRank = (state.user && state.user.ratingRank) || null;
    const hint = el('div',''); hint.style.cssText = 'font-size:12px;color:var(--muted);line-height:1.5';
    hint.textContent = 'GIF или MP4 до 10 секунд и 15 МБ. Доступно только тем, кто вошёл в топ-50 (вход в топы: 6–10 лвл).' + (myRank ? (' Твоё место: ' + myRank) : '');
    if (!myRank || myRank > 50) hint.style.color = 'var(--red)';
    upCard.appendChild(hint);
    const bgAttach = attachFileEl({accept:'image/gif,video/mp4', label:'Прикрепить фон', maxMB:15, hint:'GIF или MP4 до 10 секунд и 15 МБ — только с премиумом'});
    const btn = el('button','btn primary','ЗАГРУЗИТЬ СВОЙ ФОН');
    btn.addEventListener('click', async () => {
      const f = bgAttach.getFile(); if (!f) { toast('Выберите файл'); return; }
      btn.disabled = true;
      try {
        const up = await uploadMediaFile(f, '/api/bg/upload');
        if (up.status === 200 && up.body.ok && await applyUpd({equipped_bg: up.body.url})) SCREEN_RENDERERS.psettings();
        else if (up.status !== 200 || !up.body.ok) toastError(up.body);
      } catch(e){ toast('Ошибка соединения'); }
      btn.disabled = false;
    });
    upCard.appendChild(bgAttach.root); upCard.appendChild(btn);
    root.appendChild(upCard);
  }
  finish();
};

// ---------- экран: Промокод ----------
SCREEN_RENDERERS.promo = async function () {
  const root = $('screen-promo');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Промокод'));
  if (DEMO) { root.appendChild(emptyState(icon('gift',32), 'Демо-режим')); return; }
  const card = el('div','glass','');
  card.style.cssText = 'padding:20px;display:flex;flex-direction:column;gap:12px';
  const hint = el('div',''); hint.style.cssText = 'font-size:13px;color:var(--muted);line-height:1.5';
  hint.textContent = 'Введите код из рассылки или от администрации — награда применится сразу.';
  card.appendChild(hint);
  const inp = el('input','input','');
  inp.id = 'promo-code-input';
  inp.placeholder = 'ПРОМОКОД';
  inp.style.cssText = 'text-transform:uppercase;text-align:center;font-size:20px;font-weight:800;letter-spacing:.14em;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;padding:16px 12px';
  inp.setAttribute('autocapitalize', 'characters');
  inp.setAttribute('autocomplete', 'off');
  card.appendChild(inp);
  const result = el('div',''); result.style.cssText = 'display:none';
  if (state._promoSuccess) { result.style.cssText = 'padding:14px;border-radius:16px;border:1.5px solid rgba(52,211,153,.55);background:rgba(52,211,153,.13);color:var(--green);font-weight:800;text-align:center;line-height:1.5'; result.textContent = state._promoSuccess; }
  card.appendChild(result);
  const btn = el('button','btn primary','АКТИВИРОВАТЬ');
  btn.addEventListener('click', async () => {
    const code = inp.value.trim().toUpperCase();
    result.style.display = 'none';
    if (!code) { toast('Введите промокод'); return; }
    btn.disabled = true;
    try {
      const r = await api('POST', '/api/promo/apply', {code});
      result.style.display = '';
      if (r.status === 200 && r.body.ok) {
        const reward = r.body.type === 'discount' ? ('Скидка ' + r.body.value + '%') : (r.body.type === 'premium' ? ('Премиум: ' + r.body.value) : (r.body.value || 'награда'));
        result.style.cssText = 'padding:14px;border-radius:16px;border:1.5px solid rgba(52,211,153,.55);background:rgba(52,211,153,.13);color:var(--green);font-weight:800;text-align:center;line-height:1.5';
        result.textContent = 'Промокод применён! Награда: ' + reward;
        state._promoSuccess = result.textContent;
        inp.value = '';
        SCREEN_RENDERERS.promo();
      } else {
        result.style.cssText = 'padding:14px;border-radius:16px;border:1.5px solid rgba(255,74,61,.55);background:rgba(255,74,61,.12);color:var(--red);font-weight:700;text-align:center;line-height:1.5';
        result.textContent = errText(r.body);
      }
    } catch(e){
      result.style.display = '';
      result.style.cssText = 'padding:14px;border-radius:16px;border:1.5px solid rgba(255,74,61,.55);background:rgba(255,74,61,.12);color:var(--red);font-weight:700;text-align:center;line-height:1.5';
      result.textContent = 'Ошибка соединения. Повторите позже.';
    }
    btn.disabled = false;
  });
  card.appendChild(btn);
  root.appendChild(card);
  root.appendChild(makeSection('Ранее активированные'));
  try {
    const {body} = await api('GET', '/api/promo/mine');
    const items = (body && body.ok) ? (body.items || []) : [];
    if (!items.length) root.appendChild(emptyState(icon('gift',32), 'Активированных промокодов пока нет'));
    items.forEach(it => {
      const b = banner({ icon: icon('gift',22), title: it.code || '', sub: ((it.type === 'discount' ? 'Скидка ' + it.value + '%' : (it.type === 'premium' ? 'Премиум: ' + it.value : (it.value || ''))) + (it.ts ? ' · ' + new Date(it.ts * 1000).toLocaleDateString('ru-RU') : '')), noChevron: true });
      const ch = b.querySelector('.chev'); if (ch) ch.remove();
      root.appendChild(b);
    });
  } catch(e){ root.appendChild(emptyState(icon('gift',32), 'Не удалось загрузить историю')); }
};

// ---------- экран: Ещё ----------
// ---------- инфо-шторка (стеклянная панель) ----------
function openInfoSheet(title, blocks) {
  const old = $('info-sheet'); if (old) old.remove();
  const wrap = el('div',''); wrap.id = 'info-sheet';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:300;display:flex;align-items:flex-end;justify-content:center;padding:12px 12px calc(84px + var(--safe-bottom));background:rgba(0,0,0,.55)';
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  const sheet = el('div','glass','');
  sheet.style.cssText = 'width:100%;max-width:446px;max-height:70vh;overflow-y:auto;padding:18px;display:flex;flex-direction:column;gap:10px;border-color:rgba(255,179,71,.35)';
  const hRow = el('div',''); hRow.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:8px';
  const h = el('div',''); h.style.cssText = 'font-weight:800;font-size:17px'; h.textContent = title;
  const sheetX = el('button','screen-close-x static-x', icon('close', 18));
  sheetX.setAttribute('aria-label', 'Закрыть');
  sheetX.addEventListener('click', () => wrap.remove());
  hRow.appendChild(h); hRow.appendChild(sheetX);
  sheet.appendChild(hRow);
  blocks.forEach(b => {
    const blk = el('div',''); blk.style.cssText = 'padding:12px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)';
    const bt = el('div',''); bt.style.cssText = 'font-weight:800;font-size:14px;margin-bottom:4px'; bt.textContent = b.title;
    const bb = el('div',''); bb.style.cssText = 'font-size:13px;color:var(--muted);line-height:1.55;overflow-wrap:anywhere'; bb.textContent = b.text;
    blk.appendChild(bt); blk.appendChild(bb);
    sheet.appendChild(blk);
  });
  wrap.appendChild(sheet);
  document.body.appendChild(wrap);
}

const RULES_BLOCKS = [
  { title: 'Регламент 1.1 — Читы и ПО', text: 'Запрещено использовать читы, скрипты, макросы и любое стороннее ПО, дающее преимущество. Наказание: бан навсегда без права обжалования.' },
  { title: 'Регламент 1.2 — Токсичность', text: 'Запрещены оскорбления, угрозы, разжигание ненависти в чатах и тикетах. Наказание: мут от 1 часа до 7 дней, при рецидиве — бан.' },
  { title: 'Регламент 1.3 — Честная игра', text: 'Запрещены договорные матчи, сдача результатов, буст чужих аккаунтов и игра с чужого аккаунта. Наказание: обнуление ELO и бан до 30 дней.' },
  { title: 'Регламент 1.4 — Проверка читов', text: 'Игрок обязан пройти проверку (ЧСП/Discord) по требованию хелпера. Отказ или игнор = поражение и возможный бан.' },
  { title: 'Регламент 1.5 — Тикеты и поддержка', text: 'Не создавайте пустые тикеты и не спамьте в поддержке. Ложные жалобы приравниваются к токсичности.' }
];
const ABOUT_BLOCKS = [
  { title: 'Кто мы такие', text: 'FlareFaceit — мы создаём свой FACEIT внутри Telegram: мини-сайт с матчмейкингом, рейтингом, магазином и сообществом для игры Counter Flame.' },
  { title: 'Зачем мы', text: 'Чтобы играть по-честному и удобно: подбор 5v5, ELO-рейтинг, топы, проверки читов — всё в одном боте, без лишних программ.' },
  { title: 'Дисклеймер', text: 'Мы не официальный FACEIT этой игры и никак не связаны с CF FACEIT. FlareFaceit — независимый фанатский проект сообщества.' }
];

// ---------- история матчей игрока ----------
async function openMatchHistorySheet() {
  const old = $('info-sheet'); if (old) old.remove();
  const wrap = el('div',''); wrap.id = 'info-sheet';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:300;display:flex;align-items:flex-end;justify-content:center;padding:12px 12px calc(84px + var(--safe-bottom));background:rgba(0,0,0,.55)';
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  const sheet = el('div','glass','');
  sheet.style.cssText = 'width:100%;max-width:446px;max-height:76vh;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;border-color:rgba(255,179,71,.35)';
  const hRow = el('div',''); hRow.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:8px';
  const h = el('div',''); h.style.cssText = 'font-weight:800;font-size:17px'; h.textContent = 'История матчей';
  const sheetX = el('button','screen-close-x static-x', icon('close', 18));
  sheetX.setAttribute('aria-label', 'Закрыть');
  sheetX.addEventListener('click', () => wrap.remove());
  hRow.appendChild(h); hRow.appendChild(sheetX);
  sheet.appendChild(hRow);
  const box = el('div','hist-list','');
  box.appendChild(emptyState(icon('clock',28), 'Загрузка...'));
  sheet.appendChild(box);
  wrap.appendChild(sheet);
  document.body.appendChild(wrap);
  if (DEMO) { box.innerHTML = ''; box.appendChild(emptyState(icon('trophy',28), 'Демо-режим')); return; }
  try {
    const {status, body} = await api('GET','/api/me/history');
    box.innerHTML = '';
    const items = (status === 200 && body.ok) ? (body.items || []) : [];
    if (!items.length) { box.appendChild(emptyState(icon('trophy',28), 'Матчей пока нет')); return; }
    items.forEach(m => {
      const card = el('div','glass hist-card','');
      const media = el('div','hist-map','');
      const img = el('img','','');
      const mapStr = String(m.map || '');
      if (mapStr) img.src = 'assets/maps/' + mapStr.toLowerCase().replace(/\s+/g, '') + '.jpg';
      img.alt = mapStr || 'Карта'; img.loading = 'lazy'; img.decoding = 'async';
      img.onerror = () => { img.remove(); media.classList.add('hist-map-fallback'); if (!media.querySelector('.hist-fallback')) { const fb = el('span','hist-fallback'); fb.textContent = mapStr || 'Без карты'; media.insertBefore(fb, media.firstChild); } };
      media.appendChild(img);
      const badge = el('span','hist-badge ' + (m.won === true ? 'win' : (m.won === false ? 'lose' : 'neutral')));
      badge.textContent = m.won === true ? 'ПОБЕДА' : (m.won === false ? 'ПОРАЖЕНИЕ' : 'МАТЧ');
      media.appendChild(badge);
      if (m.is_test) media.appendChild(el('span','hist-test','ТЕСТ'));
      const bodyEl = el('div','hist-body');
      const head = el('div','hist-head');
      const mapName = el('div','hist-map-name'); mapName.textContent = mapStr ? mapStr.toUpperCase() : 'БЕЗ КАРТЫ';
      const matchId = el('div','hist-id'); matchId.textContent = '#' + (m.id != null ? m.id : '—');
      head.appendChild(mapName); head.appendChild(matchId);
      bodyEl.appendChild(head);
      const meta = el('div','hist-meta');
      const dateTxt = m.finished_at ? new Date(m.finished_at * 1000).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
      meta.textContent = [m.mode || 'Матч', dateTxt].filter(Boolean).join(' · ');
      bodyEl.appendChild(meta);
      const stats = el('div','hist-stats');
      if (m.kills != null || m.deaths != null) {
        const kd = el('div','hist-kd','');
        kd.appendChild(document.createTextNode('K/D '));
        const kdV = el('b','','');
        kdV.textContent = (m.kills != null ? m.kills : '—') + ' / ' + (m.deaths != null ? m.deaths : '—');
        kd.appendChild(kdV);
        stats.appendChild(kd);
      }
      const d = m.elo_delta || 0;
      const eloBox = el('div','hist-elo');
      if (m.elo_before != null && m.after_elo != null) {
        const path = el('span','hist-elo-path elo-gradient','');
        path.textContent = m.elo_before + ' → ' + m.after_elo;
        eloBox.appendChild(path);
      }
      const delta = el('span','hist-delta elo-gradient','');
      delta.textContent = (d > 0 ? '+' : '') + d + ' ELO';
      eloBox.appendChild(delta);
      stats.appendChild(eloBox);
      bodyEl.appendChild(stats);
      card.appendChild(media); card.appendChild(bodyEl);
      box.appendChild(card);
    });
  } catch(e){ box.innerHTML = ''; box.appendChild(emptyState(icon('trophy',28), 'Ошибка соединения')); }
}

// ---------- экран: Ещё ----------
SCREEN_RENDERERS.more = function () {
  const root = $('screen-more');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Ещё'));
  const items = [
    { icon: icon('chat',22), title: 'Поддержка 24/7', sub: 'Чат с оператором', action: () => showScreen('support') },
    { icon: icon('gift',22), title: 'Промокод', sub: 'Активировать код', action: () => showScreen('promo') },
    { icon: icon('clock',22), title: 'История матчей', sub: 'Все ваши матчи', action: () => openMatchHistorySheet() },
    { icon: icon('info',22), title: 'О нас', sub: 'Flare Faceit', action: () => openInfoSheet('О нас', ABOUT_BLOCKS) },
    { icon: icon('shield',22), title: 'Правила', sub: 'Регламент сервера', action: () => openInfoSheet('Правила', RULES_BLOCKS) }
  ];
  items.forEach(it => {
    const b = banner({ icon: it.icon, title: it.title, sub: it.sub });
    b.style.cursor = 'pointer';
    b.addEventListener('click', () => { if (it.action) it.action(); });
    root.appendChild(b);
  });
  // Хелперы/админка — по роли
  const isStaff = state.role === 'helper' || state.role === 'admin' || state.role === 'developer';
  if (DEMO || isStaff) {
    root.appendChild(makeSection('Для команды'));
    if (DEMO || state.role === 'helper' || state.role === 'admin' || state.role === 'developer') {
      const h = banner({ icon: icon('tools',22), title: 'Хелперы', sub: 'Панель хелпера' });
      h.addEventListener('click', () => showScreen('helper'));
      root.appendChild(h);
    }
    if (DEMO || state.role === 'admin' || state.role === 'developer') {
      const a = banner({ icon: icon('shield-check',22), title: 'Админ-панель', sub: 'Управление', primary: false });
      if (a.querySelector('.tile')) a.querySelector('.tile').style.color = 'var(--green)';
      a.addEventListener('click', () => showScreen('admin'));
      root.appendChild(a);
    }
  }

  // Версия сборки
  const ver = el('div',''); ver.style.cssText = 'font-size:11px;color:var(--muted);text-align:center;margin-top:12px;padding:8px;background:rgba(255,255,255,.04);border-radius:8px'; ver.textContent = 'build 062d07d';
  root.appendChild(ver);
};

// ---------- экран: Хелпер ----------
SCREEN_RENDERERS.helper = async function () {
  const root = $('screen-helper');
  root.innerHTML = '';
  {
    const head = el('div', ''); head.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between';
    head.appendChild(el('div', 'screen-title', 'Панель хелпера'));
    const closeX = el('button', 'icon-btn', icon('close', 18));
    closeX.style.cssText = 'cursor:pointer;color:var(--accent);background:transparent;border:none;padding:6px;flex:0 0 auto';
    closeX.setAttribute('aria-label', 'Закрыть');
    closeX.addEventListener('click', () => showScreen('more'));
    head.appendChild(closeX);
    root.appendChild(head);
  }
  if (DEMO) {
    root.appendChild(emptyState(icon('tools',32), 'Демо-режим'));
    return;
  }
  // Вкладки: Жалобы / Баны / Матчи / Функции / ЧСП / Логи
  const tab = state.helperTab || 'complaints';
  const tabsRow = el('div', 'chips', '');
  [['complaints','Жалобы'],['bans','Баны'],['archive','Матчи'],['functions','Функции'],['chsp','ЧСП'],['logs','Логи']].forEach(([v,t]) => {
    const c = el('button', 'chip' + (v === tab ? ' active' : ''), t);
    c.addEventListener('click', () => { state.helperTab = v; state.helperMatchId = null; SCREEN_RENDERERS.helper(); });
    tabsRow.appendChild(c);
  });
  root.appendChild(tabsRow);
  const complaintsBox = el('div', ''); complaintsBox.style.display = tab === 'complaints' ? '' : 'none'; root.appendChild(complaintsBox);
  const bansBox = el('div', ''); bansBox.style.display = tab === 'bans' ? '' : 'none'; root.appendChild(bansBox);
  const archiveBox = el('div', ''); archiveBox.style.display = tab === 'archive' ? '' : 'none'; root.appendChild(archiveBox);
  const funcBox = el('div', ''); funcBox.style.display = tab === 'functions' ? '' : 'none'; root.appendChild(funcBox);
  const chspBox = el('div', ''); chspBox.style.display = tab === 'chsp' ? '' : 'none'; root.appendChild(chspBox);
  const logsBox = el('div', ''); logsBox.style.display = tab === 'logs' ? '' : 'none'; root.appendChild(logsBox);
  // Жалобы
  complaintsBox.appendChild(makeSection('Жалобы'));
  let complaints = [];
  try { const {body} = await api('GET','/api/complaints'); if (body && body.ok) complaints = body.items || []; } catch(e){}
  if (!complaints.length) complaintsBox.appendChild(emptyState(icon('flag',32), 'Жалоб нет'));
  complaints.forEach(c => {
    const statusColor = c.status === 'resolved' ? 'var(--muted)' : c.status === 'open' ? 'var(--red)' : 'var(--amber)';
    const b = banner({ icon: icon('flag',22), title: 'Жалоба #' + c.id, sub: c.reason || '', right: '<span style="color:' + statusColor + ';font-weight:800">' + (c.status||'') + '</span>', noChevron: true });
    const ch = b.querySelector('.chev'); if (ch) ch.remove();
    b.style.cursor = 'pointer';
    b.addEventListener('click', () => { state.currentComplaint = c.id; showScreen('complaint'); });
    complaintsBox.appendChild(b);
    if (c.status === 'open') {
      const btn = el('button', 'btn primary inline', 'ВЗЯТЬ');
      btn.style.marginTop = '8px'; btn.style.alignSelf = 'flex-start';
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try { await api('POST','/api/complaints/' + c.id + '/take'); toast('Взято'); SCREEN_RENDERERS.helper(); } catch(e){ toast('Ошибка'); btn.disabled = false; }
      });
      complaintsBox.appendChild(btn);
    }
  });
  // Тикеты
  complaintsBox.appendChild(makeSection('Активные заявки'));
  let tickets = [];
  try { const {body} = await api('GET','/api/tickets'); if (body && body.ok) tickets = body.items || []; } catch(e){}
  const openT = tickets.filter(t => t.status !== 'closed');
  const closedT = tickets.filter(t => t.status === 'closed');
  if (!openT.length) complaintsBox.appendChild(emptyState(icon('chat',32), 'Активных нет'));
  openT.forEach(t => {
    const statusColor = ticketStatusColor(t.status);
    const b = banner({ icon: icon('chat',22), title: t.subject || ('Тикет #' + t.id), sub: 'Тикет #' + t.id, right: '<span style="color:' + statusColor + ';font-weight:800">' + ticketStatusText(t.status) + '</span>', noChevron: true });
    const ch = b.querySelector('.chev'); if (ch) ch.remove();
    b.classList.add('ticket-banner');
    b.style.cursor = 'pointer';
    b.addEventListener('click', () => { state.currentTicket = t.id; showScreen('ticket'); });
    complaintsBox.appendChild(b);
  });
  complaintsBox.appendChild(makeSection('Закрытые заявки'));
  if (!closedT.length) complaintsBox.appendChild(emptyState(icon('chat',32), 'Закрытых нет'));
  closedT.forEach(t => {
    const statusColor = ticketStatusColor(t.status);
    const b = banner({ icon: icon('chat',22), title: t.subject || ('Тикет #' + t.id), sub: 'Тикет #' + t.id, right: '<span style="color:' + statusColor + ';font-weight:800">' + ticketStatusText(t.status) + '</span>', noChevron: true });
    const ch = b.querySelector('.chev'); if (ch) ch.remove();
    b.classList.add('ticket-banner');
    b.style.cursor = 'pointer';
    b.addEventListener('click', () => { state.currentTicket = t.id; showScreen('ticket'); });
    complaintsBox.appendChild(b);
    if (state.role === 'admin' || state.role === 'developer') {
      const ab = el('button','btn glass inline compact','ЗАКИНУТЬ В АРХИВ');
      ab.style.alignSelf = 'flex-start'; ab.style.margin = '2px 0 12px';
      ab.addEventListener('click', async () => {
        ab.disabled = true;
        try { const r = await api('POST','/api/tickets/' + t.id + '/archive', {}); if (r.status === 200 && r.body.ok) { toast('Заявка в архиве', 'success'); SCREEN_RENDERERS.helper(); } else { toastError(r.body); ab.disabled = false; } } catch(e){ toast('Ошибка соединения'); ab.disabled = false; }
      });
      complaintsBox.appendChild(ab);
    }
  });

  // Проверки читов (вкладка жалоб, под заявками): создать + активные с кнопками управления
  complaintsBox.appendChild(makeSection('Проверка читов'));
  {
    const createCard = el('div', 'glass admin-card', '');
    const targetInp = el('input', 'input compact', ''); targetInp.placeholder = 'Telegram ID игрока'; targetInp.inputMode = 'numeric';
    const discInpH = el('input', 'input compact', ''); discInpH.placeholder = 'Discord игрока (необязательно)';
    const callBtn = el('button', 'btn primary compact', 'ВЫЗВАТЬ НА ПРОВЕРКУ');
    callBtn.addEventListener('click', async () => {
      const targetId = parseInt(targetInp.value.trim(), 10);
      if (!targetId) { toast('Укажите числовой ID игрока'); return; }
      callBtn.disabled = true;
      try { const r = await api('POST', '/api/cheat_checks', {target_id: targetId, discord: discInpH.value.trim()}); if (r.status === 200 && r.body.ok) { toast('Игрок вызван на проверку', 'success'); SCREEN_RENDERERS.helper(); } else toastError(r.body); } catch(e){ toast('Ошибка соединения'); }
      callBtn.disabled = false;
    });
    createCard.appendChild(targetInp); createCard.appendChild(discInpH); createCard.appendChild(callBtn);
    complaintsBox.appendChild(createCard);

    let checks = [];
    try { const {body} = await api('GET', '/api/cheat_checks'); if (body && body.ok) checks = body.items || []; } catch(e){}
    if (!checks.length) complaintsBox.appendChild(emptyState(icon('shield',32), 'Активных проверок нет'));
    checks.forEach(chk => {
      const card = el('div', 'glass admin-card', '');
      const ht = el('div',''); ht.style.cssText = 'font-weight:800;font-size:14px;overflow-wrap:anywhere';
      ht.textContent = 'Проверка #' + chk.id + ' · ' + (chk.target_nick || '?');
      const st = el('div',''); st.style.cssText = 'font-size:12px;color:var(--muted);overflow-wrap:anywhere';
      st.textContent = 'Discord: ' + (chk.discord || 'не отправлен') + ' · до ' + new Date(chk.expires_at * 1000).toLocaleTimeString('ru-RU');
      card.appendChild(ht); card.appendChild(st);
      const row = el('div', 'admin-row', '');
      const mkBtn = (label, cls, action, armedText) => {
        const b = el('button', 'btn ' + cls + ' inline compact', label);
        b.addEventListener('click', async () => {
          if (armedText && !b._armed) { b._armed = true; b.textContent = armedText; setTimeout(() => { b._armed = false; b.textContent = label; }, 4000); return; }
          b.disabled = true;
          try {
            let r;
            if (action === 'extend') r = await api('POST', '/api/cheat_checks/' + chk.id + '/extend', {});
            else r = await api('POST', '/api/cheat_checks/' + chk.id + '/resolve', {action});
            if (r.status === 200 && r.body.ok) { toast('Готово', 'success'); await SCREEN_RENDERERS.helper(); } else toastError(r.body);
          } catch(e){ toast('Ошибка соединения'); }
          b.disabled = false;
        });
        return b;
      };
      row.appendChild(mkBtn('Бан за отказ', 'danger', 'ban_refused', 'ТОЧНО ЗАБАНИТЬ?'));
      row.appendChild(mkBtn('Бан за ПО', 'danger', 'ban_cheat', 'ТОЧНО ЗАБАНИТЬ?'));
      row.appendChild(mkBtn('Отпустить', 'glass', 'release', 'ОТПУСТИТЬ ТОЧНО?'));
      row.appendChild(mkBtn('+1 минута', 'glass', 'extend', null));
      card.appendChild(row);
      complaintsBox.appendChild(card);
    });
  }

  // Вкладка «Баны»: клик открывает профиль игрока и копирует его ID
  bansBox.appendChild(makeSection('Активные баны'));
  try {
    const {body} = await api('GET', '/api/bans');
    const bans = (body && body.ok) ? (body.items || []) : [];
    if (!bans.length) bansBox.appendChild(emptyState(icon('shield',32), 'Активных банов нет'));
    bans.forEach(bn => {
      const until = bn.expires_at ? ('до ' + new Date(bn.expires_at * 1000).toLocaleString('ru-RU')) : 'навсегда';
      const b = banner({ icon: icon('shield',22), title: bn.nick || '?', sub: (bn.reason || 'без причины') + ' · ' + until, noChevron: true });
      const ch = b.querySelector('.chev'); if (ch) ch.remove();
      b.style.cursor = 'pointer';
      b.addEventListener('click', async () => {
        const copyId = bn.short_id != null ? String(bn.short_id) : String(bn.user_id);
        try { if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(copyId); toast('ID скопирован: ' + copyId, 'success'); } catch(e){ toast('ID игрока: ' + copyId); }
        state.profileViewId = bn.user_id; state.prevScreen = 'helper'; showScreen('profile');
      });
      bansBox.appendChild(b);
    });
  } catch(e){}

  // Вкладка «История матчей»: активные + завершённые, клик открывает деталь матча
  if (state.helperMatchId) {
    const midH = state.helperMatchId;
    let mH = null;
    try { const {body} = await api('GET', '/api/match/state?match_id=' + midH); if (body && body.ok) mH = body.match; } catch(e){}
    const backH = el('button','btn glass','НАЗАД К СПИСКУ'); backH.style.marginTop = '8px';
    backH.addEventListener('click', () => { state.helperMatchId = null; SCREEN_RENDERERS.helper(); });
    if (!mH) {
      archiveBox.appendChild(emptyState(icon('trophy',32), 'Матч не найден'));
      archiveBox.appendChild(backH);
    } else {
      const stRu = {searching:'Поиск игроков', found:'Матч найден', confirming:'Подтверждение', mapvote:'Голосование карты', side:'Выбор стороны', host:'Ждёт код хоста', running:'Матч идёт', helper:'На проверке', finished:'Завершён', cancelled:'Отменён'}[mH.status] || mH.status;
      const infoH = el('div','glass',''); infoH.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:6px;font-size:13px';
      const linesH = [
        'Матч #' + mH.id + (mH.is_test ? ' · Тест' : '') + ' · ' + (mH.mode || '—') + ' · ' + stRu,
        'Карта: ' + (mH.map || '—') + ' · Сторона (команда 1): ' + (mH.side || '—'),
        'Подтвердили: ' + (mH.confirmed || []).length + '/10 · Итоги сдали: ' + (mH.submitted_count || 0) + '/10',
        mH.helper_id ? ('Хелпер ' + (mH.helper_nick || mH.helper_id) + ' работает с этим матчем') : (mH.status === 'helper' ? 'Ожидает проверки хелпером' : ''),
        mH.status === 'finished' ? ('Победитель: команда ' + (mH.winner_team || '—')) : '',
      ].filter(Boolean);
      linesH.forEach((ln) => { const d = el('div',''); d.style.cssText = 'overflow-wrap:anywhere'; d.textContent = ln; infoH.appendChild(d); });
      archiveBox.appendChild(infoH);
      const tdH = mH.teams_detail || {team1: [], team2: []};
      archiveBox.appendChild(teamListEl(tdH.team1, 'Команда 1', mH.host_id));
      archiveBox.appendChild(teamListEl(tdH.team2, 'Команда 2', mH.host_id));
      const armedH = (btn, label, fn) => btn.addEventListener('click', async () => {
        if (!btn._armed) { btn._armed = true; btn.textContent = 'ТОЧНО?'; setTimeout(() => { btn._armed = false; btn.textContent = label; }, 4000); return; }
        btn.disabled = true;
        try { await fn(); } catch(e){ toast('Ошибка соединения'); }
        btn.disabled = false; btn._armed = false; btn.textContent = label;
      });
      if (mH.status === 'helper' && String(mH.helper_id) !== String(state.user.tgId)) {
        const takeBtn = el('button','btn primary','Я ВЗЯЛ ЭТОТ МАТЧ'); takeBtn.style.marginTop = '8px';
        takeBtn.addEventListener('click', async () => {
          takeBtn.disabled = true;
          try { const r = await api('POST', '/api/match/' + mH.id + '/helper/take', {}); if (r.status === 200 && r.body.ok) { toast('Матч взят', 'success'); SCREEN_RENDERERS.helper(); } else { toastError(r.body); takeBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); takeBtn.disabled = false; }
        });
        archiveBox.appendChild(takeBtn);
      }
      if (mH.status !== 'finished' && mH.status !== 'cancelled') {
        const rowW = el('div','row',''); rowW.style.marginTop = '8px';
        [1, 2].forEach(team => {
          const wb = el('button','btn primary','ПОБЕДА КОМАНДЫ ' + team);
          wb.style.flex = '1';
          armedH(wb, 'ПОБЕДА КОМАНДЫ ' + team, async () => {
            const r = await api('POST', '/api/match/' + mH.id + '/helper', {winner_team: team});
            if (r.status === 200 && r.body.ok) { toast('Матч завершён хелпером', 'success'); state.helperMatchId = null; SCREEN_RENDERERS.helper(); } else toastError(r.body);
          });
          rowW.appendChild(wb);
        });
        archiveBox.appendChild(rowW);
      }
      if (mH.status !== 'cancelled') {
        const cancelBtn = el('button','btn danger','ОТМЕНИТЬ МАТЧ С ПРИЧИНОЙ'); cancelBtn.style.marginTop = '8px';
        const cancelForm = el('div','glass',''); cancelForm.style.cssText = 'display:none;flex-direction:column;gap:8px;padding:14px;margin-top:8px';
        const cancelTxt = el('textarea','input',''); cancelTxt.placeholder = 'Причина отмены матча *'; cancelTxt.style.cssText = 'min-height:64px;resize:none';
        const cancelGo = el('button','btn danger','ОТМЕНИТЬ МАТЧ');
        cancelGo.addEventListener('click', async () => {
          const reason = cancelTxt.value.trim();
          if (!reason) { toast('Укажите причину'); return; }
          if (!cancelGo._armed) { cancelGo._armed = true; cancelGo.textContent = 'ВЫ УВЕРЕНЫ?'; setTimeout(() => { cancelGo._armed = false; cancelGo.textContent = 'ОТМЕНИТЬ МАТЧ'; }, 5000); return; }
          cancelGo.disabled = true;
          try { const r = await api('POST', '/api/match/' + mH.id + '/cancel', {reason}); if (r.status === 200 && r.body.ok) { toast('Матч отменён, игрокам +0 ELO', 'success'); state.helperMatchId = null; SCREEN_RENDERERS.helper(); } else { toastError(r.body); cancelGo.disabled = false; } } catch(e){ toast('Ошибка соединения'); cancelGo.disabled = false; }
        });
        cancelForm.appendChild(cancelTxt); cancelForm.appendChild(cancelGo);
        cancelBtn.addEventListener('click', () => { cancelForm.style.display = cancelForm.style.display === 'none' ? 'flex' : 'none'; });
        archiveBox.appendChild(cancelBtn);
        archiveBox.appendChild(cancelForm);
      }
      if (mH.status === 'finished') {
        const rowW2 = el('div','row',''); rowW2.style.marginTop = '8px';
        [1, 2].forEach(team => {
          const isW = mH.winner_team === team;
          const wb = el('button', isW ? 'btn glass' : 'btn primary', isW ? 'ПОБЕДИТЕЛЬ: КОМАНДА ' + team : 'ПОБЕДА КОМАНДЫ ' + team);
          wb.style.flex = '1'; wb.disabled = isW;
          if (!isW) armedH(wb, 'ПОБЕДА КОМАНДЫ ' + team, async () => {
            const r = await api('POST', '/api/matches/' + mH.id + '/result', {winner_team: team});
            if (r.status === 200 && r.body.ok) { toast('Результат изменён, ELO пересчитан', 'success'); SCREEN_RENDERERS.helper(); } else toastError(r.body);
          });
          rowW2.appendChild(wb);
        });
        archiveBox.appendChild(rowW2);
        if (isDevClient()) {
          const delM = el('button','btn danger','УДАЛИТЬ МАТЧ (ОТКАТ РЕЗУЛЬТАТОВ)');
          delM.style.marginTop = '8px';
          armedH(delM, 'ТОЧНО УДАЛИТЬ МАТЧ?', async () => {
            const r = await api('POST', '/api/admin/match/delete', {match_id: mH.id});
            if (r.status === 200 && r.body.ok) { toast('Матч удалён, результаты откачены', 'success'); state.helperMatchId = null; SCREEN_RENDERERS.helper(); } else toastError(r.body);
          });
          archiveBox.appendChild(delM);
        }
      }
      archiveBox.appendChild(backH);
    }
  } else {
    archiveBox.appendChild(makeSection('Активные матчи'));
    try {
      const {body} = await api('GET', '/api/matches/history');
      const itemsH = (body && body.ok) ? (body.items || []) : [];
      const stRuH = {searching:'Поиск игроков', found:'Матч найден', confirming:'Подтверждение', mapvote:'Голосование карты', side:'Выбор стороны', host:'Ждёт код хоста', running:'Матч идёт', helper:'На проверке ожидает', finished:'Завершён'};
      const mkRow = (m) => {
        const card = el('div', 'glass admin-card', '');
        card.style.cursor = 'pointer';
        const ht = el('div',''); ht.style.cssText = 'font-weight:800;font-size:14px;overflow-wrap:anywhere';
        ht.textContent = 'Матч #' + m.id + (m.is_test ? ' · Тест' : '') + ' · ' + (stRuH[m.status] || m.status) + (m.status === 'helper' && m.helper_nick ? ' · взят: ' + m.helper_nick : '');
        const st2 = el('div',''); st2.style.cssText = 'font-size:12px;color:var(--muted);overflow-wrap:anywhere';
        const t1n = ((m.teams_detail || {}).team1 || []).map(p => p.nick).join(', ');
        const t2n = ((m.teams_detail || {}).team2 || []).map(p => p.nick).join(', ');
        st2.textContent = (m.map || 'без карты') + ' · ' + (m.mode || '') + ' · К1: ' + t1n + ' · К2: ' + t2n +
          (m.status === 'finished' ? ' · Победитель: команда ' + (m.winner_team || '—') : '') +
          (m.status === 'helper' ? ' · Ждёт проверки уже ' + Math.max(0, Math.floor((Date.now() / 1000) - (m.created_at || Date.now() / 1000)) / 60) + ' мин · создан ' + new Date((m.created_at || 0) * 1000).toLocaleTimeString('ru-RU') : '') +
          (m.status === 'running' ? ' · Итоги сдали: ' + (m.submitted_count || 0) + '/10' : '');
        card.appendChild(ht); card.appendChild(st2);
        if (m.status === 'finished') {
          const brow = el('div','row',''); brow.style.marginTop = '8px';
          const openB = el('button','btn glass inline compact','ОТКРЫТЬ МАТЧ'); openB.style.flex = '1';
          openB.addEventListener('click', (e) => { e.stopPropagation(); state.helperMatchId = m.id; SCREEN_RENDERERS.helper(); });
          const interB = el('button','btn primary inline compact','ВМЕШАТЬСЯ'); interB.style.flex = '1';
          interB.addEventListener('click', (e) => { e.stopPropagation(); state.helperMatchId = m.id; SCREEN_RENDERERS.helper(); });
          brow.appendChild(openB); brow.appendChild(interB);
          card.appendChild(brow);
        }
        card.addEventListener('click', () => { state.helperMatchId = m.id; SCREEN_RENDERERS.helper(); });
        archiveBox.appendChild(card);
      };
      const activeH = itemsH.filter(m => m.status !== 'finished');
      if (!activeH.length) archiveBox.appendChild(emptyState(icon('trophy',32), 'Активных матчей нет'));
      activeH.forEach(mkRow);
      archiveBox.appendChild(makeSection('Завершённые'));
      const finH = itemsH.filter(m => m.status === 'finished');
      if (!finH.length) archiveBox.appendChild(emptyState(icon('trophy',32), 'Завершённых матчей нет'));
      finH.forEach(mkRow);
    } catch(e){}
  }

  // ===== Вкладка «Функции»: поиск игрока + действия =====
  {
    funcBox.appendChild(makeSection('Функции'));
    const fc = el('div','glass admin-card','');
    const frow = el('div','admin-row','');
    const finp = el('input','input compact','');
    finp.placeholder = 'Ник или Telegram ID';
    finp.style.cssText = 'flex:1;min-width:140px';
    if (state.helperUserQuery) finp.value = state.helperUserQuery;
    const fbtn = el('button','btn primary inline compact','НАЙТИ');
    frow.appendChild(finp); frow.appendChild(fbtn);
    fc.appendChild(frow);
    funcBox.appendChild(fc);
    const fres = el('div','','');
    funcBox.appendChild(fres);
    const renderUsers = () => {
      fres.innerHTML = '';
      const items = state.helperUserResults || [];
      if (!items.length) {
        if (state.helperUserLoading) { fres.appendChild(el('div','func-search-status','Поиск игроков...')); return; }
        if (state.helperUserSearched) {
          const nf = el('div','func-search-empty','Ничего не найдено по запросу «' + (state.helperUserQuery || '') + '». Проверьте ник или ID.');
          fres.appendChild(nf);
          return;
        }
        fres.appendChild(emptyState(icon('user',32), 'Введите ник или ID и нажмите «Найти»'));
        return;
      }
      items.forEach(u => {
        const card = el('div','glass admin-card func-user','');
        const top = el('div','func-user-top');
        const av = el('div','func-user-av'); av.appendChild(avatarEl(u, 44));
        const info = el('div','func-user-info');
        const nm = el('div','func-user-nick'); nm.textContent = u.nick || '—';
        const meta = el('div','func-user-meta');
        appendTextWithElo(meta, 'ID ' + (u.short_id != null ? u.short_id : '—') + ' · TG ' + u.telegram_id + ' · ELO ' + (u.elo || 0) + ' · ' + (u.role || 'player') + (u.is_banned ? ' · БАН' : '') + (u.is_muted ? ' · МУТ' : ''));
        info.appendChild(nm); info.appendChild(meta);
        top.appendChild(av); top.appendChild(info);
        card.appendChild(top);
        const row = el('div','admin-row');
        const mkBtn = (label, cls, fn) => { const b = el('button','btn ' + cls + ' inline compact', label); b.addEventListener('click', fn); row.appendChild(b); return b; };
        mkBtn('ПРОФИЛЬ', 'glass', () => { state.profileViewId = u.telegram_id; state.prevScreen = 'helper'; showScreen('profile'); });
        mkBtn('ЗАБАНИТЬ', 'danger', () => {
          const dur = chipRow([['hour','1 час'],['day','1 день'],['7d','7 дней'],['30d','30 дней'],['permanent','Навсегда']], 'day');
          formSheet({ title: 'Бан игрока', danger: true, armConfirm: true, confirmLabel: 'ЗАБАНИТЬ', chips: dur, extraEl: dur.el,
            fields: [{key:'reason', label:'Причина бана *', placeholder:'Причина бана *', multiline:true}],
            onSubmit: async (vals) => {
              const reason = (vals.reason || '').trim();
              if (!reason) { toast('Укажите причину бана'); throw new Error('no'); }
              const r = await api('POST','/api/bans',{target_id:u.telegram_id, reason, duration:vals._chip});
              if (r.status === 200 && r.body.ok) { toast('Игрок забанен', 'success'); SCREEN_RENDERERS.helper(); }
              else { toastError(r.body); throw new Error('no'); }
            }});
        });
        mkBtn('ЗАМУТИТЬ', 'glass', () => {
          const dur = chipRow([['hour','1 час'],['day','1 день'],['7d','7 дней'],['30d','30 дней'],['permanent','Навсегда']], 'day');
          formSheet({ title: 'Мут игрока', armConfirm: true, confirmLabel: 'ЗАМУТИТЬ', chips: dur, extraEl: dur.el,
            fields: [{key:'reason', label:'Причина мута *', placeholder:'Причина мута *', multiline:true}],
            onSubmit: async (vals) => {
              const reason = (vals.reason || '').trim();
              if (!reason) { toast('Укажите причину мута'); throw new Error('no'); }
              const r = await api('POST','/api/mutes',{target_id:u.telegram_id, reason, duration:vals._chip});
              if (r.status === 200 && r.body.ok) { toast('Игрок замучен', 'success'); SCREEN_RENDERERS.helper(); }
              else { toastError(r.body); throw new Error('no'); }
            }});
        });
        mkBtn('ЧСП', 'danger', () => {
          state.chspTarget = u; state.chspReason = ''; state.chspStep = 'form'; state.chspRulesPicked = []; state.chspCustomRule = '';
          state.helperTab = 'chsp'; SCREEN_RENDERERS.helper();
        });
        card.appendChild(row);
        fres.appendChild(card);
      });
    };
    fbtn.addEventListener('click', async () => {
      const q = finp.value.trim();
      if (q.length < 2) { toast('Введите ник или ID (минимум 2 символа)'); return; }
      state.helperUserQuery = q;
      state.helperUserLoading = true;
      fbtn.disabled = true;
      fres.innerHTML = '';
      fres.appendChild(el('div','func-search-status','Поиск игроков...'));
      try {
        const {status, body} = await api('GET', '/api/users/search?q=' + encodeURIComponent(q) + '&include_self=1');
        if (status === 200 && body && body.ok) {
          state.helperUserResults = body.items || [];
          state.helperUserSearched = true;
        } else {
          state.helperUserResults = []; state.helperUserSearched = true;
          toastError(body);
        }
      } catch(e){ state.helperUserResults = []; state.helperUserSearched = true; toast('Ошибка соединения'); }
      state.helperUserLoading = false;
      fbtn.disabled = false;
      renderUsers();
    });
    finp.addEventListener('keydown', (e) => { if (e.key === 'Enter') fbtn.click(); });
    renderUsers();
  }

  // ===== Вкладка «ЧСП»: подтверждение → регламент → список для менеджера =====
  {
    chspBox.appendChild(makeSection('ЧСП'));
    const step = state.chspStep || 'form';
    const CHSP_RULES = [
      'Постоянный обход банов — 4 и более банов',
      'Использование читов после пробных банов',
      'Игры с читами + продажа/запись в YouTube/TikTok во вред Flare Faceit и Counter-Flame',
      'Сокрытие багов с постоянным использованием или продажей'
    ];
    const chspRuleText = (i) => i < CHSP_RULES.length ? CHSP_RULES[i] : ((state.chspCustomRule || '').trim() || 'Свой вариант');
    const buildChspText = () => {
      const u = state.chspTarget || {};
      const picked = (state.chspRulesPicked || []).map(i => String(i + 1) + ') ' + chspRuleText(i));
      return 'ЧСП — заявка хелпера\n' +
        'Ник: ' + (u.nick || '—') + '\n' +
        'ID: ' + (u.short_id != null ? u.short_id : '—') + ' (Telegram ID ' + (u.telegram_id || '—') + ')\n' +
        'Причина: ' + (state.chspReason || '').trim() + '\n' +
        'Регламент:\n' + (picked.join('\n') || '—');
    };
    if (step === 'done') {
      const card = el('div','glass admin-card chsp-summary','');
      const listText = buildChspText();
      const pre = el('div','chsp-list-text',''); pre.textContent = listText;
      card.appendChild(pre);
      chspBox.appendChild(card);
      const row = el('div','admin-row');
      const sendBtn = el('button','btn primary inline compact','НАПИСАТЬ МЕНЕДЖЕРУ');
      sendBtn.style.flex = '1';
      sendBtn.addEventListener('click', async () => {
        sendBtn.disabled = true;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(listText);
          const u = state.chspTarget || {};
          const r = await api('POST','/api/helper/chsp_request', {
            target_id: u.telegram_id, nick: u.nick || '', reason: (state.chspReason || '').trim(),
            rule: (state.chspRulesPicked || []).map(i => chspRuleText(i)).join('; ')
          });
          if (!(r.status === 200 && r.body && r.body.ok)) toastError(r.body);
        } catch(e){}
        openManagerChat();
        toast('Список скопирован — вставьте его менеджеру', 'success');
        sendBtn.disabled = false;
      });
      const copyBtn = el('button','btn glass inline compact','СКОПИРОВАТЬ');
      copyBtn.addEventListener('click', async () => {
        try { if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(listText); toast('Скопировано', 'success'); }
        catch(e){ toast('Не удалось скопировать'); }
      });
      const resetBtn = el('button','btn glass inline compact','НОВАЯ ЗАЯВКА');
      resetBtn.addEventListener('click', () => { state.chspTarget = null; state.chspReason = ''; state.chspRulesPicked = []; state.chspCustomRule = ''; state.chspStep = 'form'; SCREEN_RENDERERS.helper(); });
      row.appendChild(sendBtn); row.appendChild(copyBtn); row.appendChild(resetBtn);
      chspBox.appendChild(row);
    } else if (step === 'rules') {
      const u = state.chspTarget || {};
      const top = el('div','glass admin-card','');
      const tn = el('div',''); tn.style.cssText = 'font-weight:800;font-size:14px'; tn.textContent = (u.nick || '—') + ' · ID ' + (u.short_id != null ? u.short_id : '—');
      const tr = el('div',''); tr.style.cssText = 'font-size:12px;color:var(--muted);overflow-wrap:anywhere'; tr.textContent = 'Причина: ' + (state.chspReason || '');
      top.appendChild(tn); top.appendChild(tr);
      chspBox.appendChild(top);
      chspBox.appendChild(el('div','shop-sheet-sec','Выберите пункты регламента'));
      const picked = new Set(state.chspRulesPicked || []);
      CHSP_RULES.forEach((rule, i) => {
        const r = el('div','glass chsp-rule' + (picked.has(i) ? ' active' : ''));
        r.innerHTML = '<span class="chsp-rule-num">' + (i + 1) + '</span><span class="chsp-rule-txt"></span>';
        r.querySelector('.chsp-rule-txt').textContent = rule;
        r.addEventListener('click', () => {
          if (picked.has(i)) picked.delete(i); else picked.add(i);
          state.chspRulesPicked = Array.from(picked).sort((a,b) => a - b);
          r.classList.toggle('active', picked.has(i));
        });
        chspBox.appendChild(r);
      });
      // 5-й пункт: свой вариант с полем ввода
      {
        const customIdx = CHSP_RULES.length;
        const customCard = el('div','glass chsp-rule chsp-rule-custom' + (picked.has(customIdx) ? ' active' : ''));
        const num = el('span','chsp-rule-num', String(customIdx + 1));
        const customBody = el('div','chsp-rule-custom-body');
        const customLbl = el('div','chsp-rule-txt','Свой вариант');
        const customInp = el('textarea','input','');
        customInp.placeholder = 'Опишите свой пункт регламента…';
        customInp.style.cssText = 'width:100%;min-height:54px;resize:none;margin-top:6px;font-size:12.5px;line-height:1.4';
        customInp.value = state.chspCustomRule || '';
        customBody.appendChild(customLbl); customBody.appendChild(customInp);
        customCard.appendChild(num); customCard.appendChild(customBody);
        const syncCustom = () => {
          state.chspCustomRule = customInp.value;
          if (customInp.value.trim()) picked.add(customIdx); else picked.delete(customIdx);
          state.chspRulesPicked = Array.from(picked).sort((a,b) => a - b);
          customCard.classList.toggle('active', picked.has(customIdx));
        };
        customInp.addEventListener('input', syncCustom);
        customInp.addEventListener('focus', () => { if (customInp.value.trim()) syncCustom(); });
        customCard.addEventListener('click', (e) => { if (e.target !== customInp) customInp.focus(); });
        if (customInp.value.trim()) { picked.add(customIdx); state.chspRulesPicked = Array.from(picked).sort((a,b) => a - b); customCard.classList.add('active'); }
        chspBox.appendChild(customCard);
      }
      const row = el('div','admin-row');
      const nextBtn = el('button','btn primary inline compact','СФОРМИРОВАТЬ СПИСОК');
      nextBtn.style.flex = '1';
      nextBtn.addEventListener('click', () => {
        if (!picked.size) { toast('Отметьте хотя бы один пункт регламента'); return; }
        state.chspRulesPicked = Array.from(picked).sort((a,b) => a - b);
        state.chspStep = 'done'; SCREEN_RENDERERS.helper();
      });
      const backBtn = el('button','btn glass inline compact','НАЗАД');
      backBtn.addEventListener('click', () => { state.chspStep = 'form'; SCREEN_RENDERERS.helper(); });
      row.appendChild(nextBtn); row.appendChild(backBtn);
      chspBox.appendChild(row);
    } else {
      if (!state.chspTarget) {
        const fc = el('div','glass admin-card','');
        const frow = el('div','admin-row');
        const inp = el('input','input compact',''); inp.placeholder = 'Ник или Telegram ID игрока'; inp.style.cssText = 'flex:1;min-width:140px';
        if (state.chspQuery) inp.value = state.chspQuery;
        const b = el('button','btn primary inline compact','НАЙТИ');
        frow.appendChild(inp); frow.appendChild(b);
        fc.appendChild(frow);
        chspBox.appendChild(fc);
        const res = el('div','','');
        chspBox.appendChild(res);
        const renderChspUsers = () => {
          res.innerHTML = '';
          if (state.chspSearchLoading) { res.appendChild(el('div','func-search-status','Поиск игроков...')); return; }
          const items = state.chspSearchResults || [];
          if (!items.length) {
            if (state.chspSearched) res.appendChild(el('div','func-search-empty','Ничего не найдено по запросу «' + (state.chspQuery || '') + '». Проверьте ник или ID.'));
            return;
          }
          items.forEach(u => {
            const card = el('div','glass admin-card chsp-pick','');
            const info = el('div','func-user-info');
            const nm = el('div','func-user-nick'); nm.textContent = u.nick || '—';
            const mt = el('div','func-user-meta'); appendTextWithElo(mt, 'ID ' + (u.short_id != null ? u.short_id : '—') + ' · TG ' + u.telegram_id + ' · ELO ' + (u.elo || 0) + (u.is_banned ? ' · БАН' : ''));
            info.appendChild(nm); info.appendChild(mt);
            const sel = el('button','btn primary inline compact','ВЫБРАТЬ');
            sel.addEventListener('click', () => { state.chspTarget = u; state.chspStep = 'form'; SCREEN_RENDERERS.helper(); });
            card.appendChild(info); card.appendChild(sel);
            res.appendChild(card);
          });
        };
        b.addEventListener('click', async () => {
          const q = inp.value.trim();
          if (q.length < 2) { toast('Введите ник или ID (минимум 2 символа)'); return; }
          state.chspQuery = q;
          state.chspSearchLoading = true;
          b.disabled = true;
          res.innerHTML = '';
          res.appendChild(el('div','func-search-status','Поиск игроков...'));
          try {
            const {status, body} = await api('GET', '/api/users/search?q=' + encodeURIComponent(q) + '&include_self=1');
            if (status === 200 && body && body.ok) {
              state.chspSearchResults = body.items || [];
              state.chspSearched = true;
            } else {
              state.chspSearchResults = []; state.chspSearched = true;
              toastError(body);
            }
          } catch(e){ state.chspSearchResults = []; state.chspSearched = true; toast('Ошибка соединения'); }
          state.chspSearchLoading = false;
          b.disabled = false;
          renderChspUsers();
        });
        renderChspUsers();
      } else {
        const u = state.chspTarget;
        const card = el('div','glass admin-card','');
        const top = el('div','func-user-top');
        const av = el('div','func-user-av'); av.appendChild(avatarEl(u, 44));
        const info = el('div','func-user-info');
        const nm = el('div','func-user-nick'); nm.textContent = u.nick || '—';
        const mt = el('div','func-user-meta'); appendTextWithElo(mt, 'ID ' + (u.short_id != null ? u.short_id : '—') + ' · TG ' + u.telegram_id + ' · ELO ' + (u.elo || 0));
        info.appendChild(nm); info.appendChild(mt);
        top.appendChild(av); top.appendChild(info);
        card.appendChild(top);
        const changeBtn = el('button','btn glass inline compact','СМЕНИТЬ ИГРОКА');
        changeBtn.style.alignSelf = 'flex-start';
        changeBtn.addEventListener('click', () => { state.chspTarget = null; state.chspReason = ''; state.chspRulesPicked = []; state.chspCustomRule = ''; state.chspStep = 'form'; SCREEN_RENDERERS.helper(); });
        card.appendChild(changeBtn);
        chspBox.appendChild(card);
        const ta = el('textarea','input',''); ta.placeholder = 'Причина ЧСП *'; ta.style.cssText = 'min-height:84px;resize:none';
        ta.value = state.chspReason || '';
        ta.addEventListener('input', () => { state.chspReason = ta.value; });
        chspBox.appendChild(ta);
        const goBtn = el('button','btn danger','ОТПРАВИТЬ НА ЧСП');
        goBtn.addEventListener('click', () => {
          const reason = ta.value.trim();
          if (!reason) { toast('Укажите причину ЧСП'); ta.focus(); return; }
          state.chspReason = reason;
          showSheet({
            title: 'ЧСП', danger: true,
            text: 'Вы уверены, что игрок заслуживает чёрный список проекта?',
            confirmLabel: 'ДА, ПРОВЕРИТЬ РЕГЛАМЕНТ',
            onConfirm: (close) => { close(); state.chspStep = 'rules'; state.chspRulesPicked = []; SCREEN_RENDERERS.helper(); }
          });
        });
        chspBox.appendChild(goBtn);
      }
    }
  }

  // ===== Вкладка «Логи» =====
  {
    logsBox.appendChild(makeSection('Логи действий'));
    const ACTION_RU = {
      register: 'Регистрация', ban: 'Бан', unban: 'Снятие бана', mute: 'Мут', unmute: 'Снятие мута',
      match_join: 'Заход в матч', match_leave: 'Выход из матча', match_start: 'Старт матча',
      match_take: 'Взятие матча хелпером', match_cancel: 'Отмена матча', match_delete: 'Удаление матча',
      match_result_change: 'Изменение результата матча', match_result_antifraud: 'Антифрод результата',
      chsp_issue: 'Выдача ЧСП', chsp_lift: 'Снятие ЧСП', chsp_request: 'Заявка на ЧСП',
      complaint_take: 'Взятие жалобы', complaint_approve: 'Одобрение жалобы', complaint_reject: 'Отклонение жалобы', complaint_close: 'Закрытие жалобы',
      role_change: 'Смена роли', elo_change: 'Изменение ELO', profile_update: 'Обновление профиля',
      cheat_ban: 'Бан за читы', cheat_check: 'Проверка читов', testbot_login: 'Вход как бот',
      promo_create: 'Промокод', ticket_archive: 'Архив заявки', ticket_delete: 'Удаление заявки', ticket_purge: 'Очистка заявки',
      config_change: 'Изменение настроек', grant: 'Выдача наград', match_test_create: 'Создание тест-матча',
      order_pay: 'Оплата заказа', shop_buy: 'Покупка в магазине', testbot_create: 'Создание бота',
      unblock: 'Разблокировка', dm_hide: 'Скрытие сообщения', media_upload: 'Загрузка медиа'
    };
    const DEVICE_RU = {phone:'Телефон', tablet:'Планшет', computer:'Компьютер', unknown:'Не определено'};
    let rows = [];
    try { const {body} = await api('GET','/api/admin/audit'); if (body && body.ok) rows = body.items || []; } catch(e){}
    if (!rows.length) logsBox.appendChild(emptyState(icon('clock',32), 'Журнал пуст'));
    rows.forEach(r => {
      const card = el('div','glass log-card','');
      const top = el('div','log-top');
      const who = el('div','log-who');
      who.textContent = (r.actor_nick ? r.actor_nick : 'ID ' + (r.actor_id || '—'));
      const act = el('div','log-action');
      act.textContent = ACTION_RU[r.action] || r.action || '—';
      top.appendChild(who); top.appendChild(act);
      card.appendChild(top);
      const meta = el('div','log-meta');
      const parts = [];
      parts.push('Telegram ID: ' + (r.actor_id || '—'));
      if (r.target_id) parts.push('Цель: ' + (r.target_nick ? r.target_nick + ' (' + r.target_id + ')' : r.target_id));
      parts.push('Устройство: ' + (DEVICE_RU[r.device] || r.device || 'Не определено'));
      if (r.ts) parts.push(new Date(r.ts * 1000).toLocaleString('ru-RU'));
      const line = el('div','log-device'); line.textContent = parts.join(' · ');
      meta.appendChild(line);
      let detail = '';
      try {
        const nv = r.new_value ? JSON.parse(r.new_value) : null;
        if (nv && nv.reason) detail = 'Причина: ' + nv.reason;
        else if (nv && nv.duration) detail = 'Срок: ' + nv.duration;
        else if (nv && nv.winner_team) detail = 'Победитель: команда ' + nv.winner_team;
        else if (nv && nv.rule) detail = 'Регламент: ' + nv.rule;
      } catch(e){}
      if (detail) { const d = el('div','log-detail'); appendTextWithElo(d, detail); meta.appendChild(d); }
      card.appendChild(meta);
      logsBox.appendChild(card);
    });
  }
};

// ---------- экран: Админ ----------
SCREEN_RENDERERS.admin = async function () {
  const root = $('screen-admin');
  root.innerHTML = '';
  {
    const head = el('div', ''); head.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between';
    head.appendChild(el('div', 'screen-title', 'Админ-панель'));
    const closeX = el('button', 'icon-btn', icon('close', 18));
    closeX.style.cssText = 'cursor:pointer;color:var(--accent);background:transparent;border:none;padding:6px;flex:0 0 auto';
    closeX.setAttribute('aria-label', 'Закрыть');
    closeX.addEventListener('click', () => showScreen('more'));
    head.appendChild(closeX);
    root.appendChild(head);
  }
  if (DEMO) { root.appendChild(emptyState(icon('shield',32), 'Демо-режим')); return; }
  if (state.role !== 'admin' && state.role !== 'developer') { root.appendChild(emptyState(icon('shield',32), 'Нет доступа к админ-панели')); const bk = el('button','btn glass','НАЗАД'); bk.style.marginTop = '8px'; bk.addEventListener('click', () => showScreen('more')); root.appendChild(bk); return; }
  // Выдача монет F и премиума: по нику или TG ID (покупка через менеджера)
  {
    root.appendChild(makeSection('Выдача'));
    const gc = el('div','glass',''); gc.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:8px';
    const mkIn = (ph, type) => { const i = el('input',''); i.type = type || 'text'; i.placeholder = ph; i.style.cssText = 'width:100%;box-sizing:border-box;padding:8px 11px;border-radius:10px;border:1px solid var(--glass-border);background:rgba(255,255,255,.04);color:var(--text);font-size:13px;outline:none'; return i; };
    const tgt = mkIn('Ник или Telegram ID');
    const coins = mkIn('Монеты F (например 100)', 'number');
    const days = mkIn('Премиум, дней (пусто = не менять)', 'number');
    const eloIn = mkIn('ELO: +выдать / −забрать (например 100)', 'number');
    const kdIn = mkIn('K/D (например 1.25)', 'number');
    const gmsg = el('div',''); gmsg.style.cssText = 'font-size:11px;color:var(--muted)';
    const gbtn = el('button','btn primary inline compact','ВЫДАТЬ');
    const takeBtn = el('button','btn glass inline compact','ЗАБРАТЬ ELO');
    const resetBtn = el('button','btn glass inline compact','ОБНУЛИТЬ ELO');
    const calBtn = el('button','btn primary inline compact','ВЫДАТЬ КАЛИБРОВКУ');
    const kdBtn = el('button','btn glass inline compact','ВЫДАТЬ K/D');
    gbtn.style.cssText += ';align-self:flex-start';
    const doGrant = (buildExtra) => async () => {
      if (!tgt.value.trim()) { gmsg.textContent = 'Укажи ник или TG ID'; return; }
      let extra;
      try { extra = typeof buildExtra === 'function' ? buildExtra() : (buildExtra || {}); } catch (e) { gmsg.textContent = 'Проверьте введённые значения'; return; }
      if (!extra) return;
      gbtn.disabled = takeBtn.disabled = resetBtn.disabled = calBtn.disabled = kdBtn.disabled = true; gmsg.textContent = '';
      try {
        const payload = Object.assign({ target: tgt.value.trim(), reason: 'Выдача через админ-панель' }, extra);
        const r = await api('POST','/api/admin/grant', payload);
        if (r.status === 200 && r.body.ok && r.body.granted) {
          const gu = r.body.user || {};
          const gr = r.body.granted;
          const parts = [];
          if (gr.coins) parts.push('+' + gr.coins + ' F');
          if (gr.premium_until) parts.push('премиум до ' + new Date(gr.premium_until*1000).toLocaleDateString('ru-RU'));
          if (gr.final_elo != null) parts.push('итог калибровки: ' + gr.final_elo + ' ELO (ур. ' + gr.level + ')');
          else if (gr.elo_delta) parts.push('ELO ' + (gr.elo_delta > 0 ? '+' : '') + gr.elo_delta + ' → ' + (gr.elo != null ? gr.elo : '—'));
          if (gr.reset_elo) parts.push('ELO и статистика сброшены');
          if (gr.kd != null) parts.push('K/D ' + gr.kd);
          toast((gu.nick || 'Игрок') + ': ' + (parts.join(', ') || 'готово'), 'success');
          gmsg.textContent = 'Готово: ' + (gu.nick || '') + ' · баланс ' + (gu.balance_f || 0) + ' F' + (gu.elo != null ? ' · ELO ' + gu.elo : '');
        } else { const em = (r.body && r.body.error) || 'ошибка'; gmsg.textContent = em === 'user_not_found' ? 'Игрок не найден' : ('Ошибка: ' + em); }
      } catch(e){ gmsg.textContent = 'Ошибка соединения'; }
      gbtn.disabled = takeBtn.disabled = resetBtn.disabled = calBtn.disabled = kdBtn.disabled = false;
    };
    gbtn.addEventListener('click', doGrant(() => {
      const p = {};
      if (coins.value !== '') { const cv = parseInt(coins.value, 10); if (!isNaN(cv)) p.coins = cv; }
      if (days.value !== '') { const dv = parseInt(days.value, 10); if (!isNaN(dv)) p.premium_days = dv; }
      if (eloIn.value !== '') { const ev = parseInt(eloIn.value, 10); if (!isNaN(ev) && ev !== 0) p.elo_delta = ev; }
      if (!p.coins && p.premium_days == null && p.elo_delta == null) { gmsg.textContent = 'Укажите монеты F, дни премиума или ELO'; return null; }
      return p;
    }));
    takeBtn.addEventListener('click', doGrant(() => {
      const raw = Math.abs(parseInt(eloIn.value, 10));
      return { elo_delta: -(isNaN(raw) || raw === 0 ? 100 : raw) };
    }));
    resetBtn.addEventListener('click', doGrant(() => ({ reset_elo: true })));
    calBtn.addEventListener('click', doGrant(() => ({ finish_calibration: true })));
    kdBtn.addEventListener('click', doGrant(() => {
      const raw = String(kdIn.value).trim().replace(',', '.');
      if (!raw) { gmsg.textContent = 'Укажите K/D (например 1.25)'; return null; }
      const kv = parseFloat(raw);
      if (isNaN(kv) || kv < 0) { gmsg.textContent = 'Некорректный K/D'; return null; }
      return { kd: kv };
    }));
    
    [tgt, coins, days, eloIn, kdIn].forEach(x => gc.appendChild(x));
    const row = el('div',''); row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
    [gbtn, takeBtn, resetBtn, calBtn].forEach(b => { b.style.flex = '1 1 calc(50% - 4px)'; b.style.whiteSpace = 'nowrap'; b.style.overflow = 'hidden'; b.style.textOverflow = 'ellipsis'; });
    row.appendChild(gbtn); row.appendChild(takeBtn); row.appendChild(resetBtn); row.appendChild(calBtn); row.appendChild(kdBtn); row.appendChild(gmsg);
    gc.appendChild(row);
    root.appendChild(gc);
  }
  // Ручной запуск матча: админ создаёт матч в поиске и смотрит панель матча целиком.
  {
    root.appendChild(makeSection('Матч'));
    const startCard = el('div','glass','');
    startCard.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:10px';
    const startInfo = el('div',''); startInfo.style.cssText = 'font-size:13px;color:var(--muted);line-height:1.45';
    startInfo.textContent = 'Создаёт матч в поиске (вы — хост). Игроки подберутся обычным подбором, код комнаты вы сможете ввести в панели матча.';
    startCard.appendChild(startInfo);
    const startBtn = el('button','btn primary','НАЧАТЬ МАТЧ');
    startBtn.addEventListener('click', async () => {
      startBtn.disabled = true;
      try {
        const r = await api('POST','/api/admin/match/start',{mode:'Обычная'});
        if (r.status === 200 && r.body.ok && r.body.match) {
          state.adminMatchId = r.body.match.id;
          toast('Матч #' + r.body.match.id + ' создан — поиск запущен', 'success');
          showScreen('matchadmin');
        } else { toastError(r.body); startBtn.disabled = false; }
      } catch(e){ toast('Ошибка соединения'); startBtn.disabled = false; }
    });
    startCard.appendChild(startBtn);
    // Тестовый матч с ботами: «Создать матч» (вы + 9 ботов) или 10 ботов (наблюдение).
    const testInfo = el('div',''); testInfo.style.cssText = 'font-size:12px;color:var(--muted);line-height:1.45';
    testInfo.textContent = 'Тестовый матч: боты сами подтверждают, голосуют и вводят код. Эло и рейтинг не меняются.';
    startCard.appendChild(testInfo);
    const testRow = el('div',''); testRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
    let testMode = 'Обычная';
    ['Обычная','Премьер'].forEach(mn => {
      const mb = el('button','btn glass inline compact', mn.toUpperCase());
      mb.addEventListener('click', () => { testMode = mn; testRow.querySelectorAll('button').forEach(x => x.classList.remove('primary')); mb.classList.add('primary'); });
      if (mn === 'Обычная') mb.classList.add('primary');
      testRow.appendChild(mb);
    });
    startCard.appendChild(testRow);
    const mkTest = (withAdmin, label) => {
      const b = el('button','btn glass inline', label);
      b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          const r = await api('POST','/api/admin/match/test',{mode:testMode, with_admin:withAdmin});
          if (r.status === 200 && r.body.ok && r.body.match) {
            state.adminMatchId = r.body.match.id;
            state.currentMatchId = r.body.match.id;
            state.myMatch = { id: r.body.match.id, status: 'searching', mode: r.body.match.mode };
            toast('Тестовый матч #' + r.body.match.id + ' создан', 'success');
            showScreen('search');
          } else { toastError(r.body); b.disabled = false; }
        } catch(e){ toast('Ошибка соединения'); b.disabled = false; }
      });
      return b;
    };
    startCard.appendChild(mkTest(true, 'СОЗДАТЬ МАТЧ (Я + 9 БОТОВ)'));
    startCard.appendChild(mkTest(false, 'СОЗДАТЬ МАТЧ (10 БОТОВ)'));
    root.appendChild(startCard);
  }
  // Тестовый бот: создать игрока и переключаться аккаунтами для проверки бана/мута/проверки читов.
  // Вход под чужим аккаунтом («Войти как бота») — только developer (config developer_ids).
  if (DEMO || isDevClient()) {
    root.appendChild(makeSection('Тестовый бот'));
    const botCard = el('div','glass','');
    botCard.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:8px';
    const botInfo = el('div',''); botInfo.style.cssText = 'font-size:13px;color:var(--muted)';
    const lastBotRaw = localStorage.getItem('flare_last_bot');
    let lastBot = null; try { lastBot = lastBotRaw ? JSON.parse(lastBotRaw) : null; } catch(e){}
    const inBot = !!localStorage.getItem('flare_test_session');
    botInfo.textContent = 'Текущий аккаунт: ' + (state.user.name || '—') + (inBot ? ' (вы за бота)' : '') + '. ' +
      (lastBot ? ('Последний бот: ' + lastBot.nick + ', ID ' + lastBot.short_id + '.') : 'Бот ещё не создан — нажми «СОЗДАТЬ БОТА», ник и ID сгенерируются случайно.');
    botCard.appendChild(botInfo);
    const botRow = el('div',''); botRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
    const createBot = el('button','btn primary inline compact','СОЗДАТЬ БОТА');
    createBot.addEventListener('click', async () => {
      createBot.disabled = true;
      try {
        const {status,body} = await api('POST','/api/admin/testbot', {});
        if (status===200 && body.ok && body.user) {
          localStorage.setItem('flare_last_bot', JSON.stringify(body.user));
          toast('Бот создан: ' + body.user.nick, 'success');
          SCREEN_RENDERERS.admin();
        } else toastError(body);
      } catch(e){ toast('Ошибка соединения'); }
      createBot.disabled = false;
    });
    const asBot = el('button','btn glass inline compact','ВОЙТИ КАК БОТ');
    asBot.addEventListener('click', async () => {
      if (!lastBot) { toast('Сначала создайте бота'); return; }
      asBot.disabled = true;
      try {
        const {status,body} = await api('POST','/api/admin/testbot/session', {telegram_id: lastBot.telegram_id});
        if (status===200 && body.ok && body.token) { localStorage.setItem('flare_test_session', body.token); location.reload(); }
        else toastError(body);
      } catch(e){ toast('Ошибка соединения'); }
      asBot.disabled = false;
    });
    const asMe = el('button','btn glass inline compact','ВОЙТИ КАК Я');
    asMe.addEventListener('click', () => { localStorage.removeItem('flare_test_session'); localStorage.removeItem('flare_test_user'); location.reload(); });
    botRow.appendChild(createBot); botRow.appendChild(asBot); botRow.appendChild(asMe);
    botCard.appendChild(botRow);
    root.appendChild(botCard);
  }
  // поиск игрока
  root.appendChild(makeSection('Поиск игрока'));
  const searchBox = el('input', 'input', '');
  searchBox.placeholder = 'Ник или ID';
  searchBox.style.marginBottom = '8px';
  if (state.adminLastQuery) searchBox.value = state.adminLastQuery;
  root.appendChild(searchBox);
  const resBox = el('div', '', '');
  const btn = el('button', 'btn primary', 'НАЙТИ');
  root.appendChild(btn);
  root.appendChild(resBox);
  btn.addEventListener('click', async () => {
    state.adminLastQuery = searchBox.value.trim();
    const q = searchBox.value.trim();
    if (!q) return;
    resBox.innerHTML = '';
    try {
      const {status,body} = await api('GET','/api/admin/users?q=' + encodeURIComponent(q));
      if (status !== 200 || !body.ok) { toast(body.error||'Ошибка'); return; }
      const items = body.items || body.users || [];
      if (!items.length) { resBox.appendChild(emptyState(icon('user',32), 'Не найдено')); return; }
      items.forEach(u => {
        const card = el('div', 'glass admin-card', '');
        const nickEl = el('div',''); nickEl.style.cssText = 'font-weight:800;font-size:15px;overflow-wrap:anywhere'; nickEl.textContent = u.nick || '—';
        const metaEl = el('div',''); metaEl.style.cssText = 'font-size:12px;color:var(--muted)'; appendTextWithElo(metaEl, 'ID ' + u.short_id + ' · ELO ' + u.elo + ' · ' + u.role);
        card.appendChild(nickEl); card.appendChild(metaEl);
        // ban/mute: причина обязательна, срок выбирает админ; сервер — источник правды по срокам
        const punishRow = el('div', 'admin-row', '');
        const reasonInp = el('input', 'input compact', ''); reasonInp.placeholder = 'Причина (обязательно)'; reasonInp.style.cssText = 'flex:1;min-width:140px';
        punishRow.appendChild(reasonInp);
        card.appendChild(punishRow);
        // Срок — чипсы в нашем стиле вместо нативного <select> (родной попап выглядит чужеродно)
        let durValue = 'day';
        const durRow = el('div', 'chips', '');
        [['hour','1 час'],['day','1 день'],['7d','7 дней'],['30d','30 дней'],['permanent','Навсегда']].forEach(([v,t]) => {
          const c = el('button', 'chip' + (v === durValue ? ' active' : ''), t);
          c.addEventListener('click', () => { durValue = v; durRow.querySelectorAll('.chip').forEach(x => x.classList.remove('active')); c.classList.add('active'); });
          durRow.appendChild(c);
        });
        card.appendChild(durRow);
        const banBtn = el('button', 'btn danger compact', 'БАН'); banBtn.style.flex = '1';
        banBtn.addEventListener('click', async () => {
          if (!reasonInp.value.trim()) { toast('Обязательно напишите причину'); reasonInp.focus(); return; }
          banBtn.disabled = true;
          try { const {status,body} = await api('POST','/api/bans',{target_id: u.telegram_id, reason: reasonInp.value.trim(), duration: durValue});
            if (status===200 && body.ok) { toast('Забанен', 'success'); await SCREEN_RENDERERS.admin(); } else toastError(body); } catch(e){ toast('Ошибка соединения'); }
          banBtn.disabled = false;
        });
        const muteBtn = el('button', 'btn glass compact', 'МУТ'); muteBtn.style.flex = '1';
        muteBtn.addEventListener('click', async () => {
          if (!reasonInp.value.trim()) { toast('Обязательно напишите причину'); reasonInp.focus(); return; }
          muteBtn.disabled = true;
          try { const {status,body} = await api('POST','/api/mutes',{target_id: u.telegram_id, reason: reasonInp.value.trim(), duration: durValue});
            if (status===200 && body.ok) { toast('Замучен', 'success'); } else toastError(body); } catch(e){ toast('Ошибка соединения'); }
          muteBtn.disabled = false;
        });
        const banRow = el('div', 'admin-row', '');
        banRow.appendChild(banBtn); banRow.appendChild(muteBtn);
        card.appendChild(banRow);
        // role change
        const roleRow = el('div', 'admin-row', '');
        let roleValue = u.role || 'player';
        const roleChips = el('div', 'chips', ''); roleChips.style.flex = '1';
        [['player','Игрок'],['helper','Хелпер'],['admin','Админ']].forEach(([v,t]) => {
          const c = el('button', 'chip' + (v === roleValue ? ' active' : ''), t);
          c.addEventListener('click', () => { roleValue = v; roleChips.querySelectorAll('.chip').forEach(x => x.classList.remove('active')); c.classList.add('active'); });
          roleChips.appendChild(c);
        });
        const roleBtn = el('button', 'btn glass inline compact', 'РОЛЬ');
        roleBtn.addEventListener('click', async () => {
          if (!roleBtn._armed) { roleBtn._armed = true; roleBtn.textContent = 'ВЫ УВЕРЕНЫ?'; setTimeout(() => { roleBtn._armed = false; roleBtn.textContent = 'РОЛЬ'; }, 5000); return; }
          roleBtn.disabled = true;
          try { const {status,body} = await api('POST','/api/admin/role',{target_id: u.telegram_id, role: roleValue});
            if (status===200 && body.ok) { toast('Роль изменена', 'success'); SCREEN_RENDERERS.admin(); } else { toastError(body); roleBtn.disabled = false; roleBtn._armed = false; roleBtn.textContent = 'РОЛЬ'; } } catch(e){ toast('Ошибка соединения'); roleBtn.disabled = false; }
        });
        roleRow.appendChild(roleChips); roleRow.appendChild(roleBtn);
        card.appendChild(roleRow);
        // elo change
        const eloRow = el('div', 'admin-row', '');
        const eloInp = el('input', 'input compact', ''); eloInp.placeholder = 'Сколько ELO выдать'; eloInp.style.cssText = 'flex:1;min-width:0';
        const eloReason = el('input', 'input compact', ''); eloReason.placeholder = 'Причина выдачи *'; eloReason.style.cssText = 'flex:1;min-width:0';
        eloRow.appendChild(eloReason);
        const eloBtn = el('button', 'btn glass inline compact', 'ВЫДАТЬ');
        eloBtn.addEventListener('click', async () => {
          const v = parseInt(eloInp.value,10); if (isNaN(v)) { toast('Введите число'); return; }
          const rsn = eloReason.value.trim(); if (!rsn) { toast('Укажите причину выдачи ELO'); return; }
          eloBtn.disabled = true;
          try { const {status,body} = await api('POST','/api/admin/elo',{target_id: u.telegram_id, amount: v, reason: rsn});
            if (status===200 && body.ok) { toast('ELO выдан', 'success'); SCREEN_RENDERERS.admin(); } else { toastError(body); eloBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); eloBtn.disabled = false; }
        });
        eloRow.appendChild(eloInp); eloRow.appendChild(eloBtn);
        card.appendChild(eloRow);
        // ЧСП из карточки игрока (админ и developer; снятие — только developer на сервере)
        if (state.role === 'admin' || state.role === 'developer') {
          const chspRow = el('div', 'admin-row', '');
          const chspBtn = el('button', 'btn danger inline compact', 'ЧСП');
          chspBtn.addEventListener('click', () => {
            const ta = el('textarea','input',''); ta.placeholder = 'Причина ЧСП (минимум 10 символов) *'; ta.style.cssText = 'min-height:64px;resize:none';
            const swR = el('label',''); swR.style.cssText = 'display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;cursor:pointer';
            const swI = el('input','',''); swI.type = 'checkbox'; swI.style.cssText = 'width:20px;height:20px;accent-color:var(--accent)';
            const swT = el('span',''); swT.textContent = 'Без возможности обжалования';
            swR.appendChild(swI); swR.appendChild(swT);
            const bodyEl = el('div',''); bodyEl.style.cssText = 'display:flex;flex-direction:column;gap:8px';
            bodyEl.appendChild(ta); bodyEl.appendChild(swR);
            showSheet({ title: 'ЧСП для «' + (u.nick || '') + '»', bodyEl, confirmLabel: 'ВЫДАТЬ ЧСП', danger: true, onConfirm: async (close) => {
              const reason = ta.value.trim();
              if (reason.length < 10) { toast('Причина должна быть не короче 10 символов'); throw new Error('no'); }
              const r = await api('POST','/api/chsp',{target_id: u.telegram_id, reason, allow_appeal: !swI.checked});
              if (r.status === 200 && r.body.ok) { close(); toast('Игрок внесён в ЧСП', 'success'); }
              else { toastError(r.body); throw new Error('no'); }
            }});
          });
          chspRow.appendChild(chspBtn);
          card.appendChild(chspRow);
        }
        resBox.appendChild(card);
      });
    } catch(e){ toast('Ошибка'); }
  });
  // активные баны: список и снятие (сервер — источник правды по статусам)
  root.appendChild(makeSection('Активные баны'));
  const bansBox = el('div', '', '');
  root.appendChild(bansBox);
  try {
    const {status, body} = await api('GET', '/api/bans');
    const bans = (status === 200 && body && body.ok) ? (body.items || []) : [];
    if (!bans.length) bansBox.appendChild(emptyState(icon('shield',32), 'Активных банов нет'));
    bans.forEach(bn => {
      const until = bn.expires_at ? ('до ' + new Date(bn.expires_at * 1000).toLocaleString('ru-RU')) : 'навсегда';
      const card = el('div', 'glass', '');
      card.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:8px;margin-bottom:8px';
      const isChspBn = bn.type === 'chsp';
      const bnTitle = el('div', '', ''); bnTitle.style.cssText = 'font-weight:800;font-size:15px;overflow-wrap:anywhere'; bnTitle.textContent = (bn.nick || '?') + (isChspBn ? ' · ЧСП' : '');
      const bnSub = el('div', '', ''); bnSub.style.cssText = 'font-size:12px;color:var(--muted);overflow-wrap:anywhere'; bnSub.textContent = 'ID ' + bn.user_id + ' · ' + until + (bn.reason ? ' · ' + bn.reason : '');
      card.appendChild(bnTitle); card.appendChild(bnSub);
      const liftBtn = el('button', 'btn ' + (isChspBn ? 'danger' : 'glass') + ' inline', isChspBn ? 'СНЯТЬ ЧСП' : 'СНЯТЬ БАН');
      liftBtn.style.alignSelf = 'flex-start';
      liftBtn.addEventListener('click', async () => {
        liftBtn.disabled = true;
        try { const r = isChspBn ? await api('POST', '/api/chsp/' + bn.user_id + '/lift', {decision: 'lift'}) : await api('POST', '/api/bans/' + bn.id + '/lift'); if (r.status === 200 && r.body.ok) { toast(isChspBn ? 'ЧСП снят' : 'Бан снят', 'success'); await SCREEN_RENDERERS.admin(); } else { toastError(r.body); liftBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); liftBtn.disabled = false; }
        liftBtn.disabled = false;
      });
      card.appendChild(liftBtn);
      bansBox.appendChild(card);
    });
  } catch(e) { bansBox.appendChild(emptyState(icon('shield',32), 'Активных банов нет')); }
  // создание промокода
  root.appendChild(makeSection('Новый промокод'));
  const promoCard = el('div', 'glass', ''); promoCard.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:10px';
  const pCode = el('input','input',''); pCode.placeholder = 'Имя промокода (латиница)';
  const pUses = el('input','input',''); pUses.placeholder = 'Кол-во активаций (0 = без лимита)';
  const pPct = el('input','input',''); pPct.placeholder = 'Процент скидки 1-100';
  const pCreate = el('button','btn primary','СОЗДАТЬ ПРОМОКОД');
  pCreate.addEventListener('click', async () => {
    const code = (pCode.value || '').trim();
    if (!code) { toast('Введите имя промокода'); return; }
    const pct = parseInt(pPct.value,10);
    if (isNaN(pct) || pct < 1 || pct > 100) { toast('Процент от 1 до 100'); return; }
    const uses = parseInt(pUses.value,10);
    try {
      const {status,body} = await api('POST','/api/admin/promo',{code: code, type: 'discount', value: String(pct), limit_total: isNaN(uses)?0:uses, limit_per_user: 1});
      if (status===200 && body.ok) { toast('Промокод создан', 'success'); pCode.value=''; pUses.value=''; pPct.value=''; }
      else toast((body && body.error) || 'Ошибка');
    } catch(e){ toast('Ошибка: ' + (e && e.message ? e.message : e)); }
  });
  if (state.adminLastQuery) setTimeout(() => { try { btn.click(); } catch(e){} }, 0);
  promoCard.appendChild(pCode); promoCard.appendChild(pUses); promoCard.appendChild(pPct); promoCard.appendChild(pCreate);
  root.appendChild(promoCard);

  // Заказы: список + «Оплачено» (товар выдаётся один раз на сервере)
  root.appendChild(makeSection('Заказы'));
  const ordersBox = el('div', '', '');
  root.appendChild(ordersBox);
  try {
    const {body} = await api('GET', '/api/orders?mine=0');
    const orders = (body && body.ok) ? (body.items || []) : [];
    const pending = orders.filter(o => o.status === 'pending');
    if (!pending.length) ordersBox.appendChild(emptyState(icon('bag',32), 'Заказов в ожидании нет'));
    pending.forEach(o => {
      const card = el('div', 'glass admin-card', '');
      const t1 = el('div',''); t1.style.cssText = 'font-weight:800;font-size:14px;overflow-wrap:anywhere'; t1.textContent = o.item || 'Товар';
      const t2 = el('div',''); t2.style.cssText = 'font-size:12px;color:var(--muted)'; t2.textContent = 'Заказ #' + o.id + ' · игрок ' + o.user_id + ' · ' + (o.price_stars || 0) + ' Stars';
      card.appendChild(t1); card.appendChild(t2);
      const row = el('div', 'admin-row', '');
      const payBtn = el('button', 'btn primary inline compact', 'ОПЛАЧЕНО');
      payBtn.addEventListener('click', async () => {
        payBtn.disabled = true;
        try { const r = await api('POST', '/api/orders/' + o.id + '/pay', {}); if (r.status === 200 && r.body.ok) { toast('Товар выдан', 'success'); await SCREEN_RENDERERS.admin(); } else { toastError(r.body); payBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); payBtn.disabled = false; }
      });
      const cancelBtn = el('button', 'btn danger inline compact', 'ОТМЕНИТЬ');
      cancelBtn.addEventListener('click', async () => {
        cancelBtn.disabled = true;
        try { const r = await api('POST', '/api/orders/' + o.id + '/cancel', {}); if (r.status === 200 && r.body.ok) { toast('Заказ отменён', 'success'); await SCREEN_RENDERERS.admin(); } else { toastError(r.body); cancelBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); cancelBtn.disabled = false; }
      });
      row.appendChild(payBtn); row.appendChild(cancelBtn);
      card.appendChild(row);
      ordersBox.appendChild(card);
    });
  } catch(e){}

};

// ---------- экран: Поддержка ----------
SCREEN_RENDERERS.support = async function () {
  const root = $('screen-support');
  root.innerHTML = '';
  // заголовок с крестиком
  const head = el('div', '', '');
  head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:8px';
  head.appendChild(el('div', 'screen-title', 'Поддержка'));
  const closeX = el('button', 'icon-btn', icon('close', 18));
  closeX.style.cssText = 'cursor:pointer;color:var(--accent);background:transparent;border:none;padding:6px;';
  closeX.addEventListener('click', () => showScreen('home'));
  head.appendChild(closeX);
  root.appendChild(head);
  if (DEMO) { root.appendChild(emptyState(icon('chat',32), 'Демо-режим')); return; }
  // список тикетов
  let tickets = [];
  try { const {body} = await api('GET','/api/tickets?mine=1'); if (body && body.ok) tickets = body.items || []; } catch(e){}
  const openTickets = tickets.filter(t => t.status !== 'closed' && t.status !== 'archived');
  const closedTickets = tickets.filter(t => t.status === 'closed');
  const archivedTickets = tickets.filter(t => t.status === 'archived');
  root.appendChild(makeSection('Активные'));
  if (!openTickets.length) root.appendChild(emptyState(icon('chat',32), 'Активных нет'));
  openTickets.forEach(t => renderTicketBanner(root, t));
  root.appendChild(makeSection('Закрытые'));
  if (!closedTickets.length) root.appendChild(emptyState(icon('chat',32), 'Закрытых нет'));
  closedTickets.forEach(t => renderTicketBanner(root, t));
  if (archivedTickets.length) {
    root.appendChild(makeSection('В архиве'));
    archivedTickets.forEach(t => renderTicketBanner(root, t));
  }
  // Панель поддержки для admin/developer убрана: сверху и так складываются все тикеты
  if (false) {
    root.appendChild(makeSection('Панель поддержки'));
    const tab = state.supportTab || 'active';
    const row = el('div','row','');
    [['active','АКТИВНЫЕ'],['closed','ЗАКРЫТЫЕ (НА ПРОВЕРКЕ)'],['archive','АРХИВ']].forEach(([v,label]) => {
      const b = el('button','btn ' + (tab === v ? 'primary' : 'glass') + ' inline', label);
      b.addEventListener('click', () => { state.supportTab = v; SCREEN_RENDERERS.support(); });
      row.appendChild(b);
    });
    root.appendChild(row);
    try {
      const {body} = await api('GET','/api/tickets?view=' + tab);
      const items = (body && body.ok) ? (body.items || []) : [];
      if (!items.length) root.appendChild(emptyState(icon('chat',32), tab === 'archive' ? 'Архив пуст' : (tab === 'active' ? 'Активных заявок нет' : 'Закрытых на проверке нет')));
      items.forEach(t => renderTicketBanner(root, t));
    } catch(e){}
  }
  // создать заявку
  root.appendChild(makeSection('Новая заявка'));
  const subj = el('input', 'input', ''); subj.placeholder = 'Тема'; subj.style.marginBottom = '8px';
  if (state.supportDraft) { subj.value = state.supportDraft.subject || ''; }
  root.appendChild(subj);
  const msg = el('textarea', 'input', ''); msg.placeholder = 'Сообщение'; msg.style.cssText = 'margin-bottom:8px;min-height:80px;resize:none';
  if (state.supportDraft) { msg.value = state.supportDraft.message || ''; state.supportDraft = null; }
  root.appendChild(msg);
  const btn = el('button', 'btn primary', 'ОТПРАВИТЬ');
  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = 'ОТПРАВКА...';
    try {
      const {status,body} = await api('POST','/api/tickets',{subject: subj.value, message: msg.value});
      if (status === 200 && body.ok) { toast('Заявка создана', 'success'); subj.value=''; msg.value=''; if (body.ticket_id) { state.currentTicket = body.ticket_id; showScreen('ticket'); } else { await SCREEN_RENDERERS.support(); } }
      else toast((body && body.error) || 'Ошибка');
    } catch(e){ toast('Ошибка: ' + (e && e.message ? e.message : e)); }
    finally { btn.disabled = false; btn.textContent = 'ОТПРАВИТЬ'; }
  });
  root.appendChild(btn);
};
function renderTicketBanner(root, t) {
  const b = banner({ icon: icon('chat',22), title: t.subject || ('Тикет #' + t.id), sub: 'Тикет #' + t.id + (t.category === 'Обжалование ЧСП' ? ' · ' + t.category : ''), right: '<span style="color:' + ticketStatusColor(t.status) + '">' + ticketStatusText(t.status) + '</span>', noChevron: true });
  b.classList.add('ticket-banner');
  const ch = b.querySelector('.chev'); if (ch) ch.remove();
  b.style.cursor = 'pointer';
  b.addEventListener('click', () => { state.currentTicket = t.id; showScreen('ticket'); });
  if (isDevClient()) {
    b.style.flexWrap = 'wrap';
    const delT = el('button','btn danger inline compact','УДАЛИТЬ');
    delT.style.cssText = 'margin:8px 12px 12px;align-self:flex-start';
    delT.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!delT._armed) { delT._armed = true; delT.textContent = 'ТОЧНО УДАЛИТЬ?'; setTimeout(() => { delT._armed = false; delT.textContent = 'УДАЛИТЬ'; }, 4000); return; }
      try { const r = await api('POST','/api/tickets/' + t.id + '/delete', {}); if (r.status === 200 && r.body.ok) { toast('Заявка удалена', 'success'); SCREEN_RENDERERS.support(); } else toastError(r.body); } catch(err){ toast('Ошибка соединения'); }
    });
    b.appendChild(delT);
  }
  root.appendChild(b);
}

// ---------- экран: Тикет (чат) ----------
SCREEN_RENDERERS.ticket = async function () {
  const root = $('screen-ticket');
  root.innerHTML = '';
  const tid = state.currentTicket;
  root.appendChild(el('div', 'screen-title', 'Тикет #' + (tid||'')));
  if (DEMO || !tid) { root.appendChild(emptyState(icon('chat',32), 'Нет данных')); return; }
  let ticket = null, msgs = [];
  try {
    const {body} = await api('GET','/api/tickets/' + tid + '/messages');
    if (body && body.ok) { msgs = body.items || []; ticket = body.ticket; }
  } catch(e){}
  const st = ticket ? ticket.status : '';
  if (ticket) {
    const info = el('div','glass','');
    info.style.cssText = 'padding:10px 14px;margin-bottom:8px;font-size:13px;display:flex;align-items:center;gap:8px';
    const titleSpan = el('span',''); titleSpan.style.cssText = 'flex:1;min-width:0;overflow-wrap:anywhere';
    titleSpan.textContent = ticket.title || '';
    const statusSpan = el('span',''); statusSpan.style.cssText = 'font-weight:800;color:' + ticketStatusColor(st);
    statusSpan.textContent = ticketStatusText(st);
    info.appendChild(titleSpan); info.appendChild(statusSpan);
    root.appendChild(info);
  }
  const list = el('div','glass','');
  list.id = 'ticket-msg-list';
  list.style.cssText = 'padding:10px;display:flex;flex-direction:column;gap:8px;max-height:70vh;min-height:40vh;overflow:auto;margin-bottom:8px';
  if (!msgs.length) list.appendChild(emptyState(icon('chat',32), 'Сообщений нет'));
  msgs.forEach(m => {
    const sender = m.sender || {id: m.sender_id, nick: (m.role||''), avatar: '', role: (m.role||'player')};
    const isMe = String(m.sender_id) === String(state.user.tgId);
    const row = el('div','');
    row.style.cssText = 'display:flex;gap:8px;max-width:92%;' + (isMe ? 'align-self:flex-end;flex-direction:row-reverse' : 'align-self:flex-start');
    const av = PlayerAvatar(sender, 36);
    av.style.cursor = 'pointer';
    av.addEventListener('click', () => openUserProfile(sender.id));
    const bubble = el('div','');
    bubble.style.cssText = 'padding:8px 10px;border-radius:10px;background:' + (isMe ? 'rgba(255,122,26,.15)' : 'rgba(255,255,255,.06)');
    const isOwner = ticket && String(m.sender_id) === String(ticket.user_id);
    const senderRole = sender.role || m.role || '';
    const roleLabel = { developer: 'Разработчик', admin: 'Админ', helper: 'Хелпер' }[senderRole] || '';
    const label = roleLabel ? (roleLabel + ' · ' + (sender.nick||'')) : (isOwner ? ('ID ' + (sender.id||'') + ' · ' + (sender.nick||'')) : ('Игрок · ' + (sender.nick||'')));
    const nameEl = el('div','');
    nameEl.style.cssText = 'font-size:11px;color:var(--muted);margin-bottom:2px;cursor:pointer;font-weight:700';
    nameEl.textContent = label;
    nameEl.addEventListener('click', () => openUserProfile(sender.id));
    const textEl = el('div','');
    textEl.style.cssText = 'font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere';
    textEl.textContent = m.text || '';
    bubble.appendChild(nameEl);
    bubble.appendChild(textEl);
    if (m.ts) {
      const timeEl = el('div','');
      timeEl.style.cssText = 'font-size:10px;color:var(--muted);margin-top:3px;text-align:' + (isMe ? 'right' : 'left');
      timeEl.textContent = new Date(m.ts * 1000).toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
      bubble.appendChild(timeEl);
    }
    row.appendChild(av);
    row.appendChild(bubble);
    list.appendChild(row);
  });
  root.appendChild(list);
  setTimeout(() => { list.scrollTop = list.scrollHeight; }, 50);

  const inp = el('textarea','input',''); inp.id = 'ticket-input'; inp.placeholder = 'Сообщение'; inp.style.cssText = 'min-height:60px;margin-bottom:8px;resize:none';
  root.appendChild(inp);
  const row = el('div',''); row.style.cssText = 'display:flex;gap:8px';
  const sendBtn = el('button','btn primary','ОТПРАВИТЬ');
  sendBtn.style.flex = '1';
  sendBtn.addEventListener('click', async () => {
    const text = inp.value.trim();
    if (!text) return;
    sendBtn.disabled = true; sendBtn.textContent = 'ОТПРАВКА...';
    try {
      const {status,body} = await api('POST','/api/tickets/' + tid + '/reply', {text});
      if (status === 200 && body.ok) { inp.value = ''; await SCREEN_RENDERERS.ticket(); }
      else { toastError(body); if (body && body.error === 'ticket_closed') await SCREEN_RENDERERS.ticket(); }
    } catch(e){ toast('Ошибка: ' + (e && e.message ? e.message : e)); }
    finally { sendBtn.disabled = false; sendBtn.textContent = 'ОТПРАВИТЬ'; }
  });
  const closed = st === 'closed';
  const archived = st === 'archived';
  const closedPast = closed && (!ticket || !ticket.reopened_until || Math.floor(Date.now()/1000) > ticket.reopened_until);
  if (closedPast) row.style.display = 'none';
  if (archived) {
    inp.disabled = true; inp.placeholder = 'Заявка в архиве — только чтение'; sendBtn.disabled = true;
  } else if (closedPast) {
    inp.disabled = true; inp.placeholder = 'Заявка закрыта'; sendBtn.disabled = true;
  } else if (closed) {
    inp.placeholder = 'Заявка закрыта · напишите в течение 24 ч — она откроется снова';
  }
  row.appendChild(sendBtn);
  const closeBtn = el('button','btn danger','ЗАКРЫТЬ');
  closeBtn.addEventListener('click', async () => {
    closeBtn.disabled = true; closeBtn.textContent = 'ЗАКРЫТИЕ...';
    try {
      const {status,body} = await api('POST','/api/tickets/' + tid + '/close', {reason:'done'});
      if (status === 200 && body.ok) { toast('Заявка закрыта', 'success'); await SCREEN_RENDERERS.ticket(); }
      else toast((body && body.error) || 'Ошибка');
    } catch(e){ toast('Ошибка: ' + (e && e.message ? e.message : e)); closeBtn.textContent = 'ЗАКРЫТЬ'; }
    finally { closeBtn.disabled = false; }
  });
  if (!closed && !archived) row.appendChild(closeBtn);
  root.appendChild(row);
  if (archived) {
    const ar = el('div','glass','Заявка в архиве');
    ar.style.cssText = 'padding:10px 14px;margin-top:8px;text-align:center;font-weight:800;font-size:13px;color:var(--muted)';
    root.appendChild(ar);
  } else if (closed && (state.role === 'admin' || state.role === 'developer')) {
    const archBtn = el('button','btn glass','ЗАКИНУТЬ В АРХИВ');
    archBtn.style.marginTop = '8px';
    archBtn.addEventListener('click', async () => {
      archBtn.disabled = true;
      try { const r = await api('POST','/api/tickets/' + tid + '/archive', {}); if (r.status === 200 && r.body.ok) { toast('Заявка в архиве', 'success'); await SCREEN_RENDERERS.ticket(); } else { toastError(r.body); archBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); archBtn.disabled = false; }
    });
    root.appendChild(archBtn);
  }
  if (isDevClient() && !archived) {
    const delBtn = el('button','btn danger','УДАЛИТЬ ЗАЯВКУ');
    delBtn.style.marginTop = '8px';
    delBtn.addEventListener('click', async () => {
      if (!delBtn._armed) { delBtn._armed = true; delBtn.textContent = 'ВЫ УВЕРЕНЫ?'; setTimeout(() => { delBtn._armed = false; delBtn.textContent = 'УДАЛИТЬ ЗАЯВКУ'; }, 5000); return; }
      delBtn.disabled = true;
      try { const r = await api('POST','/api/tickets/' + tid + '/delete', {}); if (r.status === 200 && r.body.ok) { toast('Заявка удалена', 'success'); showScreen('support'); } else { toastError(r.body); delBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); delBtn.disabled = false; }
    });
    root.appendChild(delBtn);
  }
  if (closed) {
    const closedStatus = el('div','glass','Заявка закрыта');
    closedStatus.style.cssText = 'padding:10px 14px;margin-top:8px;text-align:center;font-weight:800;font-size:13px;color:var(--red)';
    root.appendChild(closedStatus);
    if (closedPast) {
      const newBtn = el('button','btn primary','СОЗДАТЬ НОВУЮ ЗАЯВКУ');
      newBtn.style.marginTop = '8px';
      newBtn.addEventListener('click', () => { if (state._ticketPoll) { clearInterval(state._ticketPoll); state._ticketPoll = null; } showScreen('support'); });
      root.appendChild(newBtn);
    }
  }
  const back = el('button','btn glass','НАЗАД');
  back.style.marginTop = '8px';
  back.addEventListener('click', () => { if (state._ticketPoll) { clearInterval(state._ticketPoll); state._ticketPoll = null; } showScreen('support'); });
  root.appendChild(back);
  if (state.chsp && state.chsp.active) {
    const toChsp = el('button','btn primary','ПЕРЕЙТИ К ГЛАВНОМУ МЕНЮ ЧСП');
    toChsp.style.marginTop = '8px';
    toChsp.addEventListener('click', () => showScreen('chsp'));
    root.appendChild(toChsp);
  }

  // сохранить сигнатуру для умного polling
  state._ticketSig = (msgs ? msgs.length : 0) + ':' + (st || '');
  // восстановить ввод/скролл после перерисовки
  const restore = state._ticketRestore;
  if (restore) {
    const inpR = $('ticket-input');
    if (inpR) { inpR.value = restore.value || ''; if (restore.focus) inpR.focus(); }
    const listR = $('ticket-msg-list');
    if (listR) listR.scrollTop = restore.scroll || 0;
    state._ticketRestore = null;
  }
  if (state._ticketPoll) clearInterval(state._ticketPoll);
  state._ticketPoll = setInterval(async () => {
    if (state.currentScreen !== 'ticket' || state.currentTicket !== tid) { clearInterval(state._ticketPoll); state._ticketPoll = null; return; }
    if (document.hidden) return;
    try {
      const {body} = await api('GET','/api/tickets/' + tid + '/messages');
      if (!body || !body.ok) return;
      const newMsgs = body.items || [];
      const newSt = body.ticket ? body.ticket.status : st;
      const newSig = newMsgs.length + ':' + newSt;
      if (newSig === state._ticketSig) return;
      // toast on close transition
      if (newSt === 'closed' && st !== 'closed') toast('Заявка закрыта', 'success');
      const inpEl = $('ticket-input');
      const savedValue = inpEl ? inpEl.value : '';
      const hadFocus = document.activeElement === inpEl;
      const listEl = $('ticket-msg-list');
      const savedScroll = listEl ? listEl.scrollTop : 0;
      state._ticketRestore = { value: savedValue, focus: hadFocus, scroll: savedScroll };
      state._ticketSig = newSig;
      await SCREEN_RENDERERS.ticket();
    } catch (e) {}
  }, 2500);
};

// ---------- экраны: Личные сообщения ----------
SCREEN_RENDERERS.dm = async function () {
  const root = $('screen-dm');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Сообщения'));
  if (DEMO) { root.appendChild(emptyState(icon('chat',32), 'Демо-режим')); return; }
  // поиск игрока для нового чата
  const searchInp = el('input', 'input', ''); searchInp.placeholder = 'Найти игрока, чтобы написать\u2026'; searchInp.style.marginBottom = '8px';
  root.appendChild(searchInp);
  const searchRes = el('div', '', '');
  root.appendChild(searchRes);
  let searchTimer = null;
  searchInp.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = searchInp.value.trim();
    searchRes.innerHTML = '';
    if (q.length < 2) return;
    searchTimer = setTimeout(async () => {
      try {
        const {body} = await api('GET', '/api/users/search?q=' + encodeURIComponent(q));
        const items = (body && body.ok) ? (body.items || []) : [];
        if (!items.length) { searchRes.appendChild(emptyState(icon('user',32), 'Не найдено')); return; }
        items.forEach(u => {
          const row = el('div', 'glass dm-row', '');
          const _av = dmAvatarEl(u.avatar, u.level, u.is_banned, u.equipped_frame_color); makePlayerClickable(_av, u.telegram_id); row.appendChild(_av);
          const b = el('div', 'dm-body', '');
          const nm = el('div', 'dm-name', ''); nm.textContent = u.is_banned ? 'Игрок заблокирован' : (u.nick || '—');
          const sb = el('div', '', ''); sb.style.cssText = 'font-size:12px;color:var(--muted)'; sb.textContent = u.is_banned ? 'заблокирован · ID ' + (u.short_id || '—') : 'ID ' + (u.short_id || '—');
          b.appendChild(nm); b.appendChild(sb); row.appendChild(b);
          row.addEventListener('click', async () => {
            const r = await api('POST', '/api/dm/open', {user_id: u.telegram_id});
            if (r.status === 200 && r.body.ok) { state.currentDm = r.body.thread_id; state.currentDmOther = u; showScreen('dmchat'); }
            else toastError(r.body);
          });
          searchRes.appendChild(row);
        });
      } catch(e){ toast('Ошибка соединения'); }
    }, 300);
  });
  // список чатов
  const listBox = el('div', '', '');
  root.appendChild(listBox);
  let threads = [];
  try { const {body} = await api('GET', '/api/dm/threads'); if (body && body.ok) threads = body.items || []; } catch(e){}
  if (!threads.length) listBox.appendChild(emptyState(icon('chat',32), 'Чатов пока нет. Найдите игрока выше.'));
  threads.forEach(th => {
    const row = el('div', 'glass dm-row', '');
    const _av2 = dmAvatarEl(th.other_avatar, th.other_level, th.other_is_banned, th.other_frame_color); makePlayerClickable(_av2, th.other_id); row.appendChild(_av2);
    const b = el('div', 'dm-body', '');
    const nm = el('div', 'dm-name', ''); nm.textContent = th.other_is_banned ? 'Игрок заблокирован' : (th.other_nick || '—');
    const lt = el('div', 'dm-last', ''); lt.textContent = th.other_is_banned ? 'заблокирован' : (th.last_text || 'Нет сообщений');
    b.appendChild(nm); b.appendChild(lt); row.appendChild(b);
    if (th.last_ts) {
      const tm = el('div', '', ''); tm.style.cssText = 'flex:0 0 auto;font-size:11px;color:var(--muted)';
      tm.textContent = new Date(th.last_ts * 1000).toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
      row.appendChild(tm);
    }
    if (th.unread > 0) { const bd = el('div', 'dm-badge', String(th.unread)); row.appendChild(bd); }
    row.addEventListener('click', () => {
      state.currentDm = th.id;
      state.currentDmOther = {telegram_id: th.other_id, nick: th.other_nick, avatar: th.other_avatar, level: th.other_level, is_banned: !!th.other_is_banned};
      showScreen('dmchat');
    });
    listBox.appendChild(row);
  });
};
function dmAvatarEl(avatar, level, banned, frameColor) {
  const wrap = el('div', ''); wrap.style.cssText = 'position:relative;width:48px;height:48px;flex:0 0 48px';
  if (banned) {
    const ph = el('div', ''); ph.style.cssText = 'width:48px;height:48px;border-radius:29%;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center;color:var(--red)';
    ph.innerHTML = icon('close', 22);
    wrap.appendChild(ph);
    return wrap;
  }
  wrap.appendChild(avatarEl({ avatar, equipped_frame_color: frameColor || '' }, 48));
  if (level) {
    const li = el('img', ''); li.src = levelIcon(level);
    li.style.cssText = 'position:absolute;right:1px;bottom:1px;width:17px;height:17px;pointer-events:none';
    wrap.appendChild(li);
  }
  return wrap;
}
SCREEN_RENDERERS.dmchat = async function () {
  const root = $('screen-dmchat');
  root.innerHTML = '';
  const tidThread = state.currentDm;
  const other = state.currentDmOther || {};
  root.appendChild(el('div', 'screen-title', 'Чат'));
  if (DEMO || !tidThread) { root.appendChild(emptyState(icon('chat',32), 'Нет данных')); return; }
  let msgs = [];
  try { const {body} = await api('GET', '/api/dm/' + tidThread + '/messages'); if (body && body.ok) { msgs = body.items || []; if (body.other_id) other.is_banned = !!body.other_is_banned; if (body.other_nick) other.nick = body.other_nick; if (body.other_avatar !== undefined) other.avatar = body.other_avatar; if (body.other_level) other.level = body.other_level; } } catch(e){}
  const isBannedOther = !!other.is_banned;
  const head = el('div', 'glass', '');
  head.style.cssText = 'padding:10px 12px;display:flex;align-items:center;gap:10px';
  const _headAv = dmAvatarEl(other.avatar, other.level, isBannedOther); makePlayerClickable(_headAv, other.telegram_id); head.appendChild(_headAv);
  const hb = el('div', ''); hb.style.cssText = 'flex:1;min-width:0';
  const hn = el('div', ''); hn.style.cssText = 'font-weight:800;font-size:15px;overflow-wrap:anywhere'; hn.textContent = isBannedOther ? 'Игрок заблокирован' : (other.nick || '—');
  hb.appendChild(hn);
  if (isBannedOther) { const hs = el('div', ''); hs.style.cssText = 'font-size:12px;color:var(--red);font-weight:700'; hs.textContent = 'заблокирован'; hb.appendChild(hs); }
  head.appendChild(hb);
  if (!isBannedOther) {
    const blockBtn = el('button', 'btn glass inline compact', 'ЗАБЛОКИРОВАТЬ');
    blockBtn.addEventListener('click', async () => {
      try { const r = await api('POST', '/api/blocks', {target_id: other.telegram_id}); if (r.status === 200 && r.body.ok) { toast('Пользователь заблокирован', 'success'); showScreen('dm'); } else toastError(r.body); } catch(e){ toast('Ошибка соединения'); }
    });
    head.appendChild(blockBtn);
  }
  root.appendChild(head);
  if (isBannedOther) {
    const bb = el('div', 'glass', ''); bb.style.cssText = 'padding:14px;text-align:center;font-weight:900;font-size:18px;color:var(--red);text-transform:uppercase;letter-spacing:.05em'; bb.textContent = 'Игрок Заблокирован';
    root.appendChild(bb);
  }
  const list = el('div', 'glass', '');
  list.id = 'dm-msg-list';
  list.style.cssText = 'padding:10px;display:flex;flex-direction:column;gap:8px;max-height:62vh;min-height:36vh;overflow:auto';
  if (!msgs.length) list.appendChild(emptyState(icon('chat',32), 'Сообщений нет'));
  const isStaff = state.role === 'helper' || state.role === 'admin' || state.role === 'developer';
  msgs.forEach(m => {
    const isMe = String(m.sender_id) === String(state.user.tgId);
    const row = el('div', '');
    row.style.cssText = 'display:flex;flex-direction:column;gap:2px;max-width:92%;' + (isMe ? 'align-self:flex-end;align-items:flex-end' : 'align-self:flex-start;align-items:flex-start');
    const bubble = el('div', '');
    bubble.style.cssText = 'padding:8px 10px;border-radius:12px;background:' + (isMe ? 'rgba(255,122,26,.15)' : 'rgba(255,255,255,.06)') + ';font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere';
    bubble.textContent = m.hidden ? 'Сообщение скрыто' : (m.text || '');
    if (m.hidden) bubble.style.cssText += ';font-style:italic;color:var(--muted)';
    row.appendChild(bubble);
    if (m.ts) {
      const tm = el('div', ''); tm.style.cssText = 'font-size:10px;color:var(--muted)';
      tm.textContent = new Date(m.ts * 1000).toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
      row.appendChild(tm);
    }
    if (!m.hidden && !isMe) {
      const rep = el('button', 'btn glass inline compact', 'ЖАЛОБА');
      rep.style.fontSize = '11px'; rep.style.padding = '5px 10px';
      rep.addEventListener('click', async () => {
        rep.disabled = true;
        try { const r = await api('POST', '/api/dm/' + tidThread + '/messages/' + m.id + '/report', {}); if (r.status === 200 && r.body.ok) toast('Жалоба отправлена', 'success'); else toastError(r.body); } catch(e){ toast('Ошибка соединения'); }
        rep.disabled = false;
      });
      row.appendChild(rep);
    }
    if (isStaff && !m.hidden) {
      const hide = el('button', 'btn danger inline compact', 'СКРЫТЬ');
      hide.style.fontSize = '11px'; hide.style.padding = '5px 10px';
      hide.addEventListener('click', async () => {
        hide.disabled = true;
        try { const r = await api('POST', '/api/dm/' + tidThread + '/messages/' + m.id + '/hide', {}); if (r.status === 200 && r.body.ok) { toast('Сообщение скрыто', 'success'); await SCREEN_RENDERERS.dmchat(); } else toastError(r.body); } catch(e){ toast('Ошибка соединения'); }
        hide.disabled = false;
      });
      row.appendChild(hide);
    }
    list.appendChild(row);
  });
  root.appendChild(list);
  setTimeout(() => { list.scrollTop = list.scrollHeight; }, 50);

  if (!isBannedOther) {
    const inp = el('textarea', 'input', ''); inp.id = 'dm-input'; inp.placeholder = 'Сообщение';
    inp.style.cssText = 'min-height:52px;margin-top:8px;resize:none';
    root.appendChild(inp);
    const sendBtn = el('button', 'btn primary', 'ОТПРАВИТЬ');
    sendBtn.style.marginTop = '8px';
    sendBtn.addEventListener('click', async () => {
      const text = inp.value.trim(); if (!text || sendBtn.disabled) return;
      sendBtn.disabled = true;
      try { const r = await api('POST', '/api/dm/' + tidThread + '/send', {text}); if (r.status === 200 && r.body.ok) { inp.value = ''; await SCREEN_RENDERERS.dmchat(); } else toastError(r.body); } catch(e){ toast('Ошибка соединения'); }
      sendBtn.disabled = false;
    });
    root.appendChild(sendBtn);
  }
  const back = el('button', 'btn glass', 'НАЗАД');
  back.style.marginTop = '8px';
  back.addEventListener('click', () => { if (state._dmPoll) { clearInterval(state._dmPoll); state._dmPoll = null; } showScreen('dm'); });
  root.appendChild(back);

  state._dmSig = msgs.length + ':' + (msgs.length ? msgs[msgs.length - 1].id : 0) + ':' + (isBannedOther ? 1 : 0);
  if (state._dmPoll) clearInterval(state._dmPoll);
  state._dmPoll = setInterval(async () => {
    if (state.currentScreen !== 'dmchat' || state.currentDm !== tidThread) { clearInterval(state._dmPoll); state._dmPoll = null; return; }
    if (document.hidden) return;
    try {
      const {body} = await api('GET', '/api/dm/' + tidThread + '/messages');
      if (!body || !body.ok) return;
      const nm = body.items || [];
      const sig = nm.length + ':' + (nm.length ? nm[nm.length - 1].id : 0) + ':' + (body.other_is_banned ? 1 : 0);
      if (sig === state._dmSig) return;
      state._dmSig = sig;
      const _sv = captureViewState();
      await SCREEN_RENDERERS.dmchat();
      restoreViewState(_sv);
    } catch(e){}
  }, 3000);
};

// ---------- экран: Жалоба (чат с автором + доказательства + решения) ----------
SCREEN_RENDERERS.complaint = async function () {
  const root = $('screen-complaint');
  root.innerHTML = '';
  const cid = state.currentComplaint;
  root.appendChild(el('div', 'screen-title', 'Жалоба #' + (cid || '')));
  if (DEMO || !cid) { root.appendChild(emptyState(icon('flag',32), 'Нет данных')); return; }
  let cp = null, msgs = [];
  try {
    const {body} = await api('GET', '/api/complaints/' + cid + '/messages');
    if (body && body.ok) { cp = body.complaint; msgs = body.items || []; }
  } catch(e){}
  if (!cp) { root.appendChild(emptyState(icon('flag',32), 'Жалоба не найдена')); return; }
  const isStaff = ['helper','admin','developer'].includes(state.role);
  const isAuthor = String(cp.reporter_id) === String(state.user.tgId);
  // --- карточка жалобы ---
  const info = el('div','glass',''); info.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:6px;font-size:13px';
  const mkLine = (label, val) => {
    const d = el('div',''); d.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
    const l = el('span',''); l.style.cssText = 'color:var(--muted);font-weight:700'; l.textContent = label;
    const v = el('span',''); v.style.cssText = 'overflow-wrap:anywhere;flex:1;min-width:0'; v.textContent = val || '—';
    d.appendChild(l); d.appendChild(v); info.appendChild(d);
  };
  mkLine('Причина:', cp.reason);
  if (cp.comment) mkLine('Комментарий:', cp.comment);
  mkLine('Статус:', cp.status === 'active' ? 'Активна' : 'Закрыта');
  if (cp.taken_by) mkLine('Взял:', cp.taken_nick || cp.taken_by);
  if (cp.status !== 'active' && cp.resolution) mkLine('Итог:', cp.resolution);
  root.appendChild(info);
  // --- доказательства автора ---
  if (cp.screenshot) {
    root.appendChild(makeSection('Доказательства'));
    const ev = el('div','glass',''); ev.style.cssText = 'padding:10px;display:flex;gap:8px;flex-wrap:wrap';
    const th = el('img',''); th.src = cp.screenshot; th.alt = 'Скриншот-доказательство';
    th.style.cssText = 'width:100%;max-height:220px;object-fit:contain;border-radius:12px;cursor:pointer;background:rgba(0,0,0,.3)';
    th.addEventListener('click', () => {
      const viewer = el('div',''); viewer.style.cssText = 'position:fixed;inset:0;z-index:500;background:rgba(0,0,0,.92);display:flex;align-items:center;justify-content:center;padding:16px;cursor:pointer';
      const big = el('img',''); big.src = cp.screenshot; big.alt = 'Скриншот-доказательство';
      big.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;border-radius:12px';
      viewer.appendChild(big);
      viewer.addEventListener('click', () => viewer.remove());
      document.body.appendChild(viewer);
    });
    ev.appendChild(th);
    const hint = el('div',''); hint.style.cssText = 'font-size:12px;color:var(--muted)'; hint.textContent = 'Нажмите, чтобы открыть на весь экран';
    ev.appendChild(hint);
    root.appendChild(ev);
  }
  // --- быстрые кнопки профилей ---
  const profRow = el('div','row','');
  const pBtn = (label, uid) => { const b = el('button','btn glass inline', label); b.style.flex = '1'; b.addEventListener('click', () => openUserProfile(uid)); return b; };
  profRow.appendChild(pBtn('Профиль автора', cp.reporter_id));
  profRow.appendChild(pBtn('Профиль обвиняемого', cp.target_id));
  root.appendChild(profRow);
  // --- решения (хелпер/admin) ---
  const canDecide = isStaff && cp.status === 'active' && (!cp.taken_by || String(cp.taken_by) === String(state.user.tgId) || state.role === 'admin' || state.role === 'developer');
  if (isStaff && cp.status === 'active' && String(cp.taken_by) !== String(state.user.tgId)) {
    const takeB = el('button','btn primary','ВЗЯТЬ ЖАЛОБУ'); takeB.style.marginTop = '8px';
    takeB.addEventListener('click', async () => {
      takeB.disabled = true;
      try { const r = await api('POST','/api/complaints/' + cid + '/take', {}); if (r.status === 200 && r.body.ok) { toast('Жалоба взята', 'success'); SCREEN_RENDERERS.complaint(); } else { toastError(r.body); takeB.disabled = false; } } catch(e){ toast('Ошибка соединения'); takeB.disabled = false; }
    });
    root.appendChild(takeB);
  }
  if (canDecide) {
    root.appendChild(makeSection('Решение'));
    const decBox = el('div','glass',''); decBox.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:8px';
    // одобрить: тип + срок + причина
    let pun = 'ban', dur = 'day';
    const punRow = el('div','row','');
    const punBtns = {};
    [['ban','Бан'],['mute','Мут'],['warn','Предупреждение']].forEach(([v,label]) => {
      const b = el('button','btn ' + (v === pun ? 'primary' : 'glass') + ' inline compact', label.toUpperCase());
      b.style.flex = '1';
      b.addEventListener('click', () => { pun = v; Object.entries(punBtns).forEach(([k,bb]) => { bb.classList.toggle('primary', k === v); bb.classList.toggle('glass', k !== v); }); durRow.style.display = v === 'warn' ? 'none' : 'flex'; });
      punBtns[v] = b; punRow.appendChild(b);
    });
    decBox.appendChild(punRow);
    const durRow = el('div','row','');
    const durBtns = {};
    [['hour','1 час'],['day','1 день'],['7d','7 дней'],['30d','30 дней'],['permanent','Навсегда']].forEach(([v,label]) => {
      const b = el('button','btn ' + (v === dur ? 'primary' : 'glass') + ' inline compact', label.toUpperCase());
      b.style.flex = '1';
      b.addEventListener('click', () => { dur = v; Object.entries(durBtns).forEach(([k,bb]) => { bb.classList.toggle('primary', k === v); bb.classList.toggle('glass', k !== v); }); });
      durBtns[v] = b; durRow.appendChild(b);
    });
    decBox.appendChild(durRow);
    const apprReason = el('textarea','input',''); apprReason.placeholder = 'Причина наказания *'; apprReason.style.cssText = 'min-height:56px;resize:none';
    const apprBtn = el('button','btn primary','ОДОБРИТЬ');
    apprBtn.addEventListener('click', async () => {
      const reason = apprReason.value.trim();
      if (!reason) { toast('Укажите причину'); return; }
      if (!apprBtn._armed) { apprBtn._armed = true; apprBtn.textContent = 'ВЫ УВЕРЕНЫ?'; setTimeout(() => { apprBtn._armed = false; apprBtn.textContent = 'ОДОБРИТЬ'; }, 5000); return; }
      apprBtn.disabled = true;
      try { const r = await api('POST','/api/complaints/' + cid + '/resolve', {decision: 'approve', punishment: pun, duration: dur, reason}); if (r.status === 200 && r.body.ok) { toast('Жалоба одобрена', 'success'); SCREEN_RENDERERS.complaint(); } else { toastError(r.body); apprBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); apprBtn.disabled = false; }
    });
    decBox.appendChild(apprReason); decBox.appendChild(apprBtn);
    // отклонить: причина обязательна
    const rejReason = el('input','input',''); rejReason.placeholder = 'Причина отклонения *';
    const rejBtn = el('button','btn glass','ОТКЛОНИТЬ');
    rejBtn.addEventListener('click', async () => {
      const reason = rejReason.value.trim();
      if (!reason) { toast('Укажите причину отклонения'); return; }
      rejBtn.disabled = true;
      try { const r = await api('POST','/api/complaints/' + cid + '/resolve', {decision: 'reject', reason}); if (r.status === 200 && r.body.ok) { toast('Жалоба отклонена', 'success'); SCREEN_RENDERERS.complaint(); } else { toastError(r.body); rejBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); rejBtn.disabled = false; }
    });
    decBox.appendChild(rejReason); decBox.appendChild(rejBtn);
    const closeBtn = el('button','btn danger','ЗАКРЫТЬ БЕЗ РЕШЕНИЯ');
    closeBtn.addEventListener('click', async () => {
      if (!closeBtn._armed) { closeBtn._armed = true; closeBtn.textContent = 'ВЫ УВЕРЕНЫ?'; setTimeout(() => { closeBtn._armed = false; closeBtn.textContent = 'ЗАКРЫТЬ БЕЗ РЕШЕНИЯ'; }, 5000); return; }
      closeBtn.disabled = true;
      try { const r = await api('POST','/api/complaints/' + cid + '/resolve', {decision: 'close'}); if (r.status === 200 && r.body.ok) { toast('Жалоба закрыта', 'success'); SCREEN_RENDERERS.complaint(); } else { toastError(r.body); closeBtn.disabled = false; } } catch(e){ toast('Ошибка соединения'); closeBtn.disabled = false; }
    });
    decBox.appendChild(closeBtn);
    root.appendChild(decBox);
  }
  if (cp.status !== 'active' && cp.resolution) {
    const rb = el('div','glass',''); rb.style.cssText = 'padding:14px;font-size:13px;line-height:1.5';
    rb.textContent = 'Итог: ' + cp.resolution;
    root.appendChild(rb);
  }
  // --- чат с автором ---
  root.appendChild(makeSection('Чат с автором'));
  const list = el('div','glass',''); list.id = 'cp-msg-list';
  list.style.cssText = 'padding:10px;display:flex;flex-direction:column;gap:8px;max-height:46vh;min-height:26vh;overflow:auto';
  const nodeOf = (msg) => {
    const isMe = String(msg.sender_id) === String(state.user.tgId);
    const row = el('div','');
    row.style.cssText = 'display:flex;gap:8px;align-items:flex-start;max-width:92%;' + (isMe ? 'align-self:flex-end;flex-direction:row-reverse' : 'align-self:flex-start');
    const av = avatarEl(msg.sender || {}, 32);
    av.style.cursor = 'pointer';
    av.addEventListener('click', () => openUserProfile(msg.sender_id));
    const col = el('div',''); col.style.cssText = 'display:flex;flex-direction:column;min-width:0;' + (isMe ? 'align-items:flex-end' : 'align-items:flex-start');
    const nm = el('div',''); nm.style.cssText = 'font-size:11px;color:var(--muted);font-weight:700;margin-bottom:2px';
    nm.textContent = (msg.sender && msg.sender.nick) || '—';
    const tx = el('div',''); tx.style.cssText = 'padding:8px 10px;border-radius:12px;background:' + (isMe ? 'rgba(255,122,26,.15)' : 'rgba(255,255,255,.06)') + ';font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere';
    tx.textContent = msg.text || '';
    col.appendChild(nm); col.appendChild(tx);
    if (msg.attachment && String(msg.attachment).indexOf('/uploads/') === 0) {
      const im = el('img',''); im.src = msg.attachment; im.alt = '';
      im.style.cssText = 'margin-top:6px;max-width:100%;max-height:180px;border-radius:10px;object-fit:contain;cursor:pointer';
      im.addEventListener('click', () => { im.style.maxHeight = im.style.maxHeight === 'none' ? '180px' : 'none'; });
      col.appendChild(im);
    }
    row.appendChild(av); row.appendChild(col);
    return row;
  };
  let lastCpId = 0;
  if (!msgs.length) list.appendChild(emptyState(icon('chat',32), 'Сообщений пока нет — напишите автору'));
  msgs.forEach(msg => { list.appendChild(nodeOf(msg)); lastCpId = Math.max(lastCpId, msg.id); });
  root.appendChild(list);
  setTimeout(() => { list.scrollTop = list.scrollHeight; }, 50);
  if (cp.status === 'active' && (isAuthor || isStaff)) {
    const inp = el('textarea','input',''); inp.id = 'cp-input'; inp.placeholder = 'Сообщение'; inp.style.cssText = 'min-height:52px;margin-top:8px;resize:none';
    const fileAttach = attachFileEl({accept:'image/*', label:'Прикрепить фото', maxMB:10}); fileAttach.root.style.marginTop = '6px';
    const sendBtn = el('button','btn primary','ОТПРАВИТЬ'); sendBtn.style.marginTop = '8px';
    const pollOnceCp = async () => {
      try {
        const {body} = await api('GET', '/api/complaints/' + cid + '/messages');
        if (!body || !body.ok) return;
        const items = body.items || [];
        const fresh = items.filter(m2 => m2.id > lastCpId);
        if (fresh.length) {
          const nearB = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
          fresh.forEach(m2 => { list.appendChild(nodeOf(m2)); lastCpId = Math.max(lastCpId, m2.id); });
          const es = list.querySelector('.empty'); if (es && items.length) es.remove();
          if (nearB) list.scrollTop = list.scrollHeight;
        }
      } catch(e){}
    };
    sendBtn.addEventListener('click', async () => {
      const text = inp.value.trim();
      const f = fileAttach.getFile();
      if (!text && !f) return;
      sendBtn.disabled = true;
      try {
        let att = null;
        if (f) {
          const up = await uploadImageFile(f);
          if (up.status === 200 && up.body.ok) att = up.body.url;
          else { toastError(up.body); sendBtn.disabled = false; return; }
        }
        const r = await api('POST', '/api/complaints/' + cid + '/messages', {text, attachment: att});
        if (r.status === 200 && r.body.ok) { inp.value = ''; fileAttach.clear(); await pollOnceCp(); list.scrollTop = list.scrollHeight; }
        else toastError(r.body);
      } catch(e){ toast('Ошибка соединения'); }
      sendBtn.disabled = false;
    });
    root.appendChild(inp); root.appendChild(fileAttach.root); root.appendChild(sendBtn);
    if (state._cpPoll) clearInterval(state._cpPoll);
    state._cpPoll = setInterval(() => {
      if (state.currentScreen !== 'complaint' || state.currentComplaint !== cid || document.hidden) return;
      pollOnceCp();
    }, 2500);
  } else if (cp.status !== 'active') {
    const done = el('div',''); done.style.cssText = 'text-align:center;font-size:13px;color:var(--muted);margin-top:8px';
    done.textContent = 'Жалоба закрыта — писать в чат уже нельзя';
    root.appendChild(done);
  }
  const back = el('button','btn glass','НАЗАД'); back.style.marginTop = '8px';
  back.addEventListener('click', () => showScreen(state.prevScreen && state.prevScreen !== 'complaint' ? state.prevScreen : 'home'));
  root.appendChild(back);
};

// ---------- экран: Уведомления ----------
SCREEN_RENDERERS.notif = async function () {
  const root = $('screen-notif');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Уведомления'));
  if (DEMO) { root.appendChild(emptyState(icon('bell',32), 'Демо-режим')); return; }
  let items = [];
  try { const {body} = await api('GET','/api/notifications'); if (body && body.ok) items = body.items || body.notifications || []; } catch(e){}
  const seenIds = new Set();
  items = items.filter(n => { if (!n || n.id == null) return true; if (seenIds.has(n.id)) return false; seenIds.add(n.id); return true; });
  if (!items.length) root.appendChild(emptyState(icon('bell',32), 'Уведомлений нет'));
  items.forEach(n => {
    const when = n.ts ? new Date(n.ts * 1000).toLocaleString('ru-RU') : '';
    const card = el('div', 'glass', '');
    card.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:6px;margin-bottom:8px';
    const tid = n.data && (n.data.ticket_id || n.data.ticketId);
    const shopTarget = n.data && n.data.shop;
    const supportTarget = n.data && n.data.support;
    const cheatTarget = n.data && n.data.cheat_check_id;
    const matchTarget = n.data && n.data.match_id;
    const complaintTarget = n.data && n.data.complaint_id;
    if (matchTarget) {
      card.style.cursor = 'pointer';
      card.addEventListener('click', async () => {
        state.currentMatchId = matchTarget;
        try { const mm2 = await fetchMyMatch(); showScreen(mm2 && mm2.status === 'finished' ? 'results' : 'match'); } catch(e){ showScreen('results'); }
      });
    } else if (tid || shopTarget || supportTarget || cheatTarget || complaintTarget) {
      card.style.cursor = 'pointer';
      card.addEventListener('click', () => {
        if (complaintTarget) { state.currentComplaint = complaintTarget; showScreen('complaint'); }
        else if (cheatTarget) { showScreen('check'); }
        else if (tid) { state.currentTicket = tid; showScreen('ticket'); }
        else if (supportTarget) { showScreen('support'); }
        else { showScreen('shop'); }
      });
    }
    if (n.type === 'match_result' && n.data) {
      const win = !!n.data.win;
      card.classList.add('notif-match');
      card.style.borderLeft = '4px solid ' + (win ? 'var(--green)' : 'var(--red)');
      const top = el('div','notif-match-top');
      const mapEl = el('div','notif-match-map'); mapEl.textContent = n.data.map || 'Карта';
      const pill = el('span','notif-match-res ' + (win ? 'win' : 'lose')); pill.textContent = win ? 'ВЫИГРАЛИ' : 'ПРОИГРАЛИ';
      top.appendChild(mapEl); top.appendChild(pill);
      const det = el('div','notif-match-detail');
      appendTextWithElo(det, [n.body || '', when].filter(Boolean).join(' · '));
      card.appendChild(top); card.appendChild(det);
    } else {
      if (n.type === 'match_cancelled') card.style.borderLeft = '4px solid var(--red)';
      if (n.type === 'match_started') card.style.borderLeft = '4px solid var(--accent)';
      const nt = el('div',''); nt.style.cssText = 'font-weight:800;font-size:14px'; nt.textContent = n.title || 'Уведомление';
      const nb = el('div',''); nb.style.cssText = 'font-size:13px;color:var(--muted)'; nb.textContent = (n.body || '') + (when ? ' · ' + when : '');
      card.appendChild(nt); card.appendChild(nb);
    }
    if (state.role === 'developer') {
      const del = el('button','btn glass inline','УДАЛИТЬ');
      del.style.cssText = 'align-self:flex-start;margin-top:4px';
      del.addEventListener('click', async (e) => {
        e.stopPropagation();
        try { const {status,body} = await api('DELETE','/api/notifications/' + n.id); if (status===200 && body.ok) { toast('Удалено','success'); SCREEN_RENDERERS.notif(); } else toast((body && body.error) || 'Ошибка'); } catch(e){ toast('Ошибка'); }
      });
      card.appendChild(del);
    }
    root.appendChild(card);
  });
  try { await api('POST','/api/notifications/read', {all: 1}); state.notifCount = 0; updateTopbar(); } catch(e){}
  const back = el('button','btn','НАЗАД');
  back.style.marginTop = '8px';
  back.addEventListener('click', () => showScreen('home'));
  root.appendChild(back);
};

// ---------- экраны матча ----------
let _matchPoll = null;
let _searchTick = null;
SCREEN_RENDERERS.search = function () {
  // Предзагрузка изображений карт и сторон для экранов матча
  const preloadPool = state.mapPool || ['Dust2', 'Mirage', 'Vertigo', 'Inferno'];
  ['Dust2', 'Mirage', 'Vertigo', 'Inferno', 'ct', 't'].forEach(name => {
    const img = new Image();
    img.src = 'assets/maps/' + name.toLowerCase() + '.jpg';
  });
  ['ct', 't'].forEach(side => {
    const img = new Image();
    img.src = 'assets/sides/' + side + '.jpg';
  });

  const root = $('screen-search');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Поиск матча'));
  const ring = el('div', 'glass search-hero', '');
  ring.id = 'search-ring';
  ring.innerHTML =
    '<div class="search-orbit" aria-hidden="true"><span></span></div>' +
    '<div class="search-capsule"><div class="search-capsule-core">' +
      '<div class="search-live-row"><span class="search-live-dot"></span><span class="search-count-label">игроков найдено</span></div>' +
      '<div class="search-count-num"><span id="search-count">' + (DEMO ? '7' : '0') + '</span><span class="denom"> / 10</span></div>' +
      '<div class="search-meta"><span id="search-timer">0:00</span><span class="search-meta-dot"></span><span>Ваше эло: <span id="search-elo" class="elo-gradient">' + ((state.user && state.user.elo) || '—') + '</span></span></div>' +
      '<div class="search-progress"><span id="search-progress-fill" style="width:' + (DEMO ? '70' : '0') + '%"></span></div>' +
    '</div></div>' +
    '<div class="search-title">Ищем игроков\u2026</div>' +
    '<div class="search-sub">Подберём матч вашего уровня</div>';
  root.appendChild(ring);
  if (_matchPoll) clearInterval(_matchPoll);
  if (typeof _searchTick !== 'undefined' && _searchTick) { clearInterval(_searchTick); _searchTick = null; }
  if (!DEMO) {
    let searchQueuedAt = null;
    const searchOpenedAt = Math.floor(Date.now() / 1000);
    const fmtElapsed = (sec) => Math.floor(sec / 60) + ':' + String(Math.max(0, sec % 60)).padStart(2, '0');
    let clockOffset = 0; // server_now - clientNow: поправка на разницу часов устройства и сервера
    _searchTick = setInterval(() => {
      const t = $('search-timer'); if (!t) return;
      const nowServer = Math.floor(Date.now() / 1000) + clockOffset;
      t.textContent = fmtElapsed(Math.max(0, nowServer - (searchQueuedAt || searchOpenedAt)));
    }, 1000);
    const poll = async () => {
      if (document.hidden) return;
      try {
        let {body} = await api('GET', '/api/match/state?active=1');
        if ((!body || !body.ok || !body.match) && state.currentMatchId) {
          const r2 = await api('GET', '/api/match/state?match_id=' + state.currentMatchId);
          body = r2.body;
        }
        if (body && body.ok && body.match) {
          const m = body.match;
          state.currentMatchId = m.id;
          const cnt = (m.team1||[]).length + (m.team2||[]).length;
          const elc = $('search-count');
          if (elc) elc.textContent = cnt;
          const fill = $('search-progress-fill');
          if (fill) fill.style.width = Math.min(100, cnt * 10) + '%';
          if (m.queued_at) searchQueuedAt = m.queued_at;
          if (m.server_now) clockOffset = m.server_now - Math.floor(Date.now() / 1000);
          const eloEl = $('search-elo');
          if (eloEl) eloEl.textContent = (state.user && state.user.elo) || '—';
          if (m.map_pool) state.mapPool = m.map_pool;
          if (m.status === 'found' || m.status === 'confirming') { showScreen('matchfound'); }
          else if (m.status !== 'searching') { const _nx = matchNextScreen(m); if (_nx) showScreen(_nx); }
        }
      } catch (e) {}
    };
    poll();
    _matchPoll = setInterval(poll, 2000);
    setTimeout(() => tickCountdowns(), 50);
  }
  // карты в пуле — сетка 2x2
  root.appendChild(makeSection('Карты в пуле'));
  const pool = DEMO ? DEMO_MATCH.mapPool : (state.mapPool || ['Dust2', 'Mirage', 'Vertigo', 'Inferno']);
  const grid = el('div', 'map-grid', '');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:12px';
  (pool.slice(0, 4) || ['Dust2', 'Mirage', 'Vertigo', 'Inferno']).forEach((mapName, i) => {
    const card = el('div', 'glass map-card', '');
    card.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px;border-radius:16px';
    const imgWrap = el('div', 'map-img-wrap', '');
    imgWrap.style.cssText = 'width:100%;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:rgba(255,255,255,.05)';
    const img = el('img', 'map-img', '');
    img.src = 'assets/maps/' + mapName.toLowerCase() + '.jpg';
    img.alt = mapName;
    img.style.cssText = 'width:100%;height:100%;object-fit:cover';
    img.onerror = () => { img.style.display = 'none'; imgWrap.textContent = mapName; imgWrap.style.display = 'flex'; imgWrap.style.alignItems = 'center'; imgWrap.style.justifyContent = 'center'; imgWrap.style.fontWeight = '700'; imgWrap.style.color = 'var(--muted)'; };
    imgWrap.appendChild(img);
    card.appendChild(imgWrap);
    const name = el('div', 'map-name', mapName);
    name.style.cssText = 'font-weight:700;font-size:14px;text-align:center';
    card.appendChild(name);
    grid.appendChild(card);
  });
  root.appendChild(grid);
  const cancel = el('button', 'btn danger', 'ОТМЕНИТЬ');
  cancel.addEventListener('click', async () => {
    cancel.disabled = true;
    try { const r = await api('POST', '/api/match/leave', {}); if (r.status === 200 && r.body.ok) { state.currentMatchId = null; state.myMatch = null; showScreen('home'); } else { toastError(r.body); cancel.disabled = false; } } catch(e){ toast('Ошибка соединения'); cancel.disabled = false; }
  });
  root.appendChild(cancel);
};

// ---------- экраны матча (реальные, сервер ведёт стадии) ----------
function myTeamOf(m) {
  if (!m || !m.teams_detail) return 0;
  if ((m.teams_detail.team1 || []).some(p => String(p.telegram_id) === String(state.user.tgId))) return 1;
  if ((m.teams_detail.team2 || []).some(p => String(p.telegram_id) === String(state.user.tgId))) return 2;
  return 0;
}
function matchNextScreen(m) {
  if (!m) return null;
  if (m.status === 'mapvote') return 'mapvote';
  if (m.status === 'side') return 'side';
  if (m.status === 'host' || m.status === 'running') return 'match';
  if (m.status === 'finished') return 'results';
  return null;
}
function mcMsgNode(msg) {
  if (msg.system) {
    const d = el('div',''); d.style.cssText = 'text-align:center;font-size:12px;color:var(--muted);font-weight:700';
    d.textContent = msg.text || '';
    return d;
  }
  const row = el('div','');
  const isMe = String(msg.sender_id) === String(state.user.tgId);
  row.style.cssText = 'display:flex;gap:8px;align-items:flex-start;max-width:92%;' + (isMe ? 'align-self:flex-end;flex-direction:row-reverse' : 'align-self:flex-start');
  const av = avatarEl({ avatar: msg.avatar, equipped_frame_color: msg.equipped_frame_color }, 32);
  av.style.cursor = 'pointer';
  av.addEventListener('click', () => openUserProfile(msg.sender_id));
  const col = el('div',''); col.style.cssText = 'display:flex;flex-direction:column;min-width:0;' + (isMe ? 'align-items:flex-end' : 'align-items:flex-start');
  const nm = el('div',''); nm.style.cssText = 'font-size:11px;color:var(--muted);font-weight:700;margin-bottom:2px;cursor:pointer';
  nm.textContent = msg.nick || '—';
  nm.addEventListener('click', () => openUserProfile(msg.sender_id));
  const tx = el('div',''); tx.style.cssText = 'padding:8px 10px;border-radius:12px;background:' + (isMe ? 'rgba(255,122,26,.15)' : 'rgba(255,255,255,.06)') + ';font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere';
  tx.textContent = msg.text || '';
  col.appendChild(nm); col.appendChild(tx);
  row.appendChild(av); row.appendChild(col);
  return row;
}
function matchChatEl(m) {
  const box = el('div','glass',''); box.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:8px';
  const ttl = el('div',''); ttl.style.cssText = 'font-weight:800;font-size:14px'; ttl.textContent = 'Чат матча';
  box.appendChild(ttl);
  const list = el('div',''); list.id = 'mc-msg-list'; list.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;padding-right:2px';
  box.appendChild(list);
  const rowIn = el('div','row','');
  const inp = el('input','input',''); inp.id = 'mc-input'; inp.placeholder = 'Сообщение команде'; inp.style.cssText = 'flex:1;min-width:0'; inp.maxLength = 500;
  const send = el('button','btn primary inline','ОТПРАВИТЬ');
  const mid = m.id;
  let lastId = 0;
  const pollOnce = async () => {
    try {
      const {body} = await api('GET','/api/match/' + mid + '/chat?since=' + lastId);
      if (!body || !body.ok) return;
      const items = body.items || [];
      if (!items.length) return;
      const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
      items.forEach(msg => { list.appendChild(mcMsgNode(msg)); lastId = Math.max(lastId, msg.id); });
      while (list.children.length > 200) list.removeChild(list.firstChild);
      if (nearBottom) list.scrollTop = list.scrollHeight;
    } catch(e){}
  };
  send.addEventListener('click', async () => {
    const text = inp.value.trim(); if (!text || send.disabled) return;
    send.disabled = true;
    try {
      const r = await api('POST','/api/match/' + mid + '/chat',{text});
      if (r.status === 200 && r.body.ok) { inp.value = ''; await pollOnce(); list.scrollTop = list.scrollHeight; }
      else toastError(r.body);
    } catch(e){ toast('Ошибка соединения'); }
    send.disabled = false;
  });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send.click(); } });
  rowIn.appendChild(inp); rowIn.appendChild(send);
  box.appendChild(rowIn);
  if (state._mcPoll) clearInterval(state._mcPoll);
  state._mcMatchId = mid;
  pollOnce();
  state._mcPoll = setInterval(() => {
    if (document.hidden) return;
    if (!['matchfound','mapvote','side','match'].includes(state.currentScreen) || state._mcMatchId !== mid) { clearInterval(state._mcPoll); state._mcPoll = null; return; }
    pollOnce();
  }, 2500);
  return box;
}
function supportBannerEl(m) {
  if (m.support_ticket_id) {
    const b = banner({ icon: icon('chat',22), title: 'Проблемы с матчем? Поддержка 24/7', sub: 'Заявка хелперам уже отправлена', noChevron: true });
    const ch = b.querySelector('.chev'); if (ch) ch.remove();
    b.style.opacity = '0.55'; b.style.pointerEvents = 'none';
    b.style.filter = 'grayscale(1)';
    return b;
  }
  const b = banner({ icon: icon('chat',22), title: 'Проблемы с матчем? Поддержка 24/7', sub: 'Откроется заявка по матчу #' + m.id });
  b.style.cursor = 'pointer';
  b.addEventListener('click', () => {
    showSheet({
      title: 'Проблемы с матчем?',
      text: 'Вы уверены, что в матче есть какие-то проблемы?',
      confirmLabel: 'Подать заявку хелперам',
      onConfirm: async (close) => {
        try {
          const r = await api('POST','/api/tickets',{target:'helper', category:'Матч', title:'Матч #' + m.id, message:'Проблема с матчем #' + m.id + ' (' + (m.map || 'карта ещё не выбрана') + ')'});
          if (r.status === 200 && r.body.ok) {
            close();
            b.style.opacity = '0.55'; b.style.pointerEvents = 'none'; b.style.filter = 'grayscale(1)';
            const sub = b.querySelector('.sub'); if (sub) sub.textContent = 'Заявка хелперам уже отправлена';
            state.currentTicket = r.body.ticket_id;
            toast('Заявка отправлена хелперам', 'success');
            showScreen('ticket');
          } else toastError(r.body);
        } catch(e){ toast('Ошибка соединения'); }
      }
    });
  });
  return b;
}
function stageFooter(m, opts) {
  opts = opts || {};
  const wrap = el('div','');
  if (['mapvote','side','host','running'].includes(m.status)) {
    const lv = el('button','btn glass','ВЫЙТИ ИЗ МАТЧА');
    lv.style.marginTop = '4px';
    lv.addEventListener('click', () => leaveMatchFlow(m));
    wrap.appendChild(lv);
  }
  const myT = myTeamOf(m);
  if (myT && m.side) {
    const mySide = myT === 1 ? (m.side === 'КТ' ? 'Т' : 'КТ') : m.side;
    const sb = el('div',''); sb.style.cssText = 'text-align:center;font-weight:900;font-size:15px;margin-top:4px';
    sb.textContent = 'Ваша сторона: ' + mySide + ' · Команда ' + myT;
    wrap.appendChild(sb);
  } else if (myT) {
    const sb = el('div',''); sb.style.cssText = 'text-align:center;font-weight:800;font-size:14px;margin-top:4px;color:var(--accent)';
    sb.textContent = 'Ваша команда: Команда ' + myT;
    wrap.appendChild(sb);
  }
  const td = m.teams_detail || {team1: [], team2: []};
  if (!opts.skipTeams) {
    wrap.appendChild(teamListEl(td.team1, 'Команда 1', m.host_id, m.confirmed));
    wrap.appendChild(teamListEl(td.team2, 'Команда 2', m.host_id, m.confirmed));
  }
  const allConfirmed = (m.confirmed || []).length >= 10 || !['found', 'confirming'].includes(m.status);
  if (allConfirmed) {
    wrap.appendChild(matchChatEl(m));
    wrap.appendChild(supportBannerEl(m));
  } else {
    const hn = el('div',''); hn.style.cssText = 'text-align:center;font-size:12px;color:var(--muted)';
    hn.textContent = 'Чат и поддержка откроются после подтверждения всех игроков';
    wrap.appendChild(hn);
  }
  return wrap;
}
function voteAvatarsEl(playersDetail, votes, choice) {
  const d = el('div','vote-avatars'); d.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;min-height:28px;align-items:center';
  (playersDetail || []).forEach(p => {
    if (votes && votes[String(p.telegram_id)] === choice) {
      const a = avatarEl(p, 26); a.title = p.nick || '';
      d.appendChild(a);
    }
  });
  return d;
}
function tickCountdowns() {
  const now = Math.floor(Date.now() / 1000);
  const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  document.querySelectorAll('[data-cd]').forEach(elm => {
    const deadline = +elm.dataset.cd; if (!deadline) return;
    const off = +(elm.dataset.off || 0);
    const left = Math.max(0, deadline - (now + off));
    const kind = elm.dataset.kind || 'sec';
    if (kind === 'sec') elm.textContent = 'Осталось: ' + left + ' с';
    else if (kind === 'ms') elm.textContent = (elm.dataset.prefix || '') + mmss(left);
    else if (kind === 'start') { elm.disabled = left > 0; elm.textContent = left > 0 ? ('НАЧАТЬ МАТЧ ЧЕРЕЗ ' + mmss(left)) : 'НАЧАТЬ МАТЧ'; }
    else if (kind === 'attach') { if (!state._resFormOpen) { elm.disabled = left > 0; elm.style.opacity = left > 0 ? '0.55' : ''; elm.textContent = left > 0 ? ('Прикрепить результаты · откроется через ' + mmss(left)) : 'ПРИКРЕПИТЬ РЕЗУЛЬТАТЫ'; } }
    else if (kind === 'waitnote') elm.textContent = left > 0 ? ('Ждём, пока все подтвердят итоги. Через ' + mmss(left) + ' бот автоматически отправит матч на проверку хелперам.') : 'Бот передаёт матч на проверку хелперам…';
    else if (kind === 'resin') elm.textContent = left > 0 ? ('Итоги откроются через ' + mmss(left)) : 'Итоги уже можно отправить';
  });
  document.querySelectorAll('[data-dur]').forEach(elm => {
    const start = +elm.dataset.dur; if (!start) return;
    const off = +(elm.dataset.off || 0);
    const sec = Math.max(0, (now + off) - start);
    elm.textContent = Math.floor(sec / 3600) + ':' + String(Math.floor((sec % 3600) / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  });
}
setInterval(() => { if (!document.hidden) tickCountdowns(); }, 1000);
// видео-фоны иногда встают на паузу в WebView — тихо поднимаем их, без морганий
setInterval(() => { if (!document.hidden) document.querySelectorAll('video.card-bg-video').forEach(v => {
  try {
    if (v.readyState === 0 && v.src && !v.dataset.reloading) { v.dataset.reloading = '1'; v.load(); }
    if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
  } catch (e) {}
}); }, 3000);

function stageSig(m) {
  if (!m) return '';
  const vc = {}; Object.values(m.map_votes || {}).forEach(v => { vc[v] = (vc[v] || 0) + 1; });
  const sc = {}; Object.values(m.side_votes || {}).forEach(v => { sc[v] = (sc[v] || 0) + 1; });
  return [m.status, (m.confirmed || []).length, JSON.stringify(vc), JSON.stringify(sc), m.map || '', m.side || '', m.room_code || '', m.host_id || '', m.winner_team || '', m.submitted_count || 0, m.started_at || '', m.helper_id || ''].join('|');
}
let _stagePoll = null;
// Сохранение вида при перерисовке: скролл, фокус, введённый текст (A1: обновление без мигания)
function captureViewState() {
  const st = { scrollY: window.scrollY || 0, focused: null, scrollers: {} };
  const ae = document.activeElement;
  if (ae && ae.id) {
    try { st.focused = { id: ae.id, value: ae.value, selStart: ae.selectionStart, selEnd: ae.selectionEnd }; } catch(e) { st.focused = { id: ae.id }; }
  }
  document.querySelectorAll('[id="dm-msg-list"],[id="ticket-msg-list"],[id="mc-msg-list"]').forEach(elm => { st.scrollers[elm.id] = elm.scrollTop; });
  return st;
}
function restoreViewState(st) {
  if (!st) return;
  try { window.scrollTo(0, st.scrollY || 0); } catch(e){}
  Object.keys(st.scrollers || {}).forEach(id => { const elm = $(id); if (elm) elm.scrollTop = st.scrollers[id]; });
  if (st.focused) {
    const elm = $(st.focused.id);
    if (elm) {
      if (st.focused.value != null && 'value' in elm && elm.value !== st.focused.value) elm.value = st.focused.value;
      try { elm.focus({ preventScroll: true }); if (st.focused.selStart != null && elm.setSelectionRange) elm.setSelectionRange(st.focused.selStart, st.focused.selEnd); } catch(e){}
    }
  }
}
// Точечное обновление узлов по месту. true = обновили без перерисовки экрана.
function patchStageScreen(screenName, m) {
  const setText = (id, txt) => { const elm = $(id); if (elm && elm.textContent !== String(txt)) elm.textContent = txt; };
  if (screenName === 'matchfound') {
    const conf = (m.confirmed || []).length;
    const already = (m.confirmed || []).some(id => String(id) === String(state.user.tgId));
    setText('mf-conf', 'Подтвердили ' + conf + '/10');
    document.querySelectorAll('.mf-seg').forEach((s, i) => s.classList.toggle('on', i < conf));
    const btn = $('mf-confirm-btn');
    if (btn) { btn.textContent = already ? 'УЧАСТИЕ ПОДТВЕРЖДЕНО' : 'ПОДТВЕРДИТЬ УЧАСТИЕ'; btn.disabled = already; }
    return true;
  }
  if (screenName === 'mapvote' || screenName === 'side') {
    const votes = (screenName === 'mapvote' ? m.map_votes : m.side_votes) || {};
    const counts = {};
    Object.entries(votes).forEach(([uid, v]) => { counts[v] = (counts[v] || 0) + 1; });
    const myVote = votes[String(state.user.tgId)] || null;
    const attr = screenName === 'mapvote' ? 'data-map' : 'data-side';
    let ok = true;
    document.querySelectorAll('[' + attr + ']').forEach(card => {
      const key = card.getAttribute(attr);
      const vt = card.querySelector('.stage-votes');
      if (vt) vt.textContent = 'Голосов: ' + (counts[key] || 0) + (myVote === key ? ' · ваш выбор' : '');
      card.classList.toggle('picked', myVote === key);
      const va = card.querySelector('.vote-avatars');
      if (va) {
        const teamP = screenName === 'mapvote' ? (((m.vote_map_team || 1) === 2 ? (m.teams_detail || {}).team2 : (m.teams_detail || {}).team1)) : (((m.vote_map_team || 1) === 1 ? (m.teams_detail || {}).team2 : (m.teams_detail || {}).team1));
        const fresh = voteAvatarsEl(teamP, votes, key);
        va.innerHTML = '';
        Array.from(fresh.children).forEach(ch => va.appendChild(ch));
      }
    });
    return ok;
  }
  if (screenName === 'match') {
    // Открытая форма результата не должна сбрасываться фоновым опросом (раньше форма моргала и закрывалась)
    if (String(state._resFormOpen) === String(m.id) && m.status === 'running' && !m.my_submitted) {
      setText('res-count-text', 'Итоги подтвердили ' + (m.submitted_count || 0) + '/10');
      const _sf0 = $('res-progress-fill'); if (_sf0) _sf0.style.width = Math.min(100, (m.submitted_count || 0) * 10) + '%';
      setText('match-code-val', m.room_code || '—');
      return true;
    }
    // Структурные переходы требуют полного рендера (иначе спиннер «ждём код» висит после ввода кода):
    const hasCodeCard = !!document.getElementById('match-code-val');
    if (Boolean(m.room_code) !== hasCodeCard) return false;
    const hasResForm = !!document.getElementById('res-kills');
    const hasWaitBanner = !!document.getElementById('res-wait-title');
    if (m.my_submitted && hasResForm) return false;
    if (!m.my_submitted && hasWaitBanner && m.status === 'running') return false;
    if (hasWaitBanner && String(state._patchHelperId || '') !== String(m.helper_id || '')) return false;
    if (m.status === 'helper' && !hasWaitBanner && !hasResForm) return false;
    state._patchHelperId = m.helper_id || '';
    setText('match-code-val', m.room_code || '—');
    { const _sc = $('res-count-text'); if (_sc) _sc.textContent = 'Итоги подтвердили ' + (m.submitted_count || 0) + '/10'; const _sf = $('res-progress-fill'); if (_sf) _sf.style.width = Math.min(100, (m.submitted_count || 0) * 10) + '%'; }
    const hostPlayers = (((m.teams_detail || {}).team1 || []).concat((m.teams_detail || {}).team2 || []));
    const hostP = hostPlayers.find(p => String(p.telegram_id) === String(m.host_id));
    setText('match-host-nick', 'Хост: ' + (hostP ? hostP.nick : '—') + (hostP && String(m.host_id) === String(state.user.tgId) ? ' (это вы)' : ''));
    return true;
  }
  return false;
}
function startStagePoll(screenName) {
  if (_stagePoll) clearInterval(_stagePoll);
  let backoff = 0;
  const backoffs = [1000, 2000, 5000, 10000];
  // НЕ сбрасываем state._stageSig: иначе первый же тик после каждого рендера рендерит снова (цикл мигания)
  function tick() {
    if (state.currentScreen !== screenName) { _stagePoll = null; return; }
    if (document.hidden) { _stagePoll = setTimeout(tick, 2500); return; } // опрос только на открытом экране
    (async () => {
      try {
        const {body} = await api('GET', '/api/match/state' + (state.currentMatchId ? '?match_id=' + state.currentMatchId : '?active=1'));
        if (!body || !body.ok || !body.match) { throw new Error('no match'); }
        const m = body.match;
        state.currentMatchId = m.id;
        backoff = 0; // succès — сброс бэкоффа
        if (m.status === 'running' && m.started_at) {
          const _key = m.id + ':' + m.started_at;
          if (state._startedShownFor !== _key && state._skipStartFor !== m.id) {
            state._startedShownFor = _key;
            const _mt = myTeamOf(m);
            const _mySide = m.side ? (_mt === 1 ? (m.side === 'КТ' ? 'Т' : 'КТ') : m.side) : '—';
            const _body = el('div',''); _body.style.cssText = 'display:flex;flex-direction:column;gap:10px';
            if (m.map) _body.appendChild(mapImgEl(m.map));
            const _det = el('div',''); _det.style.cssText = 'font-size:14px;line-height:1.6;text-align:center';
            _det.textContent = 'Матч #' + m.id + ' · ' + (m.map || '—') + '\nВаша сторона: ' + _mySide + '\nКод сервера: ' + (m.room_code || '—');
            _body.appendChild(_det);
            showSheet({ title: 'Матч начался', bodyEl: _body, confirmLabel: 'Вернуться в матч', cancelLabel: null, onConfirm: (c2) => { c2(); } });
          }
        }
      if (m.status === 'cancelled' && state._cancelShownFor !== m.id) {
        state._cancelShownFor = m.id;
        const cr = m.cancel_reason || '';
        let txt = 'Матч отменён.';
        if (cr === 'player_left') txt = 'Матч отменён: один из игроков покинул матч и получил своё наказание.';
        else if (cr.indexOf('helper_cancel') === 0) txt = 'Матч отменён по вердикту хелперов. Причина: ' + cr.slice(16) + '. Думаете, это ошибка? Вы можете это обжаловать в поддержке.';
        else if (cr === 'no_confirm') txt = 'Матч отменён: не все подтвердили участие.';
        showSheet({ title: 'Матч отменён', text: txt, confirmLabel: 'Вернуться в главное меню', cancelLabel: null, modal: true, onConfirm: (c2) => { c2(); state.myMatch = null; showScreen('home'); } });
        _stagePoll = setTimeout(tick, 2500);
        return;
      }
      const nxt = matchNextScreen(m);
        if (nxt && nxt !== screenName) { showScreen(nxt); _stagePoll = setTimeout(tick, 2500); return; }
        if (state._resMatchId !== m.id) { state._resMatchId = m.id; state._resFormOpen = false; }
        const sig = stageSig(m);
        if (state._stageSig === null) { state._stageSig = sig; _stagePoll = setTimeout(tick, 2500); return; }
        if (sig !== state._stageSig) {
          state._stageSig = sig;
          if (patchStageScreen(screenName, m)) { _stagePoll = setTimeout(tick, 2500); return; }
        const saved = captureViewState();
        await (SCREEN_RENDERERS[screenName] && SCREEN_RENDERERS[screenName]());
        restoreViewState(saved);
      }
      tickCountdowns();
      } catch(e) {
        backoff = Math.min(backoff + 1, backoffs.length - 1);
      }
      _stagePoll = setTimeout(tick, backoffs[backoff]);
    })();
  }
  _stagePoll = setTimeout(tick, 2500);
}
async function fetchMyMatch() {
  try {
    const {body} = await api('GET', '/api/match/state' + (state.currentMatchId ? '?match_id=' + state.currentMatchId : ''));
    if (body && body.ok && body.match) { state.currentMatchId = body.match.id; return body.match; }
  } catch(e){}
  return null;
}
function playerCard(p) {
  const pc = el('div', 'player-card', '');
  const aw = el('div', 'avatar-wrap', '');
  aw.appendChild(avatarEl(p, 48));
  const lv = el('img', 'level-icon', ''); lv.src = levelIcon(p.level || 1); lv.alt = '';
  aw.appendChild(lv); pc.appendChild(aw);
  applyPlayerBg(pc, p.equipped_bg || '');
  const mid = el('div', ''); mid.style.cssText = 'flex:1;min-width:0';
  const nm = el('div', 'name', ''); nm.textContent = p.nick || p.name || '—';
  const el2 = el('div', 'elo elo-gradient', ''); el2.textContent = (p.elo || 0) + ' ELO';
  mid.appendChild(nm); mid.appendChild(el2); pc.appendChild(mid);
  makePlayerClickable(pc, p.telegram_id || p.tgId || null);
  return pc;
}
function mapImgEl(mapName) {
  const w = el('div',''); w.style.cssText = 'width:100%;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:rgba(255,255,255,.05);display:flex;align-items:center;justify-content:center;font-weight:700;color:var(--muted);font-size:13px';
  const im = el('img',''); im.src = 'assets/maps/' + String(mapName || '').toLowerCase() + '.jpg'; im.alt = mapName || ''; im.loading = 'lazy'; im.decoding = 'async'; im.width = 600; im.height = 337;
  im.style.cssText = 'width:100%;height:100%;object-fit:cover';
  im.onerror = () => { im.remove(); w.textContent = mapName || ''; };
  w.appendChild(im);
  return w;
}
function sideImgEl(side) {
  const w = el('div',''); w.style.cssText = 'width:100%;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:rgba(255,255,255,.05)';
  const im = el('img',''); im.src = 'assets/sides/' + (side === 'КТ' ? 'ct' : 't') + '.jpg'; im.alt = side || ''; im.loading = 'lazy'; im.decoding = 'async'; im.width = 600; im.height = 337;
  im.style.cssText = 'width:100%;height:100%;object-fit:cover';
  im.onerror = () => { im.remove(); };
  w.appendChild(im);
  return w;
}
function teamListEl(players, title, hostId, confirmedIds) {
  const wrap = el('div', '', '');
  wrap.appendChild(makeSection(title));
  (players || []).forEach(p => {
    const isHost = hostId != null && String(p.telegram_id) === String(hostId);
    const pc = el('div', 'player-card', '');
    if (isHost) pc.style.borderColor = 'var(--amber)';
    applyPlayerBg(pc, p.equipped_bg || '');
    const aw = el('div', 'avatar-wrap', '');
    aw.appendChild(avatarEl(p, 48));
    const lv = el('img', 'level-icon', ''); lv.src = levelIcon(p.level || 1); lv.alt = '';
    aw.appendChild(lv); pc.appendChild(aw);
    const mid = el('div', ''); mid.style.cssText = 'flex:1;min-width:0';
    const nm = el('div', 'name', ''); nm.textContent = (p.nick || '—') + (isHost ? ' · ХОСТ' : '');
    if (isHost) nm.style.color = 'var(--amber)';
    if (confirmedIds && confirmedIds.some(id => String(id) === String(p.telegram_id))) { const ck = el('span',''); ck.style.cssText = 'color:var(--green);font-weight:900'; ck.textContent = ' ✓'; nm.appendChild(ck); }
    const el2 = el('div', 'elo elo-gradient', ''); el2.textContent = (p.elo || 0) + ' ELO';
    mid.appendChild(nm); mid.appendChild(el2); pc.appendChild(mid);
    makePlayerClickable(pc, p.telegram_id || p.tgId || null);
    wrap.appendChild(pc);
  });
  return wrap;
}

SCREEN_RENDERERS.matchfound = async function () {
  const root = $('screen-matchfound');
  root.innerHTML = '';
  playMatchFoundSound();
  if (DEMO) {
    const bar = el('div', '', '');
    bar.className = 'match-found-bar';
    bar.style.position = 'static'; bar.style.transform = 'none'; bar.style.width = '100%'; bar.style.maxWidth = 'none';
    bar.innerHTML = '<div class="title">Матч найден</div><div class="sub">Подтверди участие</div><div class="timebar"><span id="mf-bar"></span></div>';
    root.appendChild(bar);
    root.appendChild(el('div', 'screen-title', 'Подтверждение'));
    const ring = el('div', 'glass floaty-card', '');
    ring.style.cssText = 'padding:18px;text-align:center';
    ring.innerHTML = '<div style="font-weight:900;font-size:32px;color:var(--green)">30</div><div style="font-size:12px;color:var(--muted)">Подтвердили 7/10</div>' +
      '<div style="display:flex;gap:4px;margin-top:10px;justify-content:center">' + Array.from({length:10}).map((_,i) => '<div class="mf-seg' + (i < 7 ? ' on' : '') + '" style="width:18px;animation-delay:' + (i * 0.14) + 's"></div>').join('') + '</div>';
    root.appendChild(ring);
    root.appendChild(makeSection('Команда 1'));
    DEMO_PLAYERS.slice(0,5).forEach(p => root.appendChild(playerCard(p)));
    root.appendChild(makeSection('Команда 2'));
    DEMO_PLAYERS.slice(5,10).forEach(p => root.appendChild(playerCard(p)));
    const sticky = el('button', 'btn primary', 'ПОДТВЕРДИТЬ УЧАСТИЕ');
    sticky.style.marginTop = '4px';
    sticky.addEventListener('click', () => { haptic(); showScreen('mapvote'); });
    root.appendChild(sticky);
    return;
  }
  root.appendChild(el('div', 'screen-title', 'Матч найден'));
  const m = await fetchMyMatch();
  if (!m) { root.appendChild(emptyState(icon('user',32), 'Матч не найден')); return; }
  const conf = (m.confirmed || []).length;
  const already = (m.confirmed || []).some(id => String(id) === String(state.user.tgId));
  // Таймер по серверному времени: дедлайн приходит с сервера, часы устройства корректируются offset'ом
  const mfOffset = m.server_now ? (m.server_now - Math.floor(Date.now() / 1000)) : 0;
  const mfDeadline = m.confirm_deadline_at || (m.found_at ? m.found_at + 30 : null);
  const mfLeftNow = () => mfDeadline ? Math.max(0, mfDeadline - (Math.floor(Date.now() / 1000) + mfOffset)) : 30;
  const left = mfLeftNow();
  const ring = el('div', 'glass floaty-card', '');
  ring.style.cssText = 'padding:18px;text-align:center';
  const big = el('div', ''); big.id = 'mf-left'; big.dataset.cd = mfDeadline || ''; big.dataset.off = mfOffset; big.dataset.kind = 'sec'; big.style.cssText = 'font-weight:900;font-size:32px;color:var(--green)'; big.textContent = left;
  const sub = el('div', ''); sub.id = 'mf-conf'; sub.style.cssText = 'font-size:12px;color:var(--muted)'; sub.textContent = 'Подтвердили ' + conf + '/10';
  ring.appendChild(big); ring.appendChild(sub);
  const segs = el('div', ''); segs.style.cssText = 'display:flex;gap:4px;margin-top:10px;justify-content:center';
  for (let i = 0; i < 10; i++) {
    const s = el('div', 'mf-seg' + (i < conf ? ' on' : ''), ''); s.style.width = '18px'; s.style.animationDelay = (i * 0.14) + 's';
    segs.appendChild(s);
  }
  ring.appendChild(segs);
  root.appendChild(ring);
  const sticky = el('button', 'btn primary', already ? 'УЧАСТИЕ ПОДТВЕРЖДЕНО' : 'ПОДТВЕРДИТЬ УЧАСТИЕ');
  sticky.id = 'mf-confirm-btn';
  sticky.style.marginTop = '4px'; sticky.disabled = already;
  sticky.addEventListener('click', async () => {
    haptic(); sticky.disabled = true;
    try { const r = await api('POST', '/api/match/confirm', {match_id: m.id}); if (r.status === 200 && r.body.ok) { toast('Участие подтверждено', 'success'); SCREEN_RENDERERS.matchfound(); } else { toastError(r.body); sticky.disabled = false; } } catch(e){ toast('Ошибка соединения'); sticky.disabled = false; }
  });
  root.appendChild(sticky);
  {
    const leaveBtn = el('button', 'btn glass', 'ПОКИНУТЬ МАТЧ');
    leaveBtn.style.marginTop = '8px';
    leaveBtn.addEventListener('click', () => leaveMatchFlow(m));
    root.appendChild(leaveBtn);
  }
  {
    // Своя команда — в подвале сверху; соперник скрыт до стадии голосования карты
    const myT = myTeamOf(m);
    if (myT) {
      const td0 = m.teams_detail || {team1: [], team2: []};
      const mine = myT === 1 ? td0.team1 : td0.team2;
      const opp = myT === 1 ? td0.team2 : td0.team1;
      const wrapOwn = el('div','');
      wrapOwn.appendChild(makeSection(myT === 1 ? 'Ваша команда · Команда 1' : 'Ваша команда · Команда 2'));
      (mine || []).forEach(p => {
        const confP = (m.confirmed || []).some(id => String(id) === String(p.telegram_id));
        const pc = el('div', 'player-card', '');
        applyPlayerBg(pc, p.equipped_bg || '');
        if (confP) pc.style.borderColor = 'var(--green)';
        const aw = el('div', 'avatar-wrap', '');
        if (confP) {
          aw.appendChild(avatarEl(p, 48));
          const lv = el('img', 'level-icon', ''); lv.src = levelIcon(p.level || 1); lv.alt = ''; aw.appendChild(lv);
        } else {
          const ph = el('div',''); ph.style.cssText = 'width:48px;height:48px;border-radius:29%;background:rgba(255,255,255,.06);border:2px dashed rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;font-weight:900;color:var(--muted);font-size:18px';
          ph.textContent = '?';
          aw.appendChild(ph);
        }
        pc.appendChild(aw);
        const mid2 = el('div', ''); mid2.style.cssText = 'flex:1;min-width:0';
        const nm2 = el('div', 'name', '');
        if (confP) {
          nm2.textContent = p.nick || '—';
          const ck2 = el('span',''); ck2.style.cssText = 'color:var(--green);font-weight:900'; ck2.textContent = ' ✓'; nm2.appendChild(ck2);
          const e2 = el('div', 'elo elo-gradient', ''); e2.textContent = (p.elo || 0) + ' ELO';
          mid2.appendChild(nm2); mid2.appendChild(e2);
          makePlayerClickable(pc, p.telegram_id);
        } else {
          nm2.style.color = 'var(--muted)'; nm2.textContent = 'Ожидание подтверждения…';
          mid2.appendChild(nm2);
        }
        pc.appendChild(mid2);
        wrapOwn.appendChild(pc);
      });
      const oppBox = el('div','glass',''); oppBox.style.cssText = 'padding:12px;text-align:center;color:var(--muted);font-weight:700';
      oppBox.textContent = 'Команда соперника откроется на выборе карты';
      wrapOwn.appendChild(oppBox);
      root.appendChild(wrapOwn);
    }
  }
  root.appendChild(stageFooter(m, { skipTeams: true }));
  // Переход на следующую стадию по истечении таймера (текст обновляет tickCountdowns)
  if (state._mfTick) { clearInterval(state._mfTick); state._mfTick = null; }
  state._mfTick = setInterval(async () => {
    if (state.currentScreen !== 'matchfound') { clearInterval(state._mfTick); state._mfTick = null; return; }
    if (document.hidden) return;
    const l = mfLeftNow();
    if (l <= 0) {
      clearInterval(state._mfTick); state._mfTick = null;
      const nm = await fetchMyMatch();
      if (!nm || nm.status === 'cancelled') { toast('Время подтверждения истекло'); showScreen('home'); }
      else { const nxt = matchNextScreen(nm); if (nxt && nxt !== 'matchfound') showScreen(nxt); else SCREEN_RENDERERS.matchfound(); }
    }
  }, 1000);
  startStagePoll('matchfound');
};

SCREEN_RENDERERS.mapvote = async function () {
  const root = $('screen-mapvote');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Голосование за карту'));
  if (DEMO) {
    root.appendChild(makeSection('Карты'));
    DEMO_MATCH.mapPool.forEach(mn => {
      const b = banner({ icon: icon('map',22), title: mn, sub: 'Нажмите, чтобы проголосовать' });
      b.addEventListener('click', () => showScreen('side'));
      root.appendChild(b);
    });
    return;
  }
  const m = await fetchMyMatch();
  if (!m) { root.appendChild(emptyState(icon('map',32), 'Матч не найден')); return; }
  const myTeam = myTeamOf(m);
  const myVote = m.map_votes ? m.map_votes[String(state.user.tgId)] : null;
  const counts = {};
  Object.values(m.map_votes || {}).forEach(v => { counts[v] = (counts[v] || 0) + 1; });
  const pool = m.map_pool || state.mapPool || DEMO_MATCH.mapPool;
  const sub = el('div', ''); sub.style.cssText = 'font-size:13px;color:var(--muted);text-align:center';
  sub.textContent = (m.mode || 'Премьер') + ' · Премьер · команда ' + (m.vote_map_team || 1) + ' выбирает карту · матч до 13 раундов';
  root.appendChild(sub);
  const mvLeft = el('div',''); mvLeft.id = 'mv-left'; if (m.map_vote_at) { mvLeft.dataset.cd = m.map_vote_at + ((state._config && parseInt(state._config.map_vote_timeout, 10)) || 30); mvLeft.dataset.off = m.server_now ? (m.server_now - Math.floor(Date.now() / 1000)) : 0; mvLeft.dataset.kind = 'sec'; } mvLeft.style.cssText = 'text-align:center;font-weight:900;font-size:20px;font-variant-numeric:tabular-nums'; root.appendChild(mvLeft);
  const grid = el('div', 'grid2', '');
  pool.forEach(mn => {
    const c = el('div', 'glass stage-card' + (myVote === mn ? ' picked' : ''), '');
    c.dataset.map = mn;
    c.appendChild(mapImgEl(mn));
    const nm = el('div', 'stage-name', ''); nm.textContent = mn;
    const vt = el('div', 'stage-votes', ''); vt.textContent = 'Голосов: ' + (counts[mn] || 0) + (myVote === mn ? ' · ваш выбор' : '');
    c.appendChild(nm); c.appendChild(vt);
    c.appendChild(voteAvatarsEl(((m.vote_map_team || 1) === 2 ? (m.teams_detail || {}).team2 : (m.teams_detail || {}).team1), m.map_votes || {}, mn));
    c.addEventListener('click', async () => {
      if (myTeam !== (m.vote_map_team || 1)) { toast('Карту выбирает команда ' + (m.vote_map_team || 1)); return; }
      c.style.opacity = '0.5'; c.style.pointerEvents = 'none';
      try { const r = await api('POST', '/api/match/vote_map', {match_id: m.id, map: mn}); if (r.status === 200 && r.body.ok) SCREEN_RENDERERS.mapvote(); else { toastError(r.body); c.style.opacity = ''; c.style.pointerEvents = ''; } } catch(e){ toast('Ошибка соединения'); c.style.opacity = ''; c.style.pointerEvents = ''; }
    });
    grid.appendChild(c);
  });
  root.appendChild(grid);
  if (myTeam !== 1) {
    const note = el('div', ''); note.style.cssText = 'font-size:12px;color:var(--muted);text-align:center';
    note.textContent = 'Карту выбирает команда ' + (m.vote_map_team || 1) + ' — подождите остальных.';
    root.appendChild(note);
  }
  root.appendChild(stageFooter(m));
  startStagePoll('mapvote');
};

SCREEN_RENDERERS.side = async function () {
  const root = $('screen-side');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Выбор стороны'));
  if (DEMO) {
    const wrap = el('div', 'row', '');
    ['КТ','Т'].forEach(side => {
      const c = el('div', 'glass stage-card', '');
      c.style.flex = '1'; c.style.textAlign = 'center';
      const t = el('div', 'stage-name', ''); t.textContent = side; t.style.fontSize = '26px';
      const s2 = el('div', 'stage-votes', ''); s2.textContent = 'CS2 · сторона ' + side;
      c.appendChild(t); c.appendChild(s2);
      c.addEventListener('click', () => showScreen('match'));
      wrap.appendChild(c);
    });
    root.appendChild(wrap);
    return;
  }
  const m = await fetchMyMatch();
  if (!m) { root.appendChild(emptyState(icon('map',32), 'Матч не найден')); return; }
  const myVote = m.side_votes ? m.side_votes[String(state.user.tgId)] : null;
  const counts = {};
  Object.values(m.side_votes || {}).forEach(v => { counts[v] = (counts[v] || 0) + 1; });
  const info = el('div', ''); info.style.cssText = 'font-size:13px;color:var(--muted);text-align:center';
  info.textContent = 'Карта: ' + (m.map || '—') + ' · ' + (m.mode || 'Премьер') + ' · Премьер · до 13 раундов · сторону выбирает команда ' + ((m.vote_map_team || 1) === 1 ? 2 : 1);
  root.appendChild(info);
  const sideLeft = el('div',''); sideLeft.id = 'side-left'; if (m.side_vote_at) { sideLeft.dataset.cd = m.side_vote_at + ((state._config && parseInt(state._config.side_vote_timeout, 10)) || 30); sideLeft.dataset.off = m.server_now ? (m.server_now - Math.floor(Date.now() / 1000)) : 0; sideLeft.dataset.kind = 'sec'; } sideLeft.style.cssText = 'text-align:center;font-weight:900;font-size:20px;font-variant-numeric:tabular-nums'; root.appendChild(sideLeft);
  const wrap = el('div', 'row', '');
  ['КТ','Т'].forEach(side => {
    const c = el('div', 'glass stage-card' + (myVote === side ? ' picked' : ''), '');
    c.dataset.side = side;
    c.style.flex = '1'; c.style.textAlign = 'center';
    c.appendChild(sideImgEl(side));
    const t = el('div', 'stage-name', ''); t.textContent = side; t.style.fontSize = '26px';
    const s2 = el('div', 'stage-votes', ''); s2.textContent = 'Голосов: ' + (counts[side] || 0) + (myVote === side ? ' · ваш выбор' : '');
    c.appendChild(t); c.appendChild(s2);
    c.appendChild(voteAvatarsEl(((m.vote_map_team || 1) === 1 ? (m.teams_detail || {}).team2 : (m.teams_detail || {}).team1), m.side_votes || {}, side));
    c.addEventListener('click', async () => {
      const _myT = myTeamOf(m);
      const _sideTeam = (m.vote_map_team || 1) === 1 ? 2 : 1;
      if (_myT && _myT !== _sideTeam) { toast('Сторону выбирает команда ' + _sideTeam); return; }
      c.style.opacity = '0.5'; c.style.pointerEvents = 'none';
      try { const r = await api('POST', '/api/match/vote_side', {match_id: m.id, side}); if (r.status === 200 && r.body.ok) SCREEN_RENDERERS.side(); else { toastError(r.body); c.style.opacity = ''; c.style.pointerEvents = ''; } } catch(e){ toast('Ошибка соединения'); c.style.opacity = ''; c.style.pointerEvents = ''; }
    });
    wrap.appendChild(c);
  });
  root.appendChild(wrap);
  root.appendChild(stageFooter(m));
  startStagePoll('side');
};

SCREEN_RENDERERS.match = async function () {
  const root = $('screen-match');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Матч'));
  if (DEMO) {
    const grid = el('div', 'grid2', '');
    [['Режим', DEMO_MATCH.mode],['Раунды', DEMO_MATCH.rounds],['Сторона', DEMO_MATCH.mySide],['Карта', DEMO_MATCH.map]].forEach(([k,v]) => {
      const c = el('div', 'glass', ''); c.style.padding = '12px';
      const kk = el('div',''); kk.style.cssText = 'font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.1em'; kk.textContent = k;
      const vv = el('div',''); vv.style.cssText = 'font-weight:800;font-size:16px;margin-top:4px'; vv.textContent = v;
      c.appendChild(kk); c.appendChild(vv); grid.appendChild(c);
    });
    root.appendChild(grid);
    const codeCard = el('div', 'glass', '');
    codeCard.style.cssText = 'padding:16px;text-align:center;display:flex;flex-direction:column;gap:8px';
    codeCard.innerHTML = '<div style="font-size:12px;color:var(--muted)">Код сервера</div>' +
      '<div style="font-weight:900;font-size:24px;letter-spacing:.1em">' + DEMO_MATCH.code + '</div>';
    const btn = el('button', 'btn glass', icon('copy',18) + ' Скопировать');
    btn.addEventListener('click', () => toast('Скопировано', 'success'));
    codeCard.appendChild(btn);
    root.appendChild(codeCard);
    return;
  }
  const m = await fetchMyMatch();
  if (!m) { root.appendChild(emptyState(icon('trophy',32), 'Матч не найден')); return; }
  const myTeam = myTeamOf(m);
  const mySide = m.side ? (myTeam === 1 ? (m.side === 'КТ' ? 'Т' : 'КТ') : m.side) : '—';
  const hostPlayer = ((m.teams_detail || {}).team1 || []).concat((m.teams_detail || {}).team2 || []).find(p => String(p.telegram_id) === String(m.host_id));
  const grid = el('div', 'grid2', '');
  [['Режим', m.mode || 'Премьер'],['Раунды', 'до 13'],['Сторона', mySide],['Премьер · Карта', m.map || '—']].forEach(([k,v]) => {
    const c = el('div', 'glass', ''); c.style.padding = '12px';
    const kk = el('div',''); kk.style.cssText = 'font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.1em'; kk.textContent = k;
    const vv = el('div',''); vv.style.cssText = 'font-weight:800;font-size:16px;margin-top:4px;overflow-wrap:anywhere'; vv.textContent = v;
    c.appendChild(kk);
    if (k === 'Сторона' && mySide !== '—') { const th = sideImgEl(mySide); th.style.marginTop = '8px'; c.appendChild(th); }
    if (String(k).indexOf('Карта') >= 0 && m.map) { const th2 = mapImgEl(m.map); th2.style.marginTop = '8px'; c.appendChild(th2); }
    c.appendChild(vv); grid.appendChild(c);
  });
  root.appendChild(grid);
  const hostNick = el('div', 'glass', '');
  hostNick.id = 'match-host-nick';
  hostNick.style.cssText = 'padding:12px;font-size:13px;color:var(--muted)';
  hostNick.textContent = 'Хост: ' + (hostPlayer ? hostPlayer.nick : '—') + (String(m.host_id) === String(state.user.tgId) ? ' (это вы)' : '');
  root.appendChild(hostNick);

  if (m.status === 'host' && !m.room_code) {
    if (String(m.host_id) === String(state.user.tgId)) {
      const codeInp = el('input', 'input', ''); codeInp.id = 'match-code-input'; codeInp.placeholder = 'Код комнаты CS2'; codeInp.style.marginTop = '4px';
      codeInp.style.textTransform = 'uppercase';
      root.appendChild(codeInp);
      const submit = el('button', 'btn primary', 'ВСТАВИТЬ КОД');
      submit.style.marginTop = '8px';
      submit.addEventListener('click', async () => {
        const code = codeInp.value.trim(); if (!code) { toast('Введите код комнаты'); return; }
        submit.disabled = true;
        try { const r = await api('POST', '/api/match/submit_code', {match_id: m.id, code}); if (r.status === 200 && r.body.ok) { toast('Код отправлен', 'success'); SCREEN_RENDERERS.match(); } else { toastError(r.body); submit.disabled = false; } } catch(e){ toast('Ошибка соединения'); submit.disabled = false; }
      });
      root.appendChild(submit);
    } else {
      const wait = el('div', 'glass', ''); wait.style.cssText = 'padding:16px;text-align:center';
      const spin = el('div',''); spin.style.cssText = 'width:64px;height:64px;border-radius:50%;border:4px solid rgba(255,122,26,.25);border-top-color:var(--accent);margin:0 auto;animation:spin 1.2s linear infinite';
      const wt = el('div',''); wt.style.cssText = 'margin-top:10px;font-size:13px;color:var(--muted)'; wt.textContent = 'Хост вставляет код комнаты\u2026';
      wait.appendChild(spin); wait.appendChild(wt);
      root.appendChild(wait);
    }
  }
  if (m.room_code) {
    const codeCard = el('div', 'glass', '');
    codeCard.style.cssText = 'padding:16px;text-align:center;display:flex;flex-direction:column;gap:8px';
    const cl = el('div',''); cl.style.cssText = 'font-size:12px;color:var(--muted)'; cl.textContent = 'Код сервера · игра до 13 раундов';
    const cv = el('div',''); cv.id = 'match-code-val'; cv.style.cssText = 'font-weight:900;font-size:26px;letter-spacing:.08em;overflow-wrap:anywhere'; cv.textContent = m.room_code || '—';
    codeCard.appendChild(cl); codeCard.appendChild(cv);
    const copyBtn = el('button', 'btn glass', icon('copy',18) + ' Скопировать');
    copyBtn.addEventListener('click', async () => { try { await navigator.clipboard.writeText(m.room_code || ''); toast('Скопировано', 'success'); } catch(e){ toast('Код: ' + (m.room_code || '—')); } });
    codeCard.appendChild(copyBtn);
    if (m.status === 'host' && String(m.host_id) === String(state.user.tgId)) {
      const _soff = m.server_now ? (m.server_now - Math.floor(Date.now() / 1000)) : 0;
      const startBtn = el('button', 'btn primary', 'НАЧАТЬ МАТЧ');
      if (m.start_available_at) { startBtn.dataset.cd = m.start_available_at; startBtn.dataset.off = _soff; startBtn.dataset.kind = 'start'; }
      startBtn.style.marginTop = '4px';
      const updStartBtn = () => {
        const leftS = m.start_available_at ? Math.max(0, m.start_available_at - (Math.floor(Date.now() / 1000) + _soff)) : 0;
        if (leftS > 0) { startBtn.disabled = true; startBtn.textContent = 'НАЧАТЬ МАТЧ ЧЕРЕЗ ' + Math.floor(leftS / 60) + ':' + String(leftS % 60).padStart(2, '0'); }
        else { startBtn.disabled = false; startBtn.textContent = 'НАЧАТЬ МАТЧ'; }
        return leftS;
      };
      updStartBtn();
      if (state._startTick) clearInterval(state._startTick);
      state._startTick = setInterval(() => {
        if (state.currentScreen !== 'match' || document.hidden) return;
        if (!document.body.contains(startBtn)) { clearInterval(state._startTick); state._startTick = null; return; }
        if (updStartBtn() <= 0) { clearInterval(state._startTick); state._startTick = null; }
      }, 1000);
      startBtn.addEventListener('click', async () => {
        startBtn.disabled = true;
        try { const r = await api('POST', '/api/match/start', {match_id: m.id}); if (r.status === 200 && r.body.ok) { state._skipStartFor = m.id; toast('Матч начался', 'success'); SCREEN_RENDERERS.match(); } else { toastError(r.body); updStartBtn(); } } catch(e){ toast('Ошибка соединения'); updStartBtn(); }
      });
      codeCard.appendChild(startBtn);
    }
    root.appendChild(codeCard);
  }
  if (m.status === 'running') {
    const _srvOff = m.server_now ? (m.server_now - Math.floor(Date.now() / 1000)) : 0;
    const srvNow = () => Math.floor(Date.now() / 1000) + _srvOff;
    const durCard = el('div', 'glass', '');
    durCard.style.cssText = 'padding:12px;text-align:center;display:flex;flex-direction:column;gap:4px';
    const durVal = el('div',''); durVal.id = 'match-duration-val'; if (m.started_at) { durVal.dataset.dur = m.started_at; durVal.dataset.off = _srvOff; } durVal.style.cssText = 'font-weight:900;font-size:22px;font-variant-numeric:tabular-nums';
    const resIn = el('div',''); resIn.id = 'match-results-in'; if (m.results_open_at) { resIn.dataset.cd = m.results_open_at; resIn.dataset.off = _srvOff; resIn.dataset.kind = 'resin'; } resIn.style.cssText = 'font-size:12px;color:var(--muted)';
    durCard.appendChild(durVal); durCard.appendChild(resIn);
    const progWrap = el('div',''); progWrap.style.cssText = 'margin-top:8px';
    const progText = el('div',''); progText.id = 'res-count-text'; progText.style.cssText = 'font-size:13px;font-weight:700;margin-bottom:4px'; progText.textContent = 'Итоги подтвердили ' + (m.submitted_count || 0) + '/10';
    const progBar = el('div',''); progBar.style.cssText = 'height:8px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden';
    const progFill = el('span',''); progFill.id = 'res-progress-fill'; progFill.style.cssText = 'display:block;height:100%;width:' + Math.min(100, (m.submitted_count || 0) * 10) + '%;background:linear-gradient(90deg,var(--accent),var(--amber));transition:width .6s';
    const waitNote = el('div',''); waitNote.id = 'res-wait-note'; if (m.verify_at) { waitNote.dataset.cd = m.verify_at; waitNote.dataset.off = _srvOff; waitNote.dataset.kind = 'waitnote'; } waitNote.style.cssText = 'font-size:12px;color:var(--muted);margin-top:6px;line-height:1.45';
    progBar.appendChild(progFill); progWrap.appendChild(progText); progWrap.appendChild(progBar); progWrap.appendChild(waitNote);
    durCard.appendChild(progWrap);
    root.appendChild(durCard);
    if (state._matchTick) clearInterval(state._matchTick);
    const fmtDur = (sec) => Math.floor(sec / 3600) + ':' + String(Math.floor((sec % 3600) / 60)).padStart(2, '0') + ':' + String(Math.max(0, sec % 60)).padStart(2, '0');
    const tickDur = () => {
      const now = srvNow();
      if (durVal) durVal.textContent = m.started_at ? fmtDur(Math.max(0, now - m.started_at)) : '0:00:00';
      const rl = m.results_open_at ? Math.max(0, m.results_open_at - now) : 0;
      if (resIn) resIn.textContent = rl > 0 ? ('Итоги откроются через ' + Math.floor(rl / 60) + ':' + String(rl % 60).padStart(2, '0')) : 'Итоги уже можно отправить';
      const _sc = document.querySelector('#res-count-text'); if (_sc) _sc.textContent = 'Итоги подтвердили ' + (m.submitted_count || 0) + '/10';
      const _sf = document.querySelector('#res-progress-fill'); if (_sf) _sf.style.width = Math.min(100, (m.submitted_count || 0) * 10) + '%';
      const _wn = document.querySelector('#res-wait-note'); if (_wn) { const _vl = m.verify_at ? Math.max(0, m.verify_at - now) : 0; _wn.textContent = _vl > 0 ? ('Ждём, пока все подтвердят итоги. Через ' + Math.floor(_vl / 60) + ':' + String(_vl % 60).padStart(2, '0') + ' бот автоматически отправит матч на проверку хелперам.') : 'Бот передаёт матч на проверку хелперам…'; }
      const _ab = document.querySelector('#res-attach-btn'); if (_ab && String(state._resFormOpen) !== String(m.id)) { const _left = m.results_open_at ? Math.max(0, m.results_open_at - now) : 0; _ab.disabled = _left > 0; _ab.textContent = _left > 0 ? ('Прикрепить результаты · откроется через ' + Math.floor(_left / 60) + ':' + String(_left % 60).padStart(2, '0')) : 'ПРИКРЕПИТЬ РЕЗУЛЬТАТЫ'; _ab.style.opacity = _left > 0 ? '0.55' : ''; }
      return rl;
    };
    tickDur();
    state._matchTick = setInterval(() => {
      if (state.currentScreen !== 'match' || document.hidden) return;
      const rl = tickDur();
      if (rl <= 0 && !document.getElementById('res-kills')) { clearInterval(state._matchTick); state._matchTick = null; const sv = captureViewState(); SCREEN_RENDERERS.match().then(() => restoreViewState(sv)); }
    }, 1000);
    const resultsOpen = m.results_open_at && srvNow() >= m.results_open_at;
    if (!m.my_submitted) {
      const attachBtn = el('button', 'btn primary', resultsOpen ? 'ПРИКРЕПИТЬ РЕЗУЛЬТАТЫ' : 'Прикрепить результаты');
      attachBtn.id = 'res-attach-btn'; if (m.results_open_at) { attachBtn.dataset.cd = m.results_open_at; attachBtn.dataset.off = _srvOff; attachBtn.dataset.kind = 'attach'; } attachBtn.style.marginTop = '10px';
      if (!resultsOpen) { attachBtn.disabled = true; attachBtn.style.opacity = '0.55'; attachBtn.classList.remove('primary'); attachBtn.classList.add('glass'); }
      const openResForm = () => {
        state._resFormOpen = m.id;
        const fw = document.getElementById('res-form-wrap'); if (fw) fw.style.display = 'flex';
        const ab = document.getElementById('res-attach-btn'); if (ab) ab.style.display = 'none';
        const k = document.getElementById('res-kills'); if (k) k.focus();
      };
      attachBtn.addEventListener('click', openResForm);
      if (String(state._resFormOpen) === String(m.id)) attachBtn.style.display = 'none';
      root.appendChild(attachBtn);
    }
    if (resultsOpen && m.my_submitted) {
      const wb = el('div', 'glass', '');
      wb.style.cssText = 'padding:18px;display:flex;align-items:center;gap:14px;margin-top:8px';
      const spin = el('div',''); spin.style.cssText = 'flex:0 0 44px;width:44px;height:44px;border-radius:50%;border:4px solid rgba(255,122,26,.25);border-top-color:var(--accent);animation:spin 1s linear infinite';
      const wcol = el('div',''); wcol.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:4px';
      const wt1 = el('div',''); wt1.style.cssText = 'font-weight:900;font-size:16px';
      const wt2 = el('div',''); wt2.style.cssText = 'font-size:13px;color:var(--muted);line-height:1.45';
      wt1.id = 'res-wait-title'; wt2.id = 'res-wait-sub';
      if (m.helper_id) {
        wt1.textContent = 'Хелпер зашёл в матч';
        wt2.textContent = 'Хелпер ' + (m.helper_nick || '') + ' проверяет результаты и скриншоты.';
      } else {
        wt1.textContent = 'Ожидаем хелперов';
        wt2.textContent = 'Итоги отправлены. Хелпер проверит скриншоты и вынесет вердикт — можно перейти на другие экраны, кнопка «Вернуться в матч» приведёт сюда.';
      }
      wcol.appendChild(wt1); wcol.appendChild(wt2);
      wb.appendChild(spin); wb.appendChild(wcol);
      root.appendChild(makeSection('Итог матча'));
      root.appendChild(wb);
    } else if (resultsOpen) {
      root.appendChild(makeSection('Итог матча'));
      const formWrap = el('div',''); formWrap.id = 'res-form-wrap'; formWrap.style.cssText = 'display:flex;flex-direction:column';
      if (String(state._resFormOpen) !== String(m.id)) formWrap.style.display = 'none';
      const attachBtn2 = document.getElementById('res-attach-btn');
      if (attachBtn2) { attachBtn2.style.display = String(state._resFormOpen) === String(m.id) ? 'none' : ''; }
      let picked = null;
      const row = el('div', 'row', '');
      const winBtn = el('button', 'btn glass res-pick', icon('trophy',18) + ' МЫ ВЫИГРАЛИ');
      const loseBtn = el('button', 'btn glass res-pick', icon('close',18) + ' МЫ ПРОИГРАЛИ');
      const pick = (v, btn) => { picked = v; winBtn.classList.toggle('primary', v === 'win'); loseBtn.classList.toggle('primary', v === 'lose'); };
      winBtn.addEventListener('click', () => pick('win', winBtn));
      loseBtn.addEventListener('click', () => pick('lose', loseBtn));
      row.appendChild(winBtn); row.appendChild(loseBtn);
      formWrap.appendChild(row);
      const kdRow = el('div', 'row', ''); kdRow.style.marginTop = '8px'; kdRow.style.alignItems = 'center';
      const nickCell = el('div',''); nickCell.style.cssText = 'flex:1;min-width:0;font-weight:700;overflow-wrap:anywhere'; nickCell.textContent = state.user.name || 'Вы';
      const killsInp = el('input', 'input', ''); killsInp.id = 'res-kills'; killsInp.placeholder = 'K'; killsInp.inputMode = 'numeric'; killsInp.style.cssText = 'flex:0 0 72px;text-align:center;font-size:20px;font-weight:800';
      const deathsInp = el('input', 'input', ''); deathsInp.id = 'res-deaths'; deathsInp.placeholder = 'D'; deathsInp.inputMode = 'numeric'; deathsInp.style.cssText = 'flex:0 0 72px;text-align:center;font-size:20px;font-weight:800';
      kdRow.appendChild(nickCell); kdRow.appendChild(killsInp); kdRow.appendChild(deathsInp);
      formWrap.appendChild(kdRow);
      // Поле статистики: можно вставить таблицу матча — K/D считаются автоматически
      const statsInp = el('textarea', 'input', ''); statsInp.id = 'res-stats'; statsInp.placeholder = 'Вставьте статистику из таблицы матча (K / D определятся сами)'; statsInp.style.cssText = 'margin-top:8px;min-height:74px;resize:vertical;font-size:13px;line-height:1.45';
      const parseStatsText = (txt) => {
        const s = String(txt || '').replace(/,/g, '.');
        const out = { k: null, d: null };
        const km = s.match(/(?:убийств\w*|kills?|фраги?|\bk\b)\s*[:=\-]?\s*(\d{1,3})/i);
        const dm = s.match(/(?:смерт\w*|deaths?|смерти?|\bd\b)\s*[:=\-]?\s*(\d{1,3})/i);
        if (km) out.k = parseInt(km[1], 10);
        if (dm) out.d = parseInt(dm[1], 10);
        if (out.k == null || out.d == null) {
          const pair = s.match(/\b(\d{1,3})\s*[\/:;\-]\s*(\d{1,3})\b/);
          if (pair) { if (out.k == null) out.k = parseInt(pair[1], 10); if (out.d == null) out.d = parseInt(pair[2], 10); }
        }
        return out;
      };
      statsInp.addEventListener('input', () => {
        const p = parseStatsText(statsInp.value);
        if (p.k != null && p.d != null) {
          if (!killsInp.value.trim()) killsInp.value = String(p.k);
          if (!deathsInp.value.trim()) deathsInp.value = String(p.d);
          statsInp.style.borderColor = 'rgba(46,229,157,.45)';
        } else { statsInp.style.borderColor = ''; }
      });
      formWrap.appendChild(statsInp);
      const kdHelp = el('div',''); kdHelp.style.cssText = 'font-size:12px;color:var(--muted);line-height:1.45;margin-top:6px';
      kdHelp.textContent = 'Убийства (K) и смерти (D) можно вставить текстом статистики — они определятся сами. Сервер сверит их со скриншотом и проверит на антифрод.';
      formWrap.appendChild(kdHelp);
      const shotAttach = attachFileEl({accept:'image/*', label:'Прикрепить скриншот', maxMB:10, id:'res-shot'}); shotAttach.root.style.marginTop = '8px';
      const shotLab = el('div',''); shotLab.style.cssText = 'font-size:12px;color:var(--muted);margin-top:4px'; shotLab.textContent = m.is_test ? 'Скриншот (необязательно в тестовом матче)' : 'Скриншот таблицы матча (обязательно)';
      formWrap.appendChild(shotAttach.root); formWrap.appendChild(shotLab);
      const sendRes = el('button', 'btn primary', 'ОТПРАВИТЬ РЕЗУЛЬТАТ');
      sendRes.style.marginTop = '8px';
      sendRes.addEventListener('click', async () => {
        if (!picked) { toast('Выберите итог матча'); return; }
        const parsed = parseStatsText(statsInp.value);
        if (!killsInp.value.trim() && parsed.k != null) killsInp.value = String(parsed.k);
        if (!deathsInp.value.trim() && parsed.d != null) deathsInp.value = String(parsed.d);
        const kv = killsInp.value.trim(), dv = deathsInp.value.trim();
        if (!/^\d{1,2}$/.test(kv) || !/^\d{1,2}$/.test(dv)) { toast('Укажите K и D целыми числами от 0 до 99'); return; }
        const shotFile = shotAttach.getFile();
        if (!m.is_test && !shotFile) { toast('Приложите скриншот таблицы матча'); return; }
        sendRes.disabled = true;
        try {
          let shotUrl = null;
          if (shotFile) {
            const up = await uploadImageFile(shotFile);
            if (up.status === 200 && up.body.ok) shotUrl = up.body.url;
            else { toastError(up.body); sendRes.disabled = false; return; }
          }
          const statsText = statsInp.value.trim();
          const r = await api('POST', '/api/match/results', {match_id: m.id, result: picked, kills: parseInt(kv, 10), deaths: parseInt(dv, 10), screenshot: shotUrl, stats_text: statsText});
          if (r.status === 200 && r.body.ok) { state._resFormOpen = false; toast('Итоги отправлены', 'success'); const _sv = captureViewState(); await SCREEN_RENDERERS.match(); restoreViewState(_sv); } else { toastError(r.body); sendRes.disabled = false; }
        } catch(e){ toast('Ошибка соединения'); sendRes.disabled = false; }
      });
      formWrap.appendChild(sendRes);
      root.appendChild(formWrap);
    }
  }
  if (m.status === 'helper') {
    const wb2 = el('div', 'glass', '');
    wb2.style.cssText = 'padding:18px;display:flex;align-items:center;gap:14px;margin-top:8px';
    const spin2 = el('div',''); spin2.style.cssText = 'flex:0 0 44px;width:44px;height:44px;border-radius:50%;border:4px solid rgba(255,122,26,.25);border-top-color:var(--accent);animation:spin 1s linear infinite';
    const wcol2 = el('div',''); wcol2.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:4px';
    const wt1 = el('div',''); wt1.id = 'res-wait-title'; wt1.style.cssText = 'font-weight:900;font-size:16px';
    const wt2 = el('div',''); wt2.style.cssText = 'font-size:13px;color:var(--muted);line-height:1.45';
    if (m.helper_id) { wt1.textContent = 'Хелпер зашёл в матч'; wt2.textContent = 'Хелпер ' + (m.helper_nick || '') + ' проверяет результаты и скриншоты.'; }
    else { wt1.textContent = 'Ожидаем хелперов'; wt2.textContent = 'Бот отправил матч на проверку. Хелпер проверит скриншоты и вынесет вердикт.'; }
    wcol2.appendChild(wt1); wcol2.appendChild(wt2);
    wb2.appendChild(spin2); wb2.appendChild(wcol2);
    root.appendChild(wb2);
  }
  root.appendChild(stageFooter(m));
  startStagePoll('match');
};

SCREEN_RENDERERS.results = async function () {
  const root = $('screen-results');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Итоги матча'));
  if (DEMO) {
    const choice = el('div', 'row', '');
    ['Мы выиграли','Мы проиграли'].forEach(txt => {
      const c = el('button', 'btn glass', txt);
      c.addEventListener('click', () => { haptic(); showToast('Выбрано: ' + txt, 'success'); });
      choice.appendChild(c);
    });
    root.appendChild(choice);
    const up = el('div', 'glass', '');
    up.style.cssText = 'padding:16px;text-align:center;color:var(--muted)';
    up.innerHTML = icon('upload',32) + '<div style="margin-top:8px;font-weight:700;font-size:13px">Загрузить скриншот</div>';
    root.appendChild(up);
    const send = el('button', 'btn primary', 'ОТПРАВИТЬ');
    send.addEventListener('click', () => { haptic(); showScreen('check'); });
    root.appendChild(send);
    return;
  }
  const m = await fetchMyMatch();
  if (!m || m.status !== 'finished') {
    root.appendChild(emptyState(icon('trophy',32), 'Матч ещё не завершён'));
    const b = el('button', 'btn glass', 'К МАТЧУ'); b.style.marginTop = '8px';
    b.addEventListener('click', () => showScreen('match'));
    root.appendChild(b);
    return;
  }
  const myTeam = myTeamOf(m);
  const win = m.winner_team === myTeam;
  if (m.map) root.appendChild(mapImgEl(m.map));
  const card = el('div', 'glass', '');
  card.style.cssText = 'padding:22px;text-align:center;display:flex;flex-direction:column;gap:6px';
  const big = el('div',''); big.style.cssText = 'font-weight:900;font-size:26px;font-style:italic;color:' + (win ? 'var(--green)' : 'var(--red)'); big.textContent = win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ';
  const sub2 = el('div',''); sub2.style.cssText = 'font-size:13px;color:var(--muted)';
  const myPlayer = (((m.teams_detail || {}).team1 || []).concat((m.teams_detail || {}).team2 || [])).find(p => String(p.telegram_id) === String(state.user.tgId));
  sub2.textContent = (m.map || 'Карта') + ' · ваше ELO сейчас: ';
  { const meElo = el('span','elo-gradient', ''); meElo.textContent = String(myPlayer ? myPlayer.elo : '—'); sub2.appendChild(meElo); }
  card.appendChild(big); card.appendChild(sub2);
  const verdict = el('div',''); verdict.style.cssText = 'font-size:13px;color:var(--muted)';
  verdict.textContent = m.helper_id ? ('Хелпер ' + (m.helper_nick || '') + ' вынес вердикт') : 'Вердикт подтверждён ботом';
  card.appendChild(verdict);
  const delta = el('div',''); delta.style.cssText = 'font-weight:900;font-size:18px;font-variant-numeric:tabular-nums;color:' + ((m.my_elo_delta || 0) >= 0 ? 'var(--green)' : 'var(--red)');
  delta.appendChild(document.createTextNode('ELO '));
  { const dv = el('span','elo-gradient',''); dv.textContent = ((m.my_elo_delta || 0) >= 0 ? '+' : '') + (m.my_elo_delta || 0); delta.appendChild(dv); }
  card.appendChild(delta);
  root.appendChild(card);
  const back = el('button', 'btn primary', 'ВЫЙТИ В ГЛАВНОЕ МЕНЮ'); back.style.marginTop = '14px';
  back.addEventListener('click', () => { state.currentMatchId = null; loadMe(); showScreen('home'); });
  root.appendChild(back);
};

SCREEN_RENDERERS.matchadmin = async function () {
  const root = $('screen-matchadmin');
  root.innerHTML = '';
  const head = el('div', ''); head.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between';
  head.appendChild(el('div', 'screen-title', 'Панель матча'));
  const closeX = el('button', 'icon-btn', icon('close', 18));
  closeX.style.cssText = 'cursor:pointer;color:var(--accent);background:transparent;border:none;padding:6px;flex:0 0 auto';
  closeX.setAttribute('aria-label', 'Закрыть');
  closeX.addEventListener('click', () => showScreen('admin'));
  head.appendChild(closeX);
  root.appendChild(head);
  if (DEMO || !state.adminMatchId) { root.appendChild(emptyState(icon('trophy',32), 'Выберите матч в админ-панели')); return; }
  const m = await (async () => { try { const {body} = await api('GET', '/api/match/state?match_id=' + state.adminMatchId); return body && body.ok ? body.match : null; } catch(e){ return null; } })();
  if (!m) { root.appendChild(emptyState(icon('trophy',32), 'Матч не найден')); return; }
  state.adminMatchId = m.id;
  const statusRu = {'searching':'Поиск игроков','found':'Матч найден','confirming':'Подтверждение','mapvote':'Голосование карты','side':'Выбор стороны','host':'Ждём код хоста','running':'Матч идёт','helper':'Проверка хелпером','finished':'Завершён','cancelled':'Отменён'}[m.status] || m.status;
  const info = el('div', 'glass', '');
  info.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:6px;font-size:13px';
  const lines = [];
  lines.push('Матч #' + m.id + (m.is_test ? ' · Тест' : '') + ' · ' + (m.mode || '—') + ' · ' + statusRu);
  lines.push('Подтвердили: ' + (m.confirmed || []).length + '/10');
  const mv = {}; Object.values(m.map_votes || {}).forEach(v => { mv[v] = (mv[v] || 0) + 1; });
  lines.push('Карта: ' + (m.map || 'голосование (' + Object.entries(mv).map(([k,v]) => k + ': ' + v).join(', ') + ')'));
  const sv = {}; Object.values(m.side_votes || {}).forEach(v => { sv[v] = (sv[v] || 0) + 1; });
  lines.push('Сторона: ' + (m.side || 'голосование (' + Object.entries(sv).map(([k,v]) => k + ': ' + v).join(', ') + ')'));
  const hostP = (((m.teams_detail || {}).team1 || []).concat((m.teams_detail || {}).team2 || [])).find(p => String(p.telegram_id) === String(m.host_id));
  lines.push('Хост: ' + (hostP ? hostP.nick : '—'));
  if (m.room_code) lines.push('Код комнаты: ' + m.room_code);
  if (m.started_at) {
    const _dur = Math.max(0, Math.floor(Date.now() / 1000) - m.started_at);
    lines.push('Матч идёт ' + Math.floor(_dur / 60) + ':' + String(_dur % 60).padStart(2, '0') + ' · старт ' + new Date(m.started_at * 1000).toLocaleTimeString('ru-RU'));
  }
  if (m.status === 'running' && m.results_open_at) {
    const left = Math.max(0, m.results_open_at - Math.floor(Date.now() / 1000));
    lines.push('Результаты откроются через ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + ' · игра до 13 раундов');
  }
  if (m.status === 'finished') lines.push('Победитель: команда ' + (m.winner_team || '—'));
  lines.forEach((ln, i) => {
    const d = el('div', ''); d.style.cssText = i === 0 ? 'font-weight:800;font-size:15px;overflow-wrap:anywhere' : 'color:var(--muted);overflow-wrap:anywhere';
    d.textContent = ln; info.appendChild(d);
  });
  root.appendChild(info);
  const td = m.teams_detail || {team1: [], team2: []};
  root.appendChild(teamListEl(td.team1, 'Команда 1' + (m.winner_team === 1 ? ' · победитель' : ''), m.host_id));
  root.appendChild(teamListEl(td.team2, 'Команда 2' + (m.winner_team === 2 ? ' · победитель' : ''), m.host_id));

  if (m.status === 'host' && String(m.host_id) === String(state.user.tgId)) {
    const codeInp = el('input', 'input', ''); codeInp.placeholder = 'Код комнаты CS2'; codeInp.style.marginTop = '4px';
    root.appendChild(codeInp);
    const submit = el('button', 'btn primary', 'ВСТАВИТЬ КОД'); submit.style.marginTop = '8px';
    submit.addEventListener('click', async () => {
      const code = codeInp.value.trim(); if (!code) { toast('Введите код комнаты'); return; }
      submit.disabled = true;
      try { const r = await api('POST', '/api/match/submit_code', {match_id: m.id, code}); if (r.status === 200 && r.body.ok) { toast('Код отправлен', 'success'); SCREEN_RENDERERS.matchadmin(); } else { toastError(r.body); submit.disabled = false; } } catch(e){ toast('Ошибка соединения'); submit.disabled = false; }
    });
    root.appendChild(submit);
  }
  if (m.status !== 'finished' && m.status !== 'cancelled') {
    root.appendChild(makeSection('Завершить матч (хелпер)'));
    const row = el('div', 'row', '');
    [1, 2].forEach(team => {
      const b = el('button', 'btn glass', 'ПОБЕДА КОМАНДЫ ' + team);
      b.addEventListener('click', async () => {
        if (!b._armed) { b._armed = true; b.textContent = 'ТОЧНО?'; setTimeout(() => { b._armed = false; b.textContent = 'ПОБЕДА КОМАНДЫ ' + team; }, 4000); return; }
        b.disabled = true;
        try { const r = await api('POST', '/api/match/' + m.id + '/helper', {winner_team: team}); if (r.status === 200 && r.body.ok) { toast('Матч завершён, ELO начислен', 'success'); SCREEN_RENDERERS.matchadmin(); } else { toastError(r.body); b.disabled = false; } } catch(e){ toast('Ошибка соединения'); b.disabled = false; }
      });
      row.appendChild(b);
    });
    root.appendChild(row);
  }
  const back = el('button', 'btn glass', 'НАЗАД В АДМИНКУ'); back.style.marginTop = '8px';
  back.addEventListener('click', () => showScreen('admin'));
  root.appendChild(back);
  if (state._matchAdminPoll) clearInterval(state._matchAdminPoll);
  state._matchAdminPoll = setInterval(async () => {
    if (state.currentScreen !== 'matchadmin') { clearInterval(state._matchAdminPoll); state._matchAdminPoll = null; return; }
    if (document.hidden) return;
    try {
      const {body} = await api('GET', '/api/match/state?match_id=' + state.adminMatchId);
      if (!body || !body.ok || !body.match) return;
      const sig = stageSig(body.match);
      if (sig !== state._maSig) {
        state._maSig = sig;
        const saved = captureViewState();
        await SCREEN_RENDERERS.matchadmin();
        restoreViewState(saved);
      }
    } catch(e){}
  }, 2500);
  state._maSig = stageSig(m);
};

SCREEN_RENDERERS.check = async function () {
  const root = $('screen-check');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Проверка читов'));
  if (DEMO) {
    const c = el('div', 'glass', '');
    c.style.cssText = 'padding:24px;text-align:center';
    c.innerHTML = '<div style="width:80px;height:80px;border-radius:50%;border:4px solid rgba(255,122,26,.25);border-top-color:var(--accent);margin:0 auto;animation:spin 1.2s linear infinite"></div>' +
      '<div style="margin-top:12px;font-weight:700;font-size:14px;color:var(--muted)">Проверяем результат матча...</div>';
    root.appendChild(c);
    setTimeout(() => { if (state.currentScreen === 'check') showScreen('verdict'); }, 1800);
    return;
  }
  // Реальная проверка: сервер — источник правды по сроку; клиент только показывает обратный отсчёт
  let chk = null;
  try { const {body} = await api('GET', '/api/cheat_checks?mine=1'); if (body && body.ok && (body.items || []).length) chk = body.items[0]; } catch(e){}
  if (!chk) {
    root.appendChild(emptyState(icon('shield',32), 'Активной проверки нет'));
    const back = el('button','btn glass','В МЕНЮ'); back.style.marginTop = '8px';
    back.addEventListener('click', () => showScreen('home'));
    root.appendChild(back);
    return;
  }
  const card = el('div', 'glass', '');
  card.style.cssText = 'padding:18px;display:flex;flex-direction:column;gap:10px;text-align:center';
  const ring = el('div', ''); ring.style.cssText = 'margin:0 auto;width:110px;height:110px;border-radius:50%;border:4px solid rgba(255,122,26,.25);border-top-color:var(--accent);animation:spin 1.2s linear infinite;display:flex;align-items:center;justify-content:center';
  const timer = el('div', ''); timer.style.cssText = 'font-weight:900;font-size:22px'; timer.textContent = '—';
  ring.appendChild(timer);
  card.appendChild(ring);
  const txt = el('div', ''); txt.style.cssText = 'font-size:13px;color:var(--muted)';
  txt.textContent = 'Хелпер ждёт вас в Discord. Укажите свой ник в Discord и не закрывайте приложение.';
  card.appendChild(txt);
  root.appendChild(card);
  const discInp = el('input', 'input', ''); discInp.placeholder = 'Ваш Discord, например username';
  if (chk.discord) discInp.value = chk.discord;
  root.appendChild(discInp);
  const sendD = el('button', 'btn primary', 'ОТПРАВИТЬ DISCORD');
  sendD.style.marginTop = '8px';
  sendD.addEventListener('click', async () => {
    const v = discInp.value.trim(); if (!v) { toast('Введите Discord'); return; }
    sendD.disabled = true;
    try { const r = await api('POST', '/api/cheat_checks/' + chk.id + '/discord', {discord: v}); if (r.status === 200 && r.body.ok) toast('Discord отправлен хелперу', 'success'); else toastError(r.body); } catch(e){ toast('Ошибка соединения'); }
    sendD.disabled = false;
  });
  root.appendChild(sendD);
  const back2 = el('button', 'btn glass', 'В МЕНЮ'); back2.style.marginTop = '8px';
  back2.addEventListener('click', () => showScreen('home'));
  root.appendChild(back2);
  const tick = () => {
    const left = Math.max(0, chk.expires_at - Math.floor(Date.now() / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');
    timer.textContent = mm + ':' + ss;
  };
  tick();
  if (state._cheatTimer) clearInterval(state._cheatTimer);
  state._cheatTimer = setInterval(tick, 1000);
  // поллинг статуса: проверку мог завершить хелпер
  if (state._cheatPoll) clearInterval(state._cheatPoll);
  state._cheatPoll = setInterval(async () => {
    if (state.currentScreen !== 'check') { clearInterval(state._cheatPoll); state._cheatPoll = null; return; }
    try {
      const {body} = await api('GET', '/api/cheat_checks?mine=1');
      const nowChk = body && body.ok && (body.items || []).length ? body.items[0] : null;
      if (!nowChk) { clearInterval(state._cheatPoll); clearInterval(state._cheatTimer); toast('Проверка завершена'); loadMe(); showScreen('home'); }
    } catch(e){}
  }, 5000);
};

SCREEN_RENDERERS.verdict = function () {
  const root = $('screen-verdict');
  root.innerHTML = '';
  const win = DEMO ? DEMO_MATCH.eloDelta >= 0 : true;
  const title = win ? 'ВЫ ВЫИГРАЛИ' : 'ВЫ ПРОИГРАЛИ';
  const color = win ? 'var(--green)' : 'var(--red)';
  const delta = DEMO ? (DEMO_MATCH.eloDelta >= 0 ? '+' : '') + DEMO_MATCH.eloDelta : '0';
  root.appendChild(el('div', 'screen-title', ''));
  const card = el('div', 'glass', '');
  card.style.cssText = 'padding:32px;text-align:center';
  card.innerHTML = '<div style="font-weight:900;font-size:28px;color:' + color + '">' + title + '</div>' +
    '<div class="elo-gradient" style="font-size:40px;margin-top:8px">' + delta + '</div>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:4px" class="elo-gradient">ELO</div>';
  root.appendChild(card);
  const back = el('button', 'btn primary', 'ВЕРНУТЬСЯ В МЕНЮ');
  back.addEventListener('click', () => showScreen('home'));
  root.appendChild(back);
};

// spin keyframe inject
const style = document.createElement('style');
style.textContent = '@keyframes spin { to { transform: rotate(360deg); } }';
document.head.appendChild(style);

// ---------- уведомление матч найден (бар) ----------
function hideMatchFoundBar() {
  const host = $('match-found-bar-host');
  if (host) host.innerHTML = '';
  if (state._mfBarIv) { clearInterval(state._mfBarIv); state._mfBarIv = null; }
}
function showMatchFoundBar(seconds) {
  hideMatchFoundBar();
  const host = $('match-found-bar-host');
  const bar = el('div', 'match-found-bar', '');
  bar.innerHTML = '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">' +
      '<div><div class="title">Матч найден</div><div class="sub">Подтверди участие · карта, сторона и код — внутри</div></div>' +
      '<button class="mf-close" aria-label="Закрыть уведомление">✕</button></div>' +
    '<div class="mf-left" style="font-size:12px;color:var(--muted);margin-top:2px">Осталось ' + seconds + ' с</div>' +
    '<div class="timebar"><span id="mf-timebar"></span></div>' +
    '<button class="btn primary mf-open" style="margin-top:8px">Открыть</button>';
  host.appendChild(bar);
  const closeBtn = bar.querySelector('.mf-close');
  if (closeBtn) closeBtn.addEventListener('click', () => hideMatchFoundBar());
  const openBtn = bar.querySelector('.mf-open');
  if (openBtn) openBtn.addEventListener('click', async () => {
    hideMatchFoundBar();
    const m = await fetchMyMatch();
    showScreen((m && matchNextScreen(m)) || 'matchfound');
  });
  const span = $('mf-timebar');
  let left = seconds;
  state._mfBarIv = setInterval(() => {
    left -= 1;
    if (left <= 0) { hideMatchFoundBar(); return; }
    const elSub = bar.querySelector('.mf-left');
    if (elSub) elSub.textContent = 'Осталось ' + left + ' с';
    if (span) span.style.width = (left / seconds * 100) + '%';
  }, 1000);
  if (span) span.style.width = '100%';
  playMatchFoundSound();
}
let _matchSoundAt = 0;
function playMatchFoundSound() {
  // короткий двухтональный сигнал через WebAudio; без файла и сети.
  // Троттлинг: повторные вызовы за 5 секунд игнорируем.
  try {
    const now = Date.now();
    if (now - _matchSoundAt < 5000) return;
    _matchSoundAt = now;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!playMatchFoundSound._ctx) playMatchFoundSound._ctx = new AC();
    const ctx = playMatchFoundSound._ctx;
    if (ctx.state === 'suspended') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
    const t0 = ctx.currentTime;
    [[880, 0], [1174.66, 0.16]].forEach(([freq, off]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0 + off);
      gain.gain.exponentialRampToValueAtTime(0.18, t0 + off + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.28);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t0 + off); osc.stop(t0 + off + 0.3);
    });
  } catch (e) {}
}

// демо: показать бар через 2с
if (DEMO) {
  setTimeout(() => showMatchFoundBar(30), 2000);
}

// ---------- инициализация ----------
async function init() {
  startLangObserver();
  document.documentElement.lang = (state.user && state.user.lang) || 'ru';
  // Кнопка выхода из тестового бота: видна всегда, пока активна сессия бота (админка боту недоступна!)
  const exitBotBtn = $('exit-bot-btn');
  if (exitBotBtn && (localStorage.getItem('flare_test_session') || (IS_TEST && localStorage.getItem('flare_test_user')))) {
    exitBotBtn.style.display = 'flex';
    exitBotBtn.textContent = 'Вы вошли как ' + (state.user.name || 'бот') + ' — выйти';
    exitBotBtn.addEventListener('click', () => {
      localStorage.removeItem('flare_test_session');
      localStorage.removeItem('flare_test_user');
      location.reload();
    });
  }
  initTelegram();
  await new Promise(r => setTimeout(r, 50));
  fillNavIcons();
  updateTopbar();
  document.querySelectorAll('.nav-item').forEach(n => {
    n.addEventListener('click', () => showScreen(n.dataset.nav));
  });
  $('icon-bell').innerHTML = icon('bell', 18);
  const bellBtn = $('tb-bell'); if (bellBtn) { bellBtn.style.cursor='pointer'; bellBtn.onclick = () => showScreen('notif'); }
  if (!DEMO) {
    restoreUserSnapshot(); // начальные данные из кеша (мгновенно)
    updateTopbar();
    // Ждём initData от Telegram, иначе первый /api/me вернёт 401
    if (!IS_TEST && !getInitData()) {
      let tries = 0;
      await new Promise(resolve => {
        const waitInit = setInterval(() => {
          tries++;
          if (getInitData() || tries > 20) { clearInterval(waitInit); resolve(); }
        }, 500);
      });
    }
    await loadMe(); // реальные данные сервера перезаписывают кеш ПЕРЕД рендером home
  }
  showScreen('home'); // рендерим с реальными данными — сразу показывается правильный уровень
  // восстановление матча при возврате в приложение + проверка раз в 30с поллингом /api/me
  document.addEventListener('visibilitychange', () => { if (!document.hidden) restoreMatchState(); });
  if (!DEMO) setTimeout(restoreMatchState, 2500);
  if (!DEMO) setInterval(async () => { // Живой рефреш без мигания: подпись /api/me каждые 3 секунды, перерендер текущего экрана при изменениях
    if (document.hidden) return;
    try {
      const {body} = await api('GET','/api/me');
      if (!body || !body.ok) return;
      const sig = meSigOf(body);
      const prevBan = state.activeBan, prevMute = state.activeMute, prevRole = state.role;
      state.chsp = body.chsp || null;
      state.isDeveloper = body.is_developer === true;
      state.activeBan = body.active_ban || null;
      state.activeMute = body.active_mute || null;
      state.activeCheat = body.active_cheat || null;
      state.role = body.role || state.role;
      state.myMatch = body.my_match || null;
      state.notifCount = body.notif_count || 0;
      state.searchCount = body.search_count || 0;
      mergeFromMe(body.user || {});
      const sigChanged = sig !== state._meSig;
      state._meSig = sig;
      const restrictChanged = !!prevBan !== !!state.activeBan || !!prevMute !== !!state.activeMute;
      if (!sigChanged && !restrictChanged) return;
      if (state.chsp && state.chsp.active && state.currentScreen !== 'chsp' && state.currentScreen !== 'ticket') { showScreen('chsp'); return; }
      if (state.activeBan && !prevBan) {
        restrictionSheet('ban', state.activeBan);
      } else if (state.activeMute && !prevMute) {
        restrictionSheet('mute', state.activeMute);
      } else if (body.role && prevRole && body.role !== prevRole) {
        toast('Ваша роль изменена: ' + body.role, 'success');
      }
      const skipScreens = ['search','matchfound','mapvote','side','match','ticket','complaint','dmchat','chsp','check'];
      if (!skipScreens.includes(state.currentScreen) && SCREEN_RENDERERS[state.currentScreen]) {
        const sv = captureViewState();
        await SCREEN_RENDERERS[state.currentScreen]();
        restoreViewState(sv);
      }
    } catch(e){}
  }, 3000);
  if (!DEMO) setInterval(async () => {
    await silentRefreshMe();
    restoreMatchState();
  }, 30000);
}

// защита от устаревшего кеша: сверяем версию клиента с сервером, при расхождении один раз перезагружаемся
const CLIENT_VERSION = 'v39';
async function versionGate() {
  if (DEMO) return;
  try {
    const r = await fetch('/api/version', { cache: 'no-store' });
    const j = await r.json();
    const srv = j && j.version;
    const seen = localStorage.getItem('flare_client_ver');
    if (srv && seen && seen !== srv) {
      // новая версия на сервере: чистим локальные кеши и перезагружаемся один раз
      try { localStorage.setItem('flare_client_ver', srv); } catch (e) {}
      try { sessionStorage.clear(); } catch (e) {}
      location.reload();
    } else if (srv && !seen) {
      try { localStorage.setItem('flare_client_ver', srv); } catch (e) {}
    }
  } catch (e) {}
}
document.addEventListener('DOMContentLoaded', init);
document.addEventListener('DOMContentLoaded', versionGate);
