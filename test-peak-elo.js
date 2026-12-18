// jsdom-тест блока «Пиковый ELO» с реальной разметкой профиля из app.js
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const html = `
<!DOCTYPE html>
<html lang="ru">
<head>
  <script src="https://telegram.org/js/telegram-web-app.js"></script>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
  <title>Flare Faceit Test</title>
</head>
<body>
  <div class="app" id="app">
    <header class="topbar glass" id="topbar">
      <span id="tb-avatar-slot" style="display:flex;flex:0 0 auto"></span>
      <div class="info">
        <div class="name" id="tb-name">—</div>
        <div class="sub" id="tb-sub">ID —</div>
        <div class="elorow"><span id="tb-level-slot" style="display:flex"></span><span class="elo" id="tb-elo">0 ELO</span></div>
      </div>
      <div class="actions">
        <button class="icon-btn" id="tb-bell"><span class="icon-bell" id="icon-bell"></span></button>
        <span class="badge" id="tb-notif-badge">0</span>
        <span id="tb-balance-f" style="display:none">0</span>
      </div>
    </header>
    <section class="screen" id="screen-profile"></section>
    <nav class="bottom-nav" id="bottom-nav">
      <button class="nav-item active" data-nav="home"><span class="nav-circle" id="ni-home"></span><span class="nav-text">Главная</span></button>
      <button class="nav-item" data-nav="rating"><span class="nav-circle" id="ni-rating"></span><span class="nav-text">Рейтинг</span></button>
      <button class="nav-item" data-nav="dm"><span class="nav-circle" id="ni-dm"></span><span class="nav-text">Чаты</span></button>
      <button class="nav-item" data-nav="shop"><span class="nav-circle" id="ni-shop"></span><span class="nav-text">Магазин</span></button>
      <button class="nav-item" data-nav="profile"><span class="nav-circle" id="ni-profile"></span><span class="nav-text">Профиль</span></button>
      <button class="nav-item" data-nav="more"><span class="nav-circle" id="ni-more"></span><span class="nav-text">Ещё</span></button>
    </nav>
  </div>
  <div class="toast" id="toast"></div>
</body>
</html>
`;

const dom = new JSDOM(html, {
  url: 'https://t.me/flarefaceit/app?debug=1',
  pretendToBeVisual: true,
  runScripts: 'dangerously',
  resources: 'usable'
});

dom.window.location.href = 'https://t.me/flarefaceit/app?debug=1';

// Замокаем localStorage
Object.defineProperty(dom.window, 'localStorage', {
  get: function() {
    return {
      getItem: function() { return null; },
      setItem: function() {},
      removeItem: function() {},
      clear: function() {}
    };
  },
  configurable: true
});
dom.window.localStorage = dom.window.localStorage;

