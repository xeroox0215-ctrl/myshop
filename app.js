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
  const opts = { method: method, headers: {} };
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
  mapPool: ['Mirage', 'Inferno', 'Dust2', 'Anubis', 'Ancient'],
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
  blocked: 'Этот пользователь заблокирован.',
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
  results_not_open: 'Результаты ещё недоступны.',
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

// ---------- роутер ----------
const FULLSCREEN = new Set(['search','matchfound','mapvote','side','match','results','check','verdict']);
function showScreen(name) {
  state.prevScreen = state.currentScreen;
  if (name !== 'ticket' && state._ticketPoll) { clearInterval(state._ticketPoll); state._ticketPoll = null; }
  if (name !== 'dmchat' && state._dmPoll) { clearInterval(state._dmPoll); state._dmPoll = null; }
  if (name !== 'check' && state._cheatTimer) { clearInterval(state._cheatTimer); state._cheatTimer = null; }
  if (name !== 'check' && state._cheatPoll) { clearInterval(state._cheatPoll); state._cheatPoll = null; }
  if (name !== 'profile') state.profileViewId = null;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const scr = $('screen-' + name);
  if (scr) scr.classList.add('active');
  const nav = $('bottom-nav');
  if (FULLSCREEN.has(name)) nav.style.display = 'none'; else nav.style.display = '';
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.nav === name));
  state.currentScreen = name;
  if (name !== 'search' && _matchPoll) { clearInterval(_matchPoll); _matchPoll = null; }
  // topbar скрыт на полноэкранных
  $('topbar').style.display = FULLSCREEN.has(name) ? 'none' : '';
  haptic();
  // рендер
  renderScreen(name);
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
function updateTopbar() {
  const u = state.user;
  $('tb-name').textContent = u.name || '—';
  $('tb-sub').textContent = 'ID ' + (u.id || '—') + ' · ' + (u.elo || 0) + ' ELO';
  $('tb-avatar').src = u.avatar || 'assets/avatar/flare-faceit-avatar.png';
  const badge = $('tb-bell-badge');
  badge.textContent = state.notifCount;
  badge.style.display = state.notifCount > 0 ? 'flex' : 'none';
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
        kd: u.stats ? u.stats.kills / Math.max(u.stats.deaths || 1, 1) : null,
        wins: u.stats ? u.stats.wins : null,
        matches: u.stats ? u.stats.matches : null,
        avatar: u.avatar, banner: u.banner,
        frame: u.equipped_deco, frameColor: u.equipped_frame_color,
        mapStats: u.map_stats || [],
        premiumUntil: u.premium_until
      };
      state.searchCount = body.search_count || 0;
      state.notifCount = body.notif_count || 0;
      state.role = body.role || 'player';
      state.activeBan = body.active_ban || null;
      state.activeMute = body.active_mute || null;
      state.activeCheat = body.active_cheat || null;
      state.user.is_banned = u.is_banned; state.user.is_muted = u.is_muted;
      updateTopbar();
      // re-render current screen
      renderScreen(state.currentScreen);
    }
  } catch (e) { console.warn('loadMe failed', e); toast('Ошибка соединения'); }
}

// Восстановление состояния матча при возврате в приложение (таймеры живут на сервере, в БД).
async function restoreMatchState() {
  if (DEMO || !state.user.tgId) return;
  try {
    const {body} = await api('GET', '/api/match/state');
    if (!body || !body.ok || !body.match) return;
    const m = body.match;
    if (m.status === 'searching') {
      if (state.currentScreen === 'home') showScreen('search');
    } else if (m.status === 'found' || m.status === 'confirming') {
      if (state._mfMatchId === m.id && state.currentScreen !== 'matchfound') return;
      state._mfMatchId = m.id;
      if (state.currentScreen === 'matchfound') return;
      const left = m.found_at ? Math.max(5, 30 - (Math.floor(Date.now() / 1000) - m.found_at)) : 30;
      if (state.currentScreen === 'search') { showScreen('matchfound'); }
      else { showMatchFoundBar(left); }
    }
  } catch(e){}
}