// Замокаем fetch — возвращаем тестовую историю матчей
function mockFetch(url, opts) {
  return Promise.resolve({
    status: 200,
    json: function() {
      if (url.indexOf('/api/me/history') >= 0) {
        return { ok: true, items: [
          { finished_at: Math.floor(Date.now()/1000) - 15*86400, map: 'Dust2', elo_delta: -10, elo_after: 1400 },
          { finished_at: Math.floor(Date.now()/1000) - 14*86400, map: 'Mirage', elo_delta: -5, elo_after: 1395 },
          { finished_at: Math.floor(Date.now()/1000) - 13*86400, map: 'Vertigo', elo_delta: +20, elo_after: 1415 },
          { finished_at: Math.floor(Date.now()/1000) - 12*86400, map: 'Inferno', elo_delta: +15, elo_after: 1430 },
          { finished_at: Math.floor(Date.now()/1000) - 11*86400, map: 'Dust2', elo_delta: -25, elo_after: 1405 },
          { finished_at: Math.floor(Date.now()/1000) - 10*86400, map: 'Mirage', elo_delta: -15, elo_after: 1390 },
          { finished_at: Math.floor(Date.now()/1000) - 9*86400, map: 'Vertigo', elo_delta: -20, elo_after: 1370 },
          { finished_at: Math.floor(Date.now()/1000) - 8*86400, map: 'Inferno', elo_delta: -10, elo_after: 1360 },
          { finished_at: Math.floor(Date.now()/1000) - 7*86400, map: 'Dust2', elo_delta: +30, elo_after: 1390 },
          { finished_at: Math.floor(Date.now()/1000) - 6*86400, map: 'Mirage', elo_delta: -5, elo_after: 1385 },
          { finished_at: Math.floor(Date.now()/1000) - 5*86400, map: 'Vertigo', elo_delta: -10, elo_after: 1375 },
          { finished_at: Math.floor(Date.now()/1000) - 4*86400, map: 'Inferno', elo_delta: -8, elo_after: 1367 },
          { finished_at: Math.floor(Date.now()/1000) - 3*86400, map: 'Dust2', elo_delta: +12, elo_after: 1379 },
          { finished_at: Math.floor(Date.now()/1000) - 2*86400, map: 'Mirage', elo_delta: -6, elo_after: 1373 },
          { finished_at: Math.floor(Date.now()/1000) - 1*86400, map: 'Vertigo', elo_delta: -4, elo_after: 1369 },
        ] };
      }
      if (url.indexOf('/api/me') >= 0) {
        return { ok: true, user: {
          nick: 'xeroox', short_id: '4023', telegram_id: '377382', elo: 1369, level: 10,
          playHours: 90, playDays: null, peakElo: 1430, kd: 1.42, wins: 128, matches: 210,
          statsCalibrated: 10, avatar: '', banner: 'neon', equipped_deco: '', equipped_frame_color: 'orange', equipped_bg: '',
          map_stats: [], is_banned: false
        }, active_ban: null, active_mute: null, active_cheat: null, role: 'player', my_match: null, notif_count: 0, search_count: 0 };
      }
      return { ok: false, error: 'unknown' };
    }
  });
}
dom.window.fetch = mockFetch;
global.fetch = mockFetch;

// Предотвращаем DOMContentLoaded, чтобы init() не вызывался и не падал
dom.window.addEventListener('DOMContentLoaded', function(e) {
  e.stopImmediatePropagation();
}, true);

// Загружаем icons.js (нужен для icon() в app.js)
const iconsCode = fs.readFileSync(path.join(__dirname, 'icons.js'), 'utf8');
dom.window.eval(iconsCode);

// Загружаем app.js
let appCode = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
appCode += '\nwindow.__test_state = state; window.__test_SR = SCREEN_RENDERERS; window.state = state;';
dom.window.eval(appCode);

// Загружаем patch.js
const patchCode = fs.readFileSync(path.join(__dirname, 'patch.js'), 'utf8');
dom.window.eval(patchCode);

// Вызываем отрисовку профиля
setTimeout(function() {
  try {
    const SR = dom.window.__test_SR;
    const st = dom.window.__test_state;
    console.log('SCREEN_RENDERERS доступен:', !!SR);
    console.log('state.user:', st ? JSON.stringify(st.user) : 'нет');
    const root = dom.window.document.getElementById('screen-profile');
    console.log('screen-profile элемент:', root ? 'найден, class=' + root.className : 'НЕТ');
    if (SR && SR.profile) {
      SR.profile();
    } else {
      console.log('SCREEN_RENDERERS.profile не найден');
    }
    // Установить state для patch.js
    dom.window.state = st;
  } catch(e) {
    console.log('Ошибка при вызове SCREEN_RENDERERS.profile:', e.message);
  }
}, 2000);

// Ждем асинхронных операций и проверяем результат
setTimeout(function() {
  try {
    const profileRoot = dom.window.document.getElementById('screen-profile');
    console.log('\n=== ПРОВЕРКА РЕЗУЛЬТАТА ===');
    console.log('Детей в профиле:', profileRoot ? profileRoot.children.length : 'нет');

    // Ищем панель «Пиковый ELO»
    const sheets = profileRoot.querySelectorAll('.glass');
    console.log('Всего .glass панелей:', sheets.length);
    for (let i = 0; i < sheets.length; i++) {
      const h = sheets[i].children[0];
      const txt = h ? h.textContent.trim() : '(нет заголовка)';
      console.log('  Панель ' + i + ': заголовок = "' + txt + '"');
    }

    // Прямой поиск SVG в панели «Пиковый ELO»
    let peakSheet = null;
    const allSheets = profileRoot.querySelectorAll('.glass');
    for (let i = 0; i < allSheets.length; i++) {
      const h = allSheets[i].children[0];
      if (h && h.textContent.trim() === 'Пиковый ELO') {
        console.log('Найдена панель «Пиковый ELO» (индекс ' + i + ')');
        const svg = allSheets[i].querySelector('svg');
        console.log('SVG график:', svg ? 'ЕСТЬ' : 'НЕТ');
        if (svg) {
          console.log('  viewBox:', svg.getAttribute('viewBox'));
          console.log('  детей SVG:', svg.children.length);
          const circles = svg.querySelectorAll('circle');
          console.log('  Количество точек:', circles.length);
          const peaks = svg.querySelectorAll('text');
          console.log('  Подписи:', Array.from(peaks).map(t => t.textContent));
        }

        const scale = allSheets[i].querySelector('[style*="repeating-linear-gradient"]') || allSheets[i].querySelector('div[style*="repeating-linear-gradient"]');
        console.log('Полоска шкалы:', scale ? 'ЕСТЬ' : 'НЕТ');

        const lossNote = Array.from(allSheets[i].querySelectorAll('div')).find(d => d.textContent && d.textContent.indexOf('Падение началось') >= 0);
        console.log('Строка падения:', lossNote ? lossNote.textContent : 'НЕТ');
        break;
      }
    }

    // Проверка debug-плашки
    const debugBox = dom.window.document.getElementById('patch-debug-box');
    console.log('Debug плашка:', debugBox ? 'ЕСТЬ (видна=' + debugBox.style.display + ')' : 'НЕТ');
    if (debugBox) {
      console.log('Debug содержимое:', debugBox.textContent);
    }

    // Проверка Время на Flare
    console.log('\n=== ВРЕМЯ НА FLARE ===');
    let timeSheet = null;
    for (let i = 0; i < allSheets.length; i++) {
      const h = allSheets[i].children[0];
      if (h && h.textContent.trim() === 'Время на Flare') {
        timeSheet = allSheets[i];
        break;
      }
    }
    if (timeSheet) {
      const embers = timeSheet.querySelectorAll('.ember');
      console.log('Капли скрыто:', Array.from(embers).filter(e => e.style.display === 'none').length, 'из', embers.length);
      const diamonds = timeSheet.querySelectorAll('[style*="rotate(45deg]') || [];
      console.log('Ромбы:', diamonds.length);
      const scaleDiv = timeSheet.querySelector('#patch-time-scale');
      console.log('Шкала времени:', scaleDiv ? 'ЕСТЬ' : 'НЕТ');
    } else {
      console.log('Панель «Время на Flare» не найдена');
    }

    console.log('\n=== ПИКОВЫЙ K/D ===');
    let kdSheet = null;
    for (let i = 0; i < allSheets.length; i++) {
      const h = allSheets[i].children[0];
      if (h && h.textContent.trim() === 'Пиковый K/D') {
        kdSheet = allSheets[i];
        break;
      }
    }
    if (kdSheet) {
      const kdEmbers = kdSheet.querySelectorAll('.ember');
      console.log('Капли K/D скрыто:', Array.from(kdEmbers).filter(e => e.style.display === 'none').length, 'из', kdEmbers.length);
      const kdScale = kdSheet.querySelector('#patch-kd-scale');
      console.log('Шкала K/D:', kdScale ? 'ЕСТЬ' : 'НЕТ');
    } else {
      console.log('Панель «Пиковый K/D» не найдена');
    }

    console.log('\n=== ТЕСТ ЗАВЕРШЕН ===');
  } catch(e) {
    console.log('Ошибка проверки:', e.message);
  }
}, 3000);