// ---------- экран: Главная ----------
SCREEN_RENDERERS.home = function () {
  const root = $('screen-home');
  root.innerHTML = '';
  // баннер сообщества (слайдер объявлений)
  const slider = el('div', 'glass', '');
  slider.style.padding = '16px';
  slider.innerHTML = '<div style="font-weight:800;font-size:16px;margin-bottom:4px">Сообщество Flare Faceit</div>' +
    '<div style="font-size:13px;color:var(--muted);font-weight:500" id="slide-text">Новости, ивенты, розыгрыши — в нашем Telegram</div>' +
    '<div style="display:flex;gap:6px;margin-top:10px" id="slide-dots"></div>';
  root.appendChild(slider);

  // Режим чипами
  const secMode = el('div', '', '');
  secMode.appendChild(el('div', 'section-title', 'Режим'));
  // section-title is ::before, need element with class
  // rebuild properly:
  root.appendChild(makeSection('Режим'));
  const chips = el('div', 'chips', '');
  ['Обычная','Квалификация','Премьер-лига'].forEach(m => {
    const c = el('button', 'chip' + (state.mode === m ? ' active' : ''), m);
    c.addEventListener('click', () => { state.mode = m; haptic(); SCREEN_RENDERERS.home(); });
    chips.appendChild(c);
  });
  root.appendChild(chips);

  // три плитки
  root.appendChild(makeSection('Сводка'));
  const tiles = el('div', 'grid2', '');
  tiles.appendChild(statTile(icon('search',20), 'В поиске', state.searchCount));
  tiles.appendChild(statTile(icon('bolt',20), 'Эло', state.user.elo || 0));
  const lvlTile = statTile(icon('star',20), 'Уровень', state.user.level || 1);
  lvlTile.querySelector('.tile-icon').innerHTML = '<img src="' + levelIcon(state.user.level) + '" style="width:22px;height:22px">';
  tiles.appendChild(lvlTile);
  root.appendChild(tiles);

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
  const isLocked = !DEMO && state.activeBan && state.role !== 'admin' && state.role !== 'developer';
  const playBtn = el('button', 'btn primary', icon('play',20) + ' ИГРАТЬ');
  playBtn.style.marginTop = '4px';
  if (isLocked) {
    playBtn.className = 'btn play-locked';
    playBtn.innerHTML = icon('lock',20) + ' ЗАБАНЕНЫ';
  }
  playBtn.addEventListener('click', async () => { haptic();
    if (isLocked) {
      const b = state.activeBan;
      const untilTxt = b.expires_at ? ('до ' + new Date(b.expires_at * 1000).toLocaleString('ru-RU')) : 'навсегда';
      if (!playBtn._banDetails) {
        const d = el('div', 'glass', '');
        d.style.cssText = 'padding:12px 14px;font-size:13px;display:flex;flex-direction:column;gap:8px';
        const t1 = el('div',''); t1.style.fontWeight = '800'; t1.textContent = 'Бан активен';
        const t2 = el('div',''); t2.style.color = 'var(--muted)'; t2.textContent = 'Причина: ' + (b.reason || 'не указана') + ' · Срок: ' + untilTxt;
        const appeal = el('button','btn glass inline','ОБЖАЛОВАТЬ В ПОДДЕРЖКЕ');
        appeal.addEventListener('click', () => { state.supportDraft = { subject: 'Обжалование бана', message: 'Прошу рассмотреть бан. Причина бана: ' + (b.reason || '') }; showScreen('support'); });
        d.appendChild(t1); d.appendChild(t2); d.appendChild(appeal);
        playBtn._banDetails = d;
        playBtn.after(d);
      }
      playBtn._banDetails.style.display = playBtn._banDetails.style.display === 'none' ? '' : 'none';
      return;
    }
    if (!DEMO) {
      try {
        const r = await api('POST','/api/match/join', { mode: state.mode });
        if (!(r.status === 200 && r.body.ok)) {
          // Уже в матче/очереди — всё равно открываем поиск: он подтянет актуальное состояние матча
          if (r.body && r.body.error === 'already_in_match') { showScreen('search'); return; }
          toastError(r.body);
          if (r.body && r.body.error === 'banned') loadMe();
          return;
        }
      } catch(e){ toast('Ошибка соединения'); return; }
    }
    showScreen('search');
  });
  root.appendChild(playBtn);
  const sub = el('div', '', '');
  sub.style.cssText = 'text-align:center;font-size:12px;color:var(--muted);font-weight:500';
  sub.textContent = 'Режим: ' + state.mode;
  root.appendChild(sub);

  // последний матч
  if (DEMO) {
    root.appendChild(makeSection('Последний матч'));
    const lm = el('div', 'glass', '');
    lm.style.padding = '14px';
    lm.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center">' +
      '<div><div style="font-weight:700;font-size:15px">' + DEMO_MATCH.map + ' · ' + DEMO_MATCH.mode + '</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-top:2px">' + DEMO_MATCH.rounds + ' раундов · ' + DEMO_MATCH.mySide + '</div></div>' +
      '<div style="text-align:right"><div style="font-weight:900;font-size:20px">' + DEMO_MATCH.score + '</div>' +
      '<div style="font-weight:800;font-size:13px;color:' + (DEMO_MATCH.eloDelta >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (DEMO_MATCH.eloDelta >= 0 ? '+' : '') + DEMO_MATCH.eloDelta + '</div></div></div>';
    root.appendChild(lm);
  } else {
    root.appendChild(makeSection('Последний матч'));
    root.appendChild(emptyState(icon('clock',32), 'Матчей пока нет'));
  }
};

function makeSection(text) {
  const d = el('div', 'section-title', text);
  return d;
}
function statTile(iconHtml, label, value) {
  const d = el('div', 'glass', '');
  d.style.cssText = 'padding:12px;display:flex;align-items:center;gap:10px';
  d.innerHTML = '<div class="tile-icon" style="width:36px;height:36px;border-radius:12px;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center">' + iconHtml + '</div>' +
    '<div><div style="font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.1em">' + label + '</div>' +
    '<div style="font-weight:800;font-size:18px">' + value + '</div></div>';
  return d;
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
  if (s === 'open') return 'var(--amber)';
  if (s === 'in_progress') return 'var(--accent)';
  if (s === 'closed') return 'var(--red)';
  return 'var(--muted)';
}
function openUserProfile(uid) {
  if (!uid) return;
  state.profileViewId = uid;
  showScreen('profile');
}

// ---------- экран: Рейтинг ----------
function renderRatingList(root, rawPlayers) {
  const players = [...rawPlayers].sort((a,b) => (b.elo||0) - (a.elo||0)).map(p => ({
    name: p.nick || p.name || '—', elo: p.elo || 0, level: p.level || 1,
    frame: p.equipped_deco || p.frame || '',
    avatar: p.avatar || 'assets/avatar/flare-faceit-avatar.png'
  }));
  if (!players.length) { root.appendChild(emptyState(icon('trophy',32), 'Рейтинг пуст')); return; }
  // топ-1
  const t1 = players[0];
  const top1 = el('div', 'top1-card', '');
  top1.style.backgroundImage = 'url(assets/avatar/flare-faceit-avatar.png)';
  top1.innerHTML =
    '<div class="shimmer"></div>' +
    '<div style="display:flex;gap:10px;align-items:center">' +
    '<div class="rank">#1</div>' +
    '<img class="avatar" src="' + t1.avatar + '" alt="">' +
    '<div style="flex:1;min-width:0">' +
    '<div class="name">' + t1.name + '</div>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:2px">' + t1.frame + '</div>' +
    '</div>' +
    '<div class="elo" style="display:flex;align-items:center;gap:6px"><img src="' + levelIcon(t1.level) + '" style="width:24px;height:24px">' + t1.elo + '</div>' +
    '</div>';
  root.appendChild(top1);

  // топ-2 и топ-3 рядом (если есть)
  if (players.length >= 2) {
    const row = el('div', 'row', '');
    players.slice(1,3).forEach((p, i) => {
      const c = el('div', 'glass', '');
      c.style.cssText = 'flex:1;padding:12px;text-align:center';
      c.innerHTML = '<div style="font-weight:900;font-size:24px;color:var(--amber)">#' + (i+2) + '</div>' +
        '<img src="' + p.avatar + '" style="width:48px;height:48px;border-radius:14px;margin:6px auto;display:block;border:2px solid rgba(255,255,255,.2)">' +
        '<div style="font-weight:700;font-size:14px;margin-top:4px;overflow-wrap:anywhere">' + p.name + '</div>' +
        '<div style="font-weight:800;font-size:16px;color:var(--accent);display:flex;align-items:center;justify-content:center;gap:4px"><img src="' + levelIcon(p.level) + '" style="width:24px;height:24px">' + p.elo + '</div>';
      row.appendChild(c);
    });
    root.appendChild(row);
  }

  // с 4 места длинные карточки
  if (players.length >= 4) {
    root.appendChild(makeSection('Рейтинг'));
    players.slice(3).forEach((p, i) => {
      const pc = el('div', 'player-card', '');
      pc.style.backgroundImage = 'url(assets/avatar/flare-faceit-avatar.png)';
      pc.innerHTML =
        '<div class="avatar-wrap"><img class="avatar" src="' + p.avatar + '" alt=""><img class="level-icon" src="' + levelIcon(p.level) + '" alt=""></div>' +
        '<div style="flex:1;min-width:0"><div class="name">' + p.name + '</div><div class="elo" style="display:flex;align-items:center;gap:4px"><img src="' + levelIcon(p.level) + '" style="width:22px;height:22px">' + p.elo + ' ELO</div></div>' +
        '<div style="font-weight:900;font-size:18px;color:var(--muted)">#' + (i + 4) + '</div>';
      root.appendChild(pc);
    });
  }
}

SCREEN_RENDERERS.rating = function () {
  const root = $('screen-rating');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Зал славы'));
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
SCREEN_RENDERERS.shop = function () {
  const root = $('screen-shop');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Магазин'));
  // Flare Premium баннер
  const prem = el('div', 'glass', '');
  prem.style.cssText = 'padding:16px;display:flex;flex-direction:column;gap:8px';
  prem.innerHTML =
    '<div style="display:flex;align-items:center;gap:10px">' +
    '<div class="tile" style="width:44px;height:44px;border-radius:14px;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center">' + icon('star',22) + '</div>' +
    '<div style="flex:1"><div style="font-weight:800;font-size:16px">Flare Premium</div><div style="font-size:12px;color:var(--muted)">30 дней · все украшения</div></div>' +
    '<div style="font-weight:900;font-size:18px;color:var(--amber);display:flex;align-items:center;gap:4px">' + icon('star',18) + '499</div></div>' +
    '<div style="font-size:13px;color:var(--muted)">Премиум открывает украшения аватара и цветные обводки.</div>' +
    '<button class="btn primary" style="margin-top:4px">КУПИТЬ</button>';
  root.appendChild(prem);
  const premBuy = prem.querySelector('button');
  if (premBuy) premBuy.addEventListener('click', () => openPurchaseSheet('Flare Premium', '499'));

  root.appendChild(makeSection('Украшения премиума'));
  const premDecos = DEMO ? ['Аврора','Феникс','Дракон'] : [];
  if (premDecos.length === 0) { root.appendChild(emptyState(icon('palette',32), 'Нет данных')); }
  else {
    const g = el('div', 'grid2', '');
    premDecos.forEach(n => { g.appendChild(shopItem(n, '199')); });
    root.appendChild(g);
  }

  root.appendChild(makeSection('Все украшения'));
  const allDecos = DEMO ? ['Империал','Алмаз','Неон','Аврора','Феникс','Дракон'] : [];
  if (allDecos.length === 0) { root.appendChild(emptyState(icon('palette',32), 'Нет данных')); }
  else {
    const g2 = el('div', 'grid2', '');
    allDecos.forEach(n => { g2.appendChild(shopItem(n, '99')); });
    root.appendChild(g2);
  }
  const note = el('div', '', 'Оплата через менеджера @xeroox9. Средства не возвращаются.');
  note.style.cssText = 'font-size:11px;color:var(--muted);text-align:center;margin-top:6px';
  root.appendChild(note);
};
function shopItem(name, price) {
  const d = el('div', 'glass', '');
  d.style.cssText = 'padding:12px;text-align:center;display:flex;flex-direction:column;gap:8px;align-items:center';
  d.innerHTML =
    '<div style="width:84px;height:84px;border-radius:14px;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center">' + icon('palette',32) + '</div>' +
    '<div style="font-weight:700;font-size:14px">' + name + '</div>' +
    '<div style="font-weight:800;font-size:13px;color:var(--amber);display:flex;align-items:center;gap:4px">' + icon('star',14) + price + '</div>';
  const buy = el('button','btn glass inline','КУПИТЬ');
  buy.style.alignSelf = 'center';
  buy.addEventListener('click', () => openPurchaseSheet('Украшение «' + name + '»', price));
  d.appendChild(buy);
  return d;
}
// Меню оплаты: покупка пока вручную через менеджера @xeroox9 (без авто-заказа в приложении).
function openPurchaseSheet(title, price) {
  const old = $('purchase-sheet'); if (old) old.remove();
  const wrap = el('div',''); wrap.id = 'purchase-sheet';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:300;display:flex;align-items:flex-end;justify-content:center;padding:12px 12px calc(84px + var(--safe-bottom));background:rgba(0,0,0,.55)';
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  const sheet = el('div','glass','');
  sheet.style.cssText = 'width:100%;max-width:446px;padding:16px;display:flex;flex-direction:column;gap:10px;border-color:rgba(255,179,71,.45);animation:floaty .5s ease-in-out';
  const h = el('div',''); h.style.cssText = 'font-weight:800;font-size:16px'; h.textContent = 'Оплата: ' + title;
  const p = el('div',''); p.style.cssText = 'font-weight:800;font-size:15px;color:var(--amber);display:flex;align-items:center;gap:5px';
  p.innerHTML = icon('star',16) + '<span></span>'; p.querySelector('span').textContent = price + ' Telegram Stars';
  const t = el('div',''); t.style.cssText = 'font-size:13px;color:var(--muted);line-height:1.45';
  t.textContent = 'Напишите @xeroox9 менеджеру для совершения покупки. Укажите товар «' + title + '», после оплаты вам выдадут его в приложении.';
  const row = el('div',''); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
  const writeBtn = el('button','btn primary inline','НАПИСАТЬ МЕНЕДЖЕРУ');
  writeBtn.addEventListener('click', () => {
    try { if (tg && tg.openTelegramLink) { tg.openTelegramLink('https://t.me/xeroox9'); return; } } catch(e){}
    window.open('https://t.me/xeroox9', '_blank');
  });
  const closeBtn = el('button','btn glass inline','ЗАКРЫТЬ');
  closeBtn.addEventListener('click', () => wrap.remove());
  row.appendChild(writeBtn); row.appendChild(closeBtn);
  sheet.appendChild(h); sheet.appendChild(p); sheet.appendChild(t); sheet.appendChild(row);
  wrap.appendChild(sheet);
  document.body.appendChild(wrap);
}

// ---------- экран: Профиль ----------
SCREEN_RENDERERS.profile = async function () {
  const root = $('screen-profile');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Профиль'));
  let viewUser = null;
  if (state.profileViewId && String(state.profileViewId) !== String(state.user.tgId)) {
    try { const {status,body} = await api('GET','/api/user/' + state.profileViewId); if (status === 200 && body.ok) viewUser = body.user; } catch(e){}
  }
  const u = viewUser ? {
    name: viewUser.nick, id: viewUser.short_id, tgId: viewUser.telegram_id, elo: viewUser.elo, level: viewUser.level,
    kd: viewUser.stats ? viewUser.stats.kills / Math.max(viewUser.stats.deaths || 1, 1) : null,
    wins: viewUser.stats ? viewUser.stats.wins : null,
    matches: viewUser.stats ? viewUser.stats.matches : null,
    avatar: viewUser.avatar, banner: viewUser.banner,
    frame: viewUser.equipped_deco, mapStats: viewUser.map_stats || []
  } : state.user;
  // плашка с баннером
  const card = el('div', 'glass', '');
  card.style.cssText = 'padding:16px;background-size:cover;background-position:center;background-image:url(assets/avatar/flare-faceit-avatar.png)';
  // overlay
  const overlay = 'linear-gradient(120deg, rgba(6,5,7,.9) 0, rgba(6,5,7,.5) 100%)';
  card.style.backgroundImage = overlay + ', url(assets/avatar/flare-faceit-avatar.png)';
  card.innerHTML =
    '<div style="display:flex;gap:14px;align-items:center">' +
    '<img src="' + (u.avatar || 'assets/avatar/flare-faceit-avatar.png') + '" style="width:84px;height:84px;border-radius:22px;border:2.5px solid var(--accent);object-fit:cover">' +
    '<div style="flex:1;min-width:0">' +
    '<div style="font-weight:800;font-size:18px">' + (u.name || '—') + '</div>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:2px">ID ' + (u.id || '—') + '</div>' +
    '<div style="display:flex;align-items:center;gap:6px;margin-top:6px">' +
    '<img src="' + levelIcon(u.level) + '" style="width:22px;height:22px">' +
    '<span style="font-weight:900;font-size:20px;color:var(--accent)">' + (u.elo || 0) + '</span></div></div></div>';
  root.appendChild(card);

  // плитки K/D / Побед / Матчей
  const tiles = el('div', 'grid2', '');
  const kd = u.kd == null ? '—' : u.kd;
  const wins = u.wins == null ? '—' : u.wins;
  const matches = u.matches == null ? '—' : u.matches;
  tiles.appendChild(statTile(icon('bolt',20), 'K/D', kd));
  tiles.appendChild(statTile(icon('trophy',20), 'Побед', wins));
  const mTile = statTile(icon('play',20), 'Матчей', matches);
  tiles.appendChild(mTile);
  root.appendChild(tiles);

  // Карты
  root.appendChild(makeSection('Карты'));
  if (DEMO) {
    ['Mirage','Inferno','Dust2'].forEach((m, i) => {
      const pct = [62, 54, 48][i];
      const games = [40, 32, 28][i];
      const row = el('div', 'glass', '');
      row.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:6px';
      row.innerHTML = '<div style="display:flex;justify-content:space-between;font-weight:700;font-size:14px"><span>' + m + '</span><span style="color:var(--muted)">' + games + ' игр</span></div>' +
        '<div style="height:6px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden"><span style="display:block;height:100%;width:' + pct + '%;background:var(--accent)"></span></div>' +
        '<div style="font-size:12px;color:var(--muted)">Побед: ' + pct + '%</div>';
      root.appendChild(row);
    });
  } else if (u.mapStats && u.mapStats.length) {
    u.mapStats.forEach(ms => {
      const pct = ms.winrate || 0;
      const row = el('div', 'glass', '');
      row.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:6px';
      row.innerHTML = '<div style="display:flex;justify-content:space-between;font-weight:700;font-size:14px"><span>' + ms.map + '</span><span style="color:var(--muted)">' + ms.matches + ' игр</span></div>' +
        '<div style="height:6px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden"><span style="display:block;height:100%;width:' + pct + '%;background:var(--accent)"></span></div>' +
        '<div style="font-size:12px;color:var(--muted)">Побед: ' + pct + '%</div>';
      root.appendChild(row);
    });
  } else {
    root.appendChild(emptyState(icon('map',32), 'Нет данных'));
  }

  if (!viewUser) {
  // баннеры настроек
  root.appendChild(makeSection('Настройки'));
  const settings = [
    { icon: icon('globe',22), title: 'Язык', sub: 'Русский' },
    { icon: icon('camera',22), title: 'Аватар', sub: 'Премиум' },
    { icon: icon('palette',22), title: 'Украшение аватара', sub: 'Империал' },
    { icon: icon('palette',22), title: 'Цвет обводки', sub: 'Оранжевый' },
    { icon: icon('palette',22), title: 'Фон профиля', sub: 'По умолчанию' },
    { icon: icon('bag',22), title: 'Мои заказы', sub: 'История покупок' },
    { icon: icon('flag',22), title: 'Мои заявки', sub: 'Жалобы и тикеты', action: () => showScreen('support') }
  ];
  settings.forEach(s => {
    const b = banner({ icon: s.icon, title: s.title, sub: s.sub });
    b.querySelector('.chev').innerHTML = icon('chevron-right',18);
    if (s.action) b.addEventListener('click', s.action);
    root.appendChild(b);
  });
  } else {
    const back = el('button','btn','НАЗАД');
    back.style.marginTop = '8px';
    const writeBtn = el('button','btn primary','НАПИСАТЬ');
    writeBtn.style.marginTop = '8px';
    writeBtn.addEventListener('click', async () => {
      try { const r = await api('POST','/api/dm/open', {user_id: u.tgId}); if (r.status === 200 && r.body.ok) { state.currentDm = r.body.thread_id; state.currentDmOther = {telegram_id: u.tgId, nick: u.name, avatar: u.avatar, level: u.level}; state.profileViewId = null; showScreen('dmchat'); } else toastError(r.body); } catch(e){ toast('Ошибка соединения'); }
    });
    root.appendChild(writeBtn);
    back.addEventListener('click', () => { state.profileViewId = null; showScreen(state.prevScreen || 'ticket'); });
    root.appendChild(back);
  }
};

// ---------- экран: Ещё ----------
SCREEN_RENDERERS.more = function () {
  const root = $('screen-more');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Ещё'));
  const items = [
    { icon: icon('chat',22), title: 'Поддержка 24/7', sub: 'Чат с оператором', action: () => showScreen('support') },
    { icon: icon('gift',22), title: 'Промокод', sub: 'Активировать код', action: async () => {
      const code = prompt('Введите промокод');
      if (!code) return;
      try { const {status,body} = await api('POST','/api/promo/apply',{code: code.trim()}); if (status===200 && body.ok) toast('Промокод применён', 'success'); else toast((body && body.error) || 'Ошибка'); } catch(e){ toast('Ошибка'); }
    } },
    { icon: icon('clock',22), title: 'История матчей', sub: 'Все ваши матчи', action: () => toast('Скоро') },
    { icon: icon('info',22), title: 'О нас', sub: 'Flare Faceit', action: () => toast('Flare Faceit — FACEIT-подобный матчмейкинг в Telegram') },
    { icon: icon('shield',22), title: 'Правила', sub: 'Правила сервера', action: () => toast('Правила сервера: читы запрещены, уважайте игроков') }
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
};

// ---------- экран: Хелпер ----------
SCREEN_RENDERERS.helper = async function () {
  const root = $('screen-helper');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Панель хелпера'));
  if (DEMO) {
    root.appendChild(emptyState(icon('tools',32), 'Демо-режим'));
    return;
  }
  // Вкладки: Жалобы / Баны / Архив
  const tab = state.helperTab || 'complaints';
  const tabsRow = el('div', 'chips', '');
  [['complaints','Жалобы'],['bans','Баны'],['archive','Архив']].forEach(([v,t]) => {
    const c = el('button', 'chip' + (v === tab ? ' active' : ''), t);
    c.addEventListener('click', () => { state.helperTab = v; SCREEN_RENDERERS.helper(); });
    tabsRow.appendChild(c);
  });
  root.appendChild(tabsRow);
  const complaintsBox = el('div', ''); complaintsBox.style.display = tab === 'complaints' ? '' : 'none'; root.appendChild(complaintsBox);
  const bansBox = el('div', ''); bansBox.style.display = tab === 'bans' ? '' : 'none'; root.appendChild(bansBox);
  const archiveBox = el('div', ''); archiveBox.style.display = tab === 'archive' ? '' : 'none'; root.appendChild(archiveBox);
  // Жалобы
  complaintsBox.appendChild(makeSection('Жалобы'));
  let complaints = [];
  try { const {body} = await api('GET','/api/complaints'); if (body && body.ok) complaints = body.items || []; } catch(e){}
  if (!complaints.length) complaintsBox.appendChild(emptyState(icon('flag',32), 'Жалоб нет'));
  complaints.forEach(c => {
    const statusColor = c.status === 'resolved' ? 'var(--muted)' : c.status === 'open' ? 'var(--red)' : 'var(--amber)';
    const b = banner({ icon: icon('flag',22), title: 'Жалоба #' + c.id, sub: c.reason || '', right: '<span style="color:' + statusColor + ';font-weight:800">' + (c.status||'') + '</span>', noChevron: true });
    const ch = b.querySelector('.chev'); if (ch) ch.remove();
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
    b.style.cursor = 'pointer';
    b.addEventListener('click', () => { state.currentTicket = t.id; showScreen('ticket'); });
    complaintsBox.appendChild(b);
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

  // Вкладка «Архив»: завершённые матчи, хелпер меняет победителя с откатом ELO (двойной тап = подтверждение)
  archiveBox.appendChild(makeSection('Завершённые матчи'));
  try {
    const {body} = await api('GET', '/api/matches/archive');
    const matches = (body && body.ok) ? (body.items || []) : [];
    if (!matches.length) archiveBox.appendChild(emptyState(icon('trophy',32), 'Матчей в архиве нет'));
    matches.forEach(m => {
      const card = el('div', 'glass admin-card', '');
      const ht = el('div',''); ht.style.cssText = 'font-weight:800;font-size:14px;overflow-wrap:anywhere';
      ht.textContent = 'Матч #' + m.id + ' · ' + (m.map || 'без карты') + ' · ' + (m.mode || '');
      const st = el('div',''); st.style.cssText = 'font-size:12px;color:var(--muted);overflow-wrap:anywhere';
      st.textContent = 'Команда 1: ' + m.team1.map(p => p.nick).join(', ') + ' · Команда 2: ' + m.team2.map(p => p.nick).join(', ') +
        ' · Победитель: ' + (m.winner_team === 1 ? 'Команда 1' : m.winner_team === 2 ? 'Команда 2' : '—');
      card.appendChild(ht); card.appendChild(st);
      const row = el('div', 'admin-row', '');
      [1, 2].forEach(team => {
        const isWinner = m.winner_team === team;
        const btn = el('button', isWinner ? 'btn glass inline compact' : 'btn primary inline compact',
                       isWinner ? 'ПОБЕДИТЕЛЬ: КОМАНДА ' + team : 'ПОБЕДА КОМАНДЫ ' + team);
        btn.disabled = isWinner;
        if (!isWinner) btn.addEventListener('click', async () => {
          if (!btn._armed) { btn._armed = true; btn.textContent = 'ТОЧНО СМЕНИТЬ?'; btn.style.borderColor = 'var(--red)'; setTimeout(() => { btn._armed = false; btn.textContent = 'ПОБЕДА КОМАНДЫ ' + team; btn.style.borderColor = ''; }, 4000); return; }
          btn.disabled = true;
          try { const r = await api('POST', '/api/matches/' + m.id + '/result', {winner_team: team}); if (r.status === 200 && r.body.ok) { toast('Результат изменён, ELO пересчитан', 'success'); SCREEN_RENDERERS.helper(); } else { toastError(r.body); btn.disabled = false; } } catch(e){ toast('Ошибка соединения'); btn.disabled = false; }
        });
        row.appendChild(btn);
      });
      card.appendChild(row);
      archiveBox.appendChild(card);
    });
  } catch(e){}
};

// ---------- экран: Админ ----------
SCREEN_RENDERERS.admin = async function () {
  const root = $('screen-admin');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Админ-панель'));
  if (DEMO) { root.appendChild(emptyState(icon('shield',32), 'Демо-режим')); return; }
  // Тестовый бот: создать игрока и переключаться аккаунтами для проверки бана/мута/проверки читов.
  // Раздел виден в админке всегда; действия работают только при TEST_MODE=1 на сервере (сервер проверяет).
  {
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
        const metaEl = el('div',''); metaEl.style.cssText = 'font-size:12px;color:var(--muted)'; metaEl.textContent = 'ID ' + u.short_id + ' · ELO ' + u.elo + ' · ' + u.role;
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
          try { const {status,body} = await api('POST','/api/admin/role',{target_id: u.telegram_id, role: roleValue});
            if (status===200 && body.ok) { toast('Роль изменена', 'success'); SCREEN_RENDERERS.admin(); } else toastError(body); } catch(e){ toast('Ошибка соединения'); }
        });
        roleRow.appendChild(roleChips); roleRow.appendChild(roleBtn);
        card.appendChild(roleRow);
        // elo change
        const eloRow = el('div', 'admin-row', '');
        const eloInp = el('input', 'input compact', ''); eloInp.placeholder = 'Сколько ELO выдать'; eloInp.style.cssText = 'flex:1;min-width:0';
        const eloBtn = el('button', 'btn glass inline compact', 'ВЫДАТЬ');
        eloBtn.addEventListener('click', async () => {
          const v = parseInt(eloInp.value,10); if (isNaN(v)) { toast('Введите число'); return; }
          try { const {status,body} = await api('POST','/api/admin/elo',{target_id: u.telegram_id, amount: v, reason: 'admin'});
            if (status===200 && body.ok) { toast('ELO выдан', 'success'); SCREEN_RENDERERS.admin(); } else toastError(body); } catch(e){ toast('Ошибка соединения'); }
        });
        eloRow.appendChild(eloInp); eloRow.appendChild(eloBtn);
        card.appendChild(eloRow);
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
      const bnTitle = el('div', '', ''); bnTitle.style.cssText = 'font-weight:800;font-size:15px;overflow-wrap:anywhere'; bnTitle.textContent = bn.nick || '?';
      const bnSub = el('div', '', ''); bnSub.style.cssText = 'font-size:12px;color:var(--muted);overflow-wrap:anywhere'; bnSub.textContent = 'ID ' + bn.user_id + ' · ' + until + (bn.reason ? ' · ' + bn.reason : '');
      card.appendChild(bnTitle); card.appendChild(bnSub);
      const liftBtn = el('button', 'btn glass inline', 'СНЯТЬ БАН');
      liftBtn.style.alignSelf = 'flex-start';
      liftBtn.addEventListener('click', async () => {
        liftBtn.disabled = true;
        try { const r = await api('POST', '/api/bans/' + bn.id + '/lift'); if (r.status === 200 && r.body.ok) { toast('Бан снят', 'success'); await SCREEN_RENDERERS.admin(); } else toast((r.body && r.body.error) || 'Ошибка'); } catch(e){ toast('Ошибка'); }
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

  // Журнал действий (audit)
  root.appendChild(makeSection('Журнал действий'));
  const auditBox = el('div', '', '');
  root.appendChild(auditBox);
  try {
    const {body} = await api('GET', '/api/admin/audit');
    const rows = (body && body.ok) ? (body.items || body.audit || []) : [];
    if (!rows.length) auditBox.appendChild(emptyState(icon('clock',32), 'Журнал пуст'));
    rows.slice(0, 20).forEach(r => {
      const card = el('div', 'glass', '');
      card.style.cssText = 'padding:10px 12px;margin-bottom:6px;font-size:12px;color:var(--muted);overflow-wrap:anywhere';
      const when = r.ts ? new Date(r.ts * 1000).toLocaleString('ru-RU') : '';
      card.textContent = (r.action || '') + ' · актор ' + (r.actor_id || '—') + ' · цель ' + (r.target_id || '—') + (when ? ' · ' + when : '');
      auditBox.appendChild(card);
    });
  } catch(e){}

  // Настройки (config): сервер — источник правды, значения пишутся через /api/admin/config
  root.appendChild(makeSection('Настройки'));
  const cfgCard = el('div', 'glass admin-card', '');
  const cfgKeys = [['confirm_timeout','Подтверждение матча, сек'],['map_vote_timeout','Голосование карты, сек'],['results_open_delay','Открытие результатов, сек'],['helper_transfer_delay','Передача хелперу, сек'],['cheat_check_time','Проверка читов, сек'],['elo_k','K ELO'],['max_open_tickets','Макс. открытых заявок'],['premium_price_stars','Цена премиума, Stars']];
  const cfgInputs = {};
  cfgKeys.forEach(([k, label]) => {
    const row = el('div', 'admin-row', '');
    const inp = el('input', 'input compact', ''); inp.placeholder = label; inp.style.cssText = 'flex:1;min-width:0'; inp.dataset.key = k;
    cfgInputs[k] = inp;
    row.appendChild(inp);
    cfgCard.appendChild(row);
  });
  const cfgSave = el('button', 'btn primary compact', 'СОХРАНИТЬ НАСТРОЙКИ');
  cfgSave.addEventListener('click', async () => {
    cfgSave.disabled = true;
    try {
      const values = {}; Object.keys(cfgInputs).forEach(k => { if (cfgInputs[k].value.trim() !== '') values[k] = cfgInputs[k].value.trim(); });
      const r = await api('POST', '/api/admin/config', values);
      if (r.status === 200 && r.body.ok) toast('Настройки сохранены', 'success'); else toastError(r.body);
    } catch(e){ toast('Ошибка соединения'); }
    cfgSave.disabled = false;
  });
  cfgCard.appendChild(cfgSave);
  root.appendChild(cfgCard);
  try {
    const {body} = await api('GET', '/api/config');
    if (body && body.ok && body.config) cfgKeys.forEach(([k]) => { if (cfgInputs[k] && body.config[k] != null) cfgInputs[k].value = String(body.config[k]); });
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
  const openTickets = tickets.filter(t => t.status !== 'closed');
  const closedTickets = tickets.filter(t => t.status === 'closed');
  root.appendChild(makeSection('Активные'));
  if (!openTickets.length) root.appendChild(emptyState(icon('chat',32), 'Активных нет'));
  openTickets.forEach(t => renderTicketBanner(root, t));
  root.appendChild(makeSection('Закрытые'));
  if (!closedTickets.length) root.appendChild(emptyState(icon('chat',32), 'Закрытых нет'));
  closedTickets.forEach(t => renderTicketBanner(root, t));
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
  const b = banner({ icon: icon('chat',22), title: t.subject || ('Тикет #' + t.id), sub: 'Статус: ' + ticketStatusText(t.status), noChevron: true });
  const right = b.querySelector('.right'); if (right) right.style.color = ticketStatusColor(t.status);
  const ch = b.querySelector('.chev'); if (ch) ch.remove();
  b.style.cursor = 'pointer';
  b.addEventListener('click', () => { state.currentTicket = t.id; showScreen('ticket'); });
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
    const av = el('img','');
    av.src = sender.avatar || 'assets/avatar/flare-faceit-avatar.png';
    av.style.cssText = 'width:36px;height:36px;border-radius:10px;object-fit:cover;cursor:pointer;border:1px solid rgba(255,255,255,.15);flex:0 0 36px';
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
  const closedPast = closed && (!ticket || !ticket.reopened_until || Math.floor(Date.now()/1000) > ticket.reopened_until);
  if (closedPast) {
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
  if (!closed) row.appendChild(closeBtn);
  root.appendChild(row);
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
          row.appendChild(dmAvatarEl(u.avatar, u.level));
          const b = el('div', 'dm-body', '');
          const nm = el('div', 'dm-name', ''); nm.textContent = u.nick || '—';
          const sb = el('div', '', ''); sb.style.cssText = 'font-size:12px;color:var(--muted)'; sb.textContent = 'ID ' + (u.short_id || '—');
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
    row.appendChild(dmAvatarEl(th.other_avatar, th.other_level));
    const b = el('div', 'dm-body', '');
    const nm = el('div', 'dm-name', ''); nm.textContent = th.other_nick || '—';
    const lt = el('div', 'dm-last', ''); lt.textContent = th.last_text || 'Нет сообщений';
    b.appendChild(nm); b.appendChild(lt); row.appendChild(b);
    if (th.last_ts) {
      const tm = el('div', '', ''); tm.style.cssText = 'flex:0 0 auto;font-size:11px;color:var(--muted)';
      tm.textContent = new Date(th.last_ts * 1000).toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
      row.appendChild(tm);
    }
    if (th.unread > 0) { const bd = el('div', 'dm-badge', String(th.unread)); row.appendChild(bd); }
    row.addEventListener('click', () => {
      state.currentDm = th.id;
      state.currentDmOther = {telegram_id: th.other_id, nick: th.other_nick, avatar: th.other_avatar, level: th.other_level};
      showScreen('dmchat');
    });
    listBox.appendChild(row);
  });
};
function dmAvatarEl(avatar, level) {
  const wrap = el('div', ''); wrap.style.cssText = 'position:relative;width:48px;height:48px;flex:0 0 48px';
  const img = el('img', ''); img.src = avatar || 'assets/avatar/flare-faceit-avatar.png';
  img.style.cssText = 'width:48px;height:48px;border-radius:29%;object-fit:cover;border:2px solid rgba(255,255,255,.2)';
  wrap.appendChild(img);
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
  const head = el('div', 'glass', '');
  head.style.cssText = 'padding:10px 12px;display:flex;align-items:center;gap:10px';
  head.appendChild(dmAvatarEl(other.avatar, other.level));
  const hb = el('div', ''); hb.style.cssText = 'flex:1;min-width:0';
  const hn = el('div', ''); hn.style.cssText = 'font-weight:800;font-size:15px;overflow-wrap:anywhere'; hn.textContent = other.nick || '—';
  hb.appendChild(hn); head.appendChild(hb);
  const blockBtn = el('button', 'btn glass inline compact', 'ЗАБЛОКИРОВАТЬ');
  blockBtn.addEventListener('click', async () => {
    try { const r = await api('POST', '/api/blocks', {target_id: other.telegram_id}); if (r.status === 200 && r.body.ok) { toast('Пользователь заблокирован', 'success'); showScreen('dm'); } else toastError(r.body); } catch(e){ toast('Ошибка соединения'); }
  });
  head.appendChild(blockBtn);
  root.appendChild(head);

  let msgs = [];
  try { const {body} = await api('GET', '/api/dm/' + tidThread + '/messages'); if (body && body.ok) msgs = body.items || []; } catch(e){}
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
  const back = el('button', 'btn glass', 'НАЗАД');
  back.style.marginTop = '8px';
  back.addEventListener('click', () => { if (state._dmPoll) { clearInterval(state._dmPoll); state._dmPoll = null; } showScreen('dm'); });
  root.appendChild(back);

  state._dmSig = msgs.length + ':' + (msgs.length ? msgs[msgs.length - 1].id : 0);
  if (state._dmPoll) clearInterval(state._dmPoll);
  state._dmPoll = setInterval(async () => {
    if (state.currentScreen !== 'dmchat' || state.currentDm !== tidThread) { clearInterval(state._dmPoll); state._dmPoll = null; return; }
    try {
      const {body} = await api('GET', '/api/dm/' + tidThread + '/messages');
      if (!body || !body.ok) return;
      const nm = body.items || [];
      const sig = nm.length + ':' + (nm.length ? nm[nm.length - 1].id : 0);
      if (sig === state._dmSig) return;
      state._dmSig = sig;
      await SCREEN_RENDERERS.dmchat();
    } catch(e){}
  }, 3000);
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
    if (tid || shopTarget || supportTarget || cheatTarget) {
      card.style.cursor = 'pointer';
      card.addEventListener('click', () => { if (cheatTarget) { showScreen('check'); } else if (tid) { state.currentTicket = tid; showScreen('ticket'); } else if (supportTarget) { showScreen('support'); } else { showScreen('shop'); } });
    }
    card.innerHTML = '<div style="font-weight:800;font-size:14px">' + (n.title || 'Уведомление') + '</div>' +
      '<div style="font-size:13px;color:var(--muted)">' + (n.body || '') + (when ? ' · ' + when : '') + '</div>';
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
SCREEN_RENDERERS.search = function () {
  const root = $('screen-search');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Поиск матча'));
  const ring = el('div', 'glass search-hero', '');
  ring.id = 'search-ring';
  ring.innerHTML =
    '<div class="search-chip c1">' + icon('map',20) + '</div>' +
    '<div class="search-chip c2">' + icon('bolt',20) + '</div>' +
    '<div class="search-chip c3">' + icon('trophy',20) + '</div>' +
    '<div class="search-ringwrap"><div class="search-halo"></div><div class="search-ringcore" id="search-count">' + (DEMO ? '7/10' : '0/10') + '</div></div>' +
    '<div class="search-title">Ищем игроков\u2026</div>' +
    '<div class="search-sub">Подберём матч вашего уровня</div>';
  root.appendChild(ring);
  if (_matchPoll) clearInterval(_matchPoll);
  if (!DEMO) {
    const poll = async () => {
      try {
        const {body} = await api('GET','/api/match/state');
        if (body && body.ok && body.match) {
          const m = body.match;
          const cnt = (m.team1||[]).length + (m.team2||[]).length;
          const elc = $('search-count');
          if (elc) elc.textContent = cnt + '/10';
          if (m.status === 'found' || m.status === 'confirming') { showScreen('matchfound'); }
        }
      } catch (e) {}
    };
    poll();
    _matchPoll = setInterval(poll, 2000);
  }
  // карта в пуле
  root.appendChild(makeSection('Карты в пуле'));
  const pool = DEMO ? DEMO_MATCH.mapPool : [];
  if (pool.length === 0) root.appendChild(emptyState(icon('map',32), 'Нет данных'));
  else pool.forEach((m, i) => { const b = banner({ icon: icon('map',22), title: m, sub: 'В пуле', noChevron: true }); const ch = b.querySelector('.chev'); if (ch) ch.remove(); b.classList.add('floaty-card'); b.style.animationDelay = (i * 0.35) + 's'; root.appendChild(b); });
  const cancel = el('button', 'btn danger', 'ОТМЕНИТЬ');
  cancel.addEventListener('click', () => showScreen('home'));
  root.appendChild(cancel);
};

SCREEN_RENDERERS.matchfound = function () {
  playMatchFoundSound();
  const root = $('screen-matchfound');
  root.innerHTML = '';
  const bar = el('div', '', '');
  bar.className = 'match-found-bar';
  bar.style.position = 'static'; bar.style.transform = 'none'; bar.style.width = '100%'; bar.style.maxWidth = 'none';
  bar.innerHTML = '<div class="title">Матч найден</div><div class="sub">Подтверди участие</div><div class="timebar"><span id="mf-bar"></span></div>';
  root.appendChild(bar);
  root.appendChild(el('div', 'screen-title', 'Подтверждение'));
  const ring = el('div', 'glass', '');
  ring.style.cssText = 'padding:18px;text-align:center';
  ring.classList.add('floaty-card');
  ring.innerHTML = '<div style="font-weight:900;font-size:32px;color:var(--green)">30</div><div style="font-size:12px;color:var(--muted)">Подтвердили ' + (DEMO ? '7/10' : '0/10') + '</div>' +
    '<div style="display:flex;gap:4px;margin-top:10px;justify-content:center">' + Array.from({length:10}).map((_,i) => '<div class="mf-seg' + (DEMO && i < 7 ? ' on' : '') + '" style="width:18px;animation-delay:' + (i * 0.14) + 's"></div>').join('') + '</div>';
  root.appendChild(ring);

  // две секции карточек игроков
  root.appendChild(makeSection('Команда 1'));
  (DEMO ? DEMO_PLAYERS.slice(0,5) : []).forEach(p => root.appendChild(playerCard(p)));
  if (!DEMO) root.appendChild(emptyState(icon('user',32), 'Нет данных'));
  root.appendChild(makeSection('Команда 2'));
  (DEMO ? DEMO_PLAYERS.slice(5,10) : []).forEach(p => root.appendChild(playerCard(p)));
  if (!DEMO) root.appendChild(emptyState(icon('user',32), 'Нет данных'));

  const sticky = el('button', 'btn primary', 'ПОДТВЕРДИТЬ УЧАСТИЕ');
  sticky.style.position = 'sticky'; sticky.style.bottom = '0';
  sticky.addEventListener('click', () => { haptic(); showToast('Участи подтверждено', 'success'); });
  root.appendChild(sticky);
};
function playerCard(p) {
  const pc = el('div', 'player-card', '');
  pc.style.backgroundImage = 'url(assets/avatar/flare-faceit-avatar.png)';
  pc.innerHTML =
    '<div class="avatar-wrap"><img class="avatar" src="assets/avatar/flare-faceit-avatar.png" alt=""><img class="level-icon" src="' + levelIcon(p.level) + '" alt=""><img class="deco" src="" alt="" onerror="this.style.display=\'none\'"></div>' +
    '<div style="flex:1;min-width:0"><div class="name">' + p.name + '</div><div class="elo">' + p.elo + ' ELO</div></div>';
  return pc;
}

SCREEN_RENDERERS.mapvote = function () {
  const root = $('screen-mapvote');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Выбор карты'));
  const ring = el('div', 'glass', '');
  ring.style.cssText = 'padding:14px;text-align:center;font-weight:900;font-size:24px;color:var(--amber)';
  ring.textContent = '30';
  root.appendChild(ring);
  root.appendChild(makeSection('Карты'));
  (DEMO ? DEMO_MATCH.mapPool : []).forEach(m => {
    const b = banner({ icon: icon('map',22), title: m, sub: 'Нажмите, чтобы проголосовать' });
    root.appendChild(b);
  });
  if (!DEMO) root.appendChild(emptyState(icon('map',32), 'Нет данных'));
  // мини-аватарки проголосовавших
  if (DEMO) {
    const mini = el('div', 'glass', '');
    mini.style.cssText = 'padding:10px;display:flex;gap:6px;flex-wrap:wrap';
    DEMO_PLAYERS.slice(0,4).forEach(p => {
      const img = document.createElement('img');
      img.src = 'assets/avatar/flare-faceit-avatar.png';
      img.style.cssText = 'width:24px;height:24px;border-radius:8px;border:1px solid rgba(255,255,255,.2)';
      mini.appendChild(img);
    });
    root.appendChild(mini);
  }
};

SCREEN_RENDERERS.side = function () {
  const root = $('screen-side');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Выбор стороны'));
  const wrap = el('div', 'row', '');
  ['КТ','Т'].forEach(side => {
    const c = el('div', 'glass', '');
    c.style.cssText = 'flex:1;padding:24px;text-align:center;cursor:pointer';
    c.innerHTML = '<div style="font-weight:900;font-size:22px;margin-bottom:6px">' + side + '</div>' +
      '<div style="width:100%;height:80px;border-radius:12px;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:12px">CS2 ' + side + '</div>';
    c.addEventListener('click', () => { haptic(); showToast('Выбрано: ' + side, 'success'); });
    wrap.appendChild(c);
  });
  root.appendChild(wrap);
};

SCREEN_RENDERERS.match = function () {
  const root = $('screen-match');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Матч'));
  const grid = el('div', 'grid2', '');
  [['Режим', DEMO ? DEMO_MATCH.mode : '—'],['Раунды', DEMO ? DEMO_MATCH.rounds : '—'],['Сторона', DEMO ? DEMO_MATCH.mySide : '—'],['Карта', DEMO ? DEMO_MATCH.map : '—']].forEach(([k,v]) => {
    const c = el('div', 'glass', ''); c.style.padding = '12px';
    c.innerHTML = '<div style="font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.1em">' + k + '</div><div style="font-weight:800;font-size:16px;margin-top:4px">' + v + '</div>';
    grid.appendChild(c);
  });
  root.appendChild(grid);

  const host = el('div', 'glass', '');
  host.style.cssText = 'padding:12px;display:flex;align-items:center;gap:10px';
  host.innerHTML = '<div class="tile" style="width:40px;height:40px;border-radius:12px;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center">' + icon('user',20) + '</div>' +
    '<div><div style="font-size:11px;color:var(--muted);font-weight:700">Хост</div><div style="font-weight:700;font-size:14px">' + (DEMO ? DEMO_MATCH.host : '—') + '</div></div>';
  root.appendChild(host);

  const codeRing = el('div', 'glass', '');
  codeRing.style.cssText = 'padding:16px;text-align:center';
  codeRing.innerHTML = '<div style="font-size:12px;color:var(--muted);margin-bottom:8px">Ожидание кода подключения</div>' +
    '<div style="width:80px;height:80px;border-radius:50%;border:4px solid rgba(255,122,26,.25);border-top-color:var(--accent);margin:0 auto;animation:spin 1.2s linear infinite"></div>';
  root.appendChild(codeRing);

  if (DEMO) {
    const codeCard = el('div', 'glass', '');
    codeCard.style.cssText = 'padding:16px;text-align:center;display:flex;flex-direction:column;gap:8px';
    codeCard.innerHTML = '<div style="font-size:12px;color:var(--muted)">Код сервера</div>' +
      '<div style="font-weight:900;font-size:24px;letter-spacing:.1em">' + DEMO_MATCH.code + '</div>' +
      '<button class="btn glass" style="margin-top:4px">' + icon('copy',18) + ' Скопировать</button>';
    const btn = codeCard.querySelector('button');
    btn.addEventListener('click', () => { haptic(); showToast('Скопировано', 'success'); });
    root.appendChild(codeCard);
  }
};

SCREEN_RENDERERS.results = function () {
  const root = $('screen-results');
  root.innerHTML = '';
  root.appendChild(el('div', 'screen-title', 'Отправка итогов'));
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
    '<div style="font-weight:900;font-size:40px;color:' + color + ';margin-top:8px">' + delta + '</div>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:4px">ELO</div>';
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
function showMatchFoundBar(seconds) {
  const host = $('match-found-bar-host');
  host.innerHTML = '';
  const bar = el('div', 'match-found-bar', '');
  bar.innerHTML = '<div class="title">Матч найден</div><div class="sub">Подтверди участие</div>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:2px">Осталось ' + seconds + ' с</div>' +
    '<div class="timebar"><span id="mf-timebar"></span></div>' +
    '<button class="btn primary" style="margin-top:8px">Открыть</button>';
  host.appendChild(bar);
  const openBtn = bar.querySelector('button');
  if (openBtn) openBtn.addEventListener('click', () => showScreen('matchfound'));
  const span = $('mf-timebar');
  let left = seconds;
  const iv = setInterval(() => {
    left -= 1;
    if (left <= 0) { clearInterval(iv); host.innerHTML = ''; return; }
    const elSub = bar.querySelector('div:nth-child(3)');
    if (elSub) elSub.textContent = 'Осталось ' + left + ' с';
    if (span) span.style.width = (left / seconds * 100) + '%';
  }, 1000);
  if (span) span.style.width = '100%';
  // звук "матч найден" — отдельный вызов, логику можно добавить позже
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
  // Кнопка выхода из тестового бота: видна всегда, пока активна сессия бота (админка боту недоступна!)
  const exitBotBtn = $('exit-bot-btn');
  if (exitBotBtn && (localStorage.getItem('flare_test_session') || (IS_TEST && localStorage.getItem('flare_test_user')))) {
    exitBotBtn.style.display = 'flex';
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
  showScreen('home');
  if (!DEMO) loadMe();
  // восстановление матча при возврате в приложение + проверка раз в 30с поллингом /api/me
  document.addEventListener('visibilitychange', () => { if (!document.hidden) restoreMatchState(); });
  if (!DEMO) setTimeout(restoreMatchState, 2500);
  if (!DEMO) setInterval(async () => {
    try { const {body} = await api('GET','/api/me'); if (body && body.ok) { state.searchCount = body.search_count||0; state.notifCount = body.notif_count||0; state.activeBan = body.active_ban || null; state.activeMute = body.active_mute || null; state.activeCheat = body.active_cheat || null; updateTopbar(); } } catch(e){}
    restoreMatchState();
  }, 30000);
}

document.addEventListener('DOMContentLoaded', init);
