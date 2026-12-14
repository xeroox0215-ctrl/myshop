// Обход страницы-предупреждения ngrok для API-запросов
const _nativeFetch = window.fetch.bind(window);
window.fetch = function (input, init) {
    const opts = init ? { ...init } : {};
    const headers = new Headers(opts.headers || {});
    headers.set('ngrok-skip-browser-warning', '1');
    opts.headers = headers;
    return _nativeFetch(input, opts);
};

const tg = window.Telegram?.WebApp;

function safeTg(fn) {
    try { fn(); } catch (e) { console.warn('Telegram WebApp недоступен:', e); }
}

safeTg(() => { tg.expand(); tg.setHeaderColor?.('#050c1c'); tg.setBackgroundColor?.('#050c1c'); });

/* Сплэш не держим 3 секунды: показываем, пока грузится первый экран, и сразу убираем. */
let splashHidden = false;
function hideSplash() {
    if (splashHidden) return;
    splashHidden = true;
    const splash = document.getElementById('splash-screen');
    const container = document.getElementById('app-container');
    if (splash) splash.classList.add('hidden');
    if (container) container.classList.add('visible');
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(hideSplash, 300));
} else {
    setTimeout(hideSplash, 300);
}
setTimeout(hideSplash, 2500); /* страховка, если что-то подвисло */

const API_BASE = (location.protocol === 'http:' || location.protocol === 'https:')
    ? location.origin
    : "http://localhost:8371";
const ADMIN_ID = 1494459013;
const ADMIN_USERNAME = 'xeroox9';

const tgUser = tg?.initDataUnsafe?.user;
const socket = io(API_BASE, { transports: ['websocket', 'polling'] });

let currentUser = tgUser || { id: 123456789, first_name: "Гость", username: "guest", photo_url: "" };
const isAdmin = (currentUser.id === ADMIN_ID);

let orders = [];
let tickets = {};
let archivedTickets = {};
let notifyView = 'active';
let promoCodes = JSON.parse(localStorage.getItem('promoCodes')) || [];
if (!Array.isArray(promoCodes)) promoCodes = [];
// новогодний промокод с баннера: 15% на все товары, 25 активаций
if (!promoCodes.some(p => String(p && p.code).toUpperCase() === 'WINTERS')) {
    promoCodes.push({ code: 'WINTERS', uses: 25, discount: 15 });
    localStorage.setItem('promoCodes', JSON.stringify(promoCodes));
}
let currentTicketId = null;
let currentProduct = {};
let userDiscount = parseInt(localStorage.getItem('userDiscount')) || 0;
let userPromoCode = localStorage.getItem('userPromo') || '';
let renderedMessageIds = new Set();
let ticketPollTimer = null;
let notifyPollTimer = null;
let adminPollTimer = null;
let lastOrderCode = '';

// ------------------------------------------------------------------ утилиты
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function haptic(type) {
    safeTg(() => tg.HapticFeedback?.impactOccurred(type || 'light'));
}

let toastTimer = null;
function showToast(text) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 2600);
}

/* HTTP-запрос к серверу — работает даже если сокет отвалился */
async function api(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout || 25000);
    try {
        const headers = {};
        if (options.body) headers['Content-Type'] = 'application/json';
        // Подпись Telegram: сервер берёт user_id только из неё.
        const initData = tg?.initData || '';
        if (initData) headers['X-Telegram-Init-Data'] = initData;
        const res = await fetch(API_BASE + path, {
            method: options.method || 'GET',
            headers,
            body: options.body ? JSON.stringify(options.body) : undefined,
            signal: controller.signal
        });
        if (!res.ok) {
            const err = new Error('HTTP ' + res.status);
            err.status = res.status;
            throw err;
        }
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

/* ------------------------------------------------------------ очередь и кэш (переживаем перезапуск Render) */
function readJSON(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return value ?? fallback;
    } catch (e) {
        return fallback;
    }
}

function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* переполнение — не критично */ }
}

function getOutbox() {
    const box = readJSON('outbox', null);
    return {
        orders: Array.isArray(box?.orders) ? box.orders : [],
        msgs: Array.isArray(box?.msgs) ? box.msgs : []
    };
}
function saveOutbox(box) { writeJSON('outbox', box); }

function queueOrder(order) {
    const box = getOutbox();
    if (!box.orders.some(o => String(o.txCode) === String(order.txCode))) box.orders.push(order);
    saveOutbox(box);
}

function queueTicketText(ticketId, payload, localId) {
    const box = getOutbox();
    box.msgs.push({ ticketId: String(ticketId), payload: payload, localId: localId || null });
    saveOutbox(box);
}

let flushingOutbox = false;
async function flushOutbox() {
    if (flushingOutbox) return;
    const box = getOutbox();
    if (!box.orders.length && !box.msgs.length) return;
    flushingOutbox = true;
    try {
        for (const order of [...box.orders]) {
            try {
                await api('/api/orders', { method: 'POST', body: order, timeout: 12000 });
                const fresh = getOutbox();
                fresh.orders = fresh.orders.filter(o => String(o.txCode) !== String(order.txCode));
                saveOutbox(fresh);
            } catch (e) { break; }
        }
        for (const item of [...getOutbox().msgs]) {
            try {
                const res = await api(`/api/tickets/${item.ticketId}/messages`, {
                    method: 'POST',
                    body: { ...item.payload, msg_id: item.localId || item.payload.msg_id },
                    timeout: 12000
                });
                const fresh = getOutbox();
                fresh.msgs = fresh.msgs.filter(m => !(String(m.ticketId) === String(item.ticketId) && m.payload.text === item.payload.text));
                saveOutbox(fresh);
                if (String(currentTicketId) === String(item.ticketId)) {
                    if (item.localId) dropPending(item.localId);
                    if (res?.message) mergeServerMessage(res.message);
                    loadTicketHistory();
                }
            } catch (e) { break; }
        }
    } finally {
        flushingOutbox = false;
    }
}
setInterval(flushOutbox, 5000);
/* вернулись в мини-апп / появилась сеть — сразу досылаем заказы, не ждём 5 секунд */
document.addEventListener('visibilitychange', () => { if (!document.hidden) flushOutbox(); });
window.addEventListener('online', () => flushOutbox());
window.addEventListener('focus', () => flushOutbox());
/* Render засыпает через 15 минут простоя, и первый заказ тогда не доходит.
   Пока мини-апп открыт — раз в 4 минуты трогаем сервер, чтобы он не спал. */
setInterval(() => { fetch(API_BASE + '/').catch(() => {}); }, 4 * 60 * 1000);

/* копия данных админки на телефоне: если Render перезапустится — вернём на сервер */
function cacheOrders() {
    if (!isAdmin || !orders.length) return;
    const cache = readJSON('adminOrdersCache', {});
    orders.forEach(o => { if (o && o.txCode) cache[String(o.txCode)] = o; });
    writeJSON('adminOrdersCache', cache);
}

function cacheTickets() {
    if (!isAdmin) return;
    const cache = readJSON('adminTicketsCache', {});
    Object.values(tickets).forEach(t => {
        if (t && t.ticket_id) cache[t.ticket_id] = { ...(cache[t.ticket_id] || {}), ...t };
    });
    writeJSON('adminTicketsCache', cache);
}

/* кэш сообщений тикета — на устройстве любого пользователя,
   чтобы диалог вернулся на сервер после перезапуска Render */
function cacheTicketMessages(ticketId, messages) {
    if (!ticketId || !Array.isArray(messages) || !messages.length) return;
    const cache = readJSON('ticketMsgCache', {});
    const entry = cache[ticketId] || { ticket_id: String(ticketId), messages: [] };
    const byId = new Map();
    (entry.messages || []).forEach(m => { if (m && m.id) byId.set(String(m.id), m); });
    messages.forEach(m => { if (m && m.id && String(m.text || '').trim()) byId.set(String(m.id), m); });
    const merged = [...byId.values()]
        .sort((a, b) => (a.ts || 0) - (b.ts || 0))
        .slice(-300);
    cache[ticketId] = {
        ticket_id: String(ticketId),
        user_id: currentUser.id,
        user_name: currentUser.first_name,
        messages: merged
    };
    writeJSON('ticketMsgCache', cache);
}

async function restoreServerState() {
    const ticketsPayload = {};
    const addTicket = (t) => {
        if (!t || !t.ticket_id) return;
        ticketsPayload[t.ticket_id] = { ...(ticketsPayload[t.ticket_id] || {}), ...t };
    };
    Object.values(getStoredTickets()).forEach(addTicket);
    Object.values(readJSON('adminTicketsCache', {})).forEach(addTicket);
    Object.entries(readJSON('ticketMsgCache', {})).forEach(([id, entry]) => {
        addTicket({ ...entry, ticket_id: id, messages: entry.messages || [] });
    });

    const ordersCache = isAdmin ? Object.values(readJSON('adminOrdersCache', {})) : [];
    if (!ordersCache.length && !Object.keys(ticketsPayload).length) return;
    try {
        await api('/api/restore', {
            method: 'POST',
            body: { orders: ordersCache, tickets: ticketsPayload },
            timeout: 20000
        });
    } catch (e) {
        console.warn('Восстановить состояние не удалось', e);
    }
}

/* обновляет статус заказа в «Моих заказах» (localStorage), возвращает true если что-то поменялось */
function syncMyOrderStatus(order) {
    if (!order || !order.txCode) return false;
    const localOrders = JSON.parse(localStorage.getItem('myOrders')) || [];
    const idx = localOrders.findIndex(o => String(o.txCode) === String(order.txCode));
    if (idx === -1 || localOrders[idx].status === order.status) return false;
    localOrders[idx].status = order.status;
    localStorage.setItem('myOrders', JSON.stringify(localOrders));
    renderProfileOrders();
    return true;
}

/* Живые плашки: сервер бота и админ на связи. Статус берём с сервера. */
async function refreshPresence() {
    const botPill = document.getElementById('bot-status');
    const botText = document.getElementById('bot-status-text');
    const playOnline = document.getElementById('play-online');

    try {
        const data = await api('/api/presence', {
            method: 'POST',
            timeout: 12000,
            body: { user_id: currentUser.id, admin: isAdmin }
        });
        const botOn = !!data.bot;
        const online = Number(data.online || 0);
        botPill?.classList.toggle('is-off', !botOn);
        if (botText) botText.textContent = botOn ? String(online) : '—';
        if (playOnline) playOnline.textContent = botOn ? String(online) : '—';
    } catch (e) {
        botPill?.classList.add('is-off');
        if (botText) botText.textContent = '—';
        if (playOnline) playOnline.textContent = '—';
    }
}

document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshPresence(); });

/* админ держит сокет живым, чтобы плашка «админ онлайн» не гасла */
setInterval(() => { if (isAdmin && socket.connected) socket.emit('ping_admin'); }, 45000);

/* Заказ и его статус обновляются сами: раз в 10 секунд и при каждом возврате в апп.
   Если сокет отвалился (Render уснул) — HTTP-опрос всё равно покажет новый статус. */
async function refreshMyOrders() {
    if (document.hidden) return;
    try {
        const data = await api('/api/orders', { timeout: 12000 });
        if (!Array.isArray(data)) return;

        const local = JSON.parse(localStorage.getItem('myOrders')) || [];
        const byCode = new Map();
        data.forEach(o => { if (o && o.txCode) byCode.set(String(o.txCode), o); });
        let changed = false;

        local.forEach(o => {
            const srv = byCode.get(String(o.txCode));
            if (!srv || !srv.status || srv.status === o.status) return;
            o.status = srv.status;
            changed = true;
            showToast(`Заказ ${o.txCode}: ${o.status}`);
            haptic('light');
            setNotifyDot(true);
        });

        // заказ, который ушёл на сервер, но не сохранился в памяти телефона
        data.forEach(srv => {
            if (!srv || !srv.txCode || srv.userId == null) return;
            if (String(srv.userId) !== String(currentUser.id)) return;
            if (local.some(o => String(o.txCode) === String(srv.txCode))) return;
            local.unshift({ ...srv });
            changed = true;
        });

        if (changed) {
            localStorage.setItem('myOrders', JSON.stringify(local));
            renderProfileOrders();
        }
    } catch (e) { /* сервер просыпается — попробуем на следующем круге */ }
}

setInterval(refreshMyOrders, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshMyOrders(); });

function setNotifyDot(show) {
    const dot = document.getElementById('notify-dot');
    if (!dot) return;
    dot.classList.toggle('visible', !!show);
}

function refreshNotifyDot() {
    const hasUnreadTickets = Object.values(tickets).some(t => (t.unread || 0) > 0 || t.unread_admin > 0);
    const hasNewOrders = isAdmin && orders.some(o => o.status === 'Ожидает проверки' && !o._seen);
    setNotifyDot(hasUnreadTickets || hasNewOrders);
}

// ------------------------------------------------------------------ сокеты
socket.on('connect', () => {
    if (isAdmin) {
        socket.emit('join_admin');
        socket.emit('ping_admin');
        loadAdminOrders();
        loadAdminTickets();
    }
    socket.emit('join_user', { user_id: currentUser.id });
    flushOutbox();
    refreshMyOrders();
    if (currentTicketId) {
        socket.emit('join', { ticket_id: currentTicketId, role: isAdmin ? 'admin' : 'user', user_id: currentUser.id });
    }
});

socket.on('receive_order', (data) => {
    if (!isAdmin || !data) return;
    const idx = orders.findIndex(o => String(o.txCode) === String(data.txCode));
    if (idx === -1) orders.unshift({ ...data, _seen: false });
    else orders[idx] = { ...orders[idx], ...data };
    renderAdminOrders();
    refreshNotifyDot();
});

socket.on('all_orders', (data) => {
    if (!isAdmin || !Array.isArray(data)) return;
    orders = data.map(o => ({ ...o, _seen: true }));
    renderAdminOrders();
    refreshNotifyDot();
});

socket.on('order_status_updated', (order) => {
    if (!order) return;
    if (isAdmin) {
        const idx = orders.findIndex(o => String(o.txCode) === String(order.txCode));
        if (idx !== -1) orders[idx] = { ...orders[idx], ...order, _seen: true };
        else orders.unshift({ ...order, _seen: true });
        renderAdminOrders();
    }
    // админ часто и есть покупатель: статус нужен и в «Моих заказах»
    if (syncMyOrderStatus(order)) {
        setNotifyDot(true);
        showToast(`Статус заказа ${order.txCode}: ${order.status}`);
    }
});

socket.on('new_ticket', (ticket) => {
    if (!isAdmin || !ticket) return;
    tickets[ticket.ticket_id] = ticket;
    renderNotificationsList();
    setNotifyDot(true);
});

socket.on('ticket_update', (ticket) => {
    if (!isAdmin || !ticket) return;
    const prev = tickets[ticket.ticket_id] || {};
    tickets[ticket.ticket_id] = { ...prev, ...ticket };
    renderNotificationsList();
    if (String(currentTicketId) !== String(ticket.ticket_id) && (ticket.unread_admin || 0) > 0) {
        setNotifyDot(true);
    }
});

socket.on('ticket_archived', (ticket) => {
    if (!isAdmin || !ticket || !ticket.ticket_id) return;
    archivedTickets[ticket.ticket_id] = { ...ticket, archived: true };
    delete tickets[ticket.ticket_id];
    renderNotificationsList();
    refreshNotifyDot();
});

socket.on('ticket_deleted', (data) => {
    const id = String((data && (data.ticket_id || data.id)) || '');
    if (!id) return;
    const wasOpen = String(currentTicketId) === id;
    removeTicketEverywhere(id);
    if (wasOpen) {
        stopTicketPolling();
        currentTicketId = null;
        closeModal('ticket-modal');
        showToast('Тикет удалён');
    }
});

socket.on('all_tickets', (data) => {
    if (!isAdmin || !Array.isArray(data)) return;
    data.forEach(t => { tickets[t.ticket_id] = { ...(tickets[t.ticket_id] || {}), ...t }; });
    renderNotificationsList();
    refreshNotifyDot();
});

socket.on('ticket_update_user', (ticket) => {
    if (isAdmin || !ticket) return;
    const stored = getStoredTickets();
    const entry = stored[ticket.ticket_id] || { id: ticket.ticket_id, status: 'Открыт', unread: 0 };
    if (String(currentTicketId) !== String(ticket.ticket_id)) entry.unread = (entry.unread || 0) + 1;
    stored[ticket.ticket_id] = entry;
    saveStoredTickets(stored);
    tickets = stored;
    if (String(currentTicketId) !== String(ticket.ticket_id)) setNotifyDot(true);
});

socket.on('receive_ticket_msg', (data) => {
    if (!data) return;
    const incomingId = String(data.ticket_id);
    if (String(currentTicketId) === incomingId) {
        // merge, а не просто показать: сообщение попадает в серверную историю
        // и не исчезает, когда убираем временный пузырь
        mergeServerMessage(data);
        return;
    }
    if (isAdmin) {
        if (data.from === 'Пользователь') setNotifyDot(true);
    } else if (data.from === 'Админ') {
        const stored = getStoredTickets();
        const entry = stored[incomingId] || { id: incomingId, status: 'Открыт', unread: 0 };
        entry.unread = (entry.unread || 0) + 1;
        stored[incomingId] = entry;
        saveStoredTickets(stored);
        tickets = stored;
        setNotifyDot(true);
    }
});

socket.on('ticket_history', (messages) => {
    renderTicketHistory(messages);
});

socket.on('connect_error', () => console.warn('Socket недоступен, работаем через HTTP'));

// ------------------------------------------------------------------ инициализация
document.addEventListener('DOMContentLoaded', () => {
    safeTg(() => tg.ready());
    document.getElementById('user-name').innerText = currentUser.first_name;
    document.getElementById('user-tag').innerText = currentUser.username ? '@' + currentUser.username : '';
    document.getElementById('profile-page-name').innerText = currentUser.first_name;
    document.getElementById('profile-page-id').innerText = `ID: ${currentUser.id}`;

    if (currentUser.photo_url) {
        const av = document.getElementById('user-avatar');
        av.style.backgroundImage = `url(${currentUser.photo_url})`;
        av.innerHTML = '';
        const pav = document.getElementById('profile-page-avatar');
        pav.style.backgroundImage = `url(${currentUser.photo_url})`;
        pav.innerHTML = '';
    }

    document.getElementById('btn-admin-main').style.display = isAdmin ? 'flex' : 'none';

    renderProfileOrders();
    applyDiscountToPrices();
    startCarousel();
    initSnow();
    initFlare();
    if (LANG !== 'ru') applyLanguage();

    renderNews();
    refreshMyOrders();
    refreshPresence();
    setInterval(refreshPresence, 25000);
    const deepTab = new URLSearchParams(location.search).get('tab');
    if (deepTab === 'support') openSupportModal();

    if (isAdmin) socket.emit('join_admin');
    restoreServerState().then(() => {
        if (isAdmin) {
            loadAdminOrders();
            loadAdminTickets();
        }
    });
});

// ------------------------------------------------------------------ навигация и модалки
function switchTab(tabName, btnElement) {
    if (tabName === 'profile') { refreshMyOrders(); if (typeof applyProfileBg === 'function') applyProfileBg(); }
    if (tabName === 'shop') { if (typeof renderShopDecors === 'function') renderShopDecors(); }
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.getElementById('tab-' + tabName).classList.add('active');
    document.querySelectorAll('.nav-item').forEach(btn => btn.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');
}

// ------------------------------------------------------------------ темы оформления
const THEMES = ['flare', 'winter'];
const THEME_HEAD = { flare: '#0b0b0d', winter: '#0a1018' };

function applyTheme(name, remember) {
    const theme = THEMES.includes(name) ? name : 'flare';
    const root = document.documentElement;
    if (theme === 'flare') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);

    const head = THEME_HEAD[theme];
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', head);
    safeTg(() => { tg.setHeaderColor?.(head); tg.setBackgroundColor?.(head); });

    document.querySelectorAll('.theme-card').forEach(card => {
        card.classList.toggle('active', card.dataset.themeName === theme);
    });

    if (remember) {
        try { localStorage.setItem('shopTheme', theme); } catch (e) { /* приватный режим */ }
    }
    return theme;
}

function setTheme(name) {
    const theme = applyTheme(name, true);
    haptic('light');
    showToast(theme === 'winter' ? 'Тема: Тёмная зима' : 'Тема: Чёрно-оранжевая');
}

// сохранённая тема включается сразу, до отрисовки магазина
applyTheme(localStorage.getItem('shopTheme') || 'flare', false);

function openModal(id) {
    document.querySelectorAll('.modal-overlay').forEach(m => {
        if (m.id !== id) m.classList.remove('active');
    });
    const el = document.getElementById(id);
    if (el) el.classList.add('active');
}

function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
    if (id === 'ticket-modal') stopTicketPolling();
    if (id === 'notify-modal') stopNotifyPolling();
    if (id === 'admin-modal') stopAdminPolling();
}

function toggleFaq(element) {
    const item = element.classList.contains('faq-item') ? element : element.closest('.faq-item');
    if (item) item.classList.toggle('active');
}
function exitDaily() {
    switchTab('home', document.querySelector('.nav-item'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openSupportModal() { openModal('support-modal'); }
function openMyTickets() {
    closeModal('support-modal');
    openModal('notify-modal');
    renderUserTickets();
}

function renderUserTickets() {
    const box = document.getElementById('user-tickets-list');
    if (!box) return;
    const stored = getStoredTickets();
    const list = Object.values(stored);
    if (!list.length) { box.innerHTML = '<p class="empty-hint">Заявок пока нет.</p>'; return; }
    box.innerHTML = list.map(t => `
        <button class="notify-item" onclick="openTicket('${t.id || t.ticket_id}')">
            <p class="notify-item-last">Заявка #${escapeHtml(String(t.id || t.ticket_id))}</p>
            <p class="notify-item-meta">Статус: ${escapeHtml(t.status || 'Открыт')} · нажми, чтобы открыть чат</p>
        </button>`).join('');
}
function openAboutModal() { openModal('about-modal'); }
function openRulesModal() { openModal('rules-modal'); }

// ------------------------------------------------------------------ карусель
let currentSlide = 0;
let carouselInterval;
let startX = 0;
let isDragging = false;
let carouselBound = false;

function startCarousel() {
    const track = document.getElementById('carousel-track');
    const dots = document.querySelectorAll('.dot');
    const container = document.getElementById('carousel');
    if (!track || !container) return;
    const totalSlides = track.children.length || 1;

    function updateCarousel() {
        track.style.transform = `translateX(-${currentSlide * 100}%)`;
        dots.forEach((dot, index) => dot.classList.toggle('active', index === currentSlide));
    }

    function next() {
        currentSlide = (currentSlide + 1) % totalSlides;
        updateCarousel();
    }

    function startAuto() {
        clearInterval(carouselInterval);
        carouselInterval = setInterval(next, 5000);
    }

    if (!carouselBound) {
        carouselBound = true;

        container.addEventListener('touchstart', (e) => {
            startX = e.touches[0].clientX;
            isDragging = true;
            clearInterval(carouselInterval);
        }, { passive: true });

        container.addEventListener('touchend', (e) => {
            if (!isDragging) return;
            isDragging = false;
            const diff = startX - e.changedTouches[0].clientX;
            if (diff > 40) currentSlide = (currentSlide + 1) % totalSlides;
            else if (diff < -40) currentSlide = (currentSlide - 1 + totalSlides) % totalSlides;
            updateCarousel();
            startAuto();
        });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) clearInterval(carouselInterval);
            else startAuto();
        });
    }

    updateCarousel();
    startAuto();
}

// ------------------------------------------------------------------ каталог товаров
const SHOP_PRODUCTS = {
    premium: {
        title: 'Flare Premium', tag: 'Премиум', price: 250,
        prices: '250⭐',
        desc: 'Премиум статус Flare на 30 дней: цвет обводки аватара на выбор и три анимированных украшения. Статус сохраняется на сервере и виден другим игрокам в матчах.',
        bullets: ['Цвет обводки на выбор', 'Три украшения аватара', '30 дней статуса на сервере']
    }
};

// ------------------------------------------------------------------ корзина
let cart = [];
try { cart = JSON.parse(localStorage.getItem('shopCart')) || []; } catch (e) { cart = []; }
cart = cart.filter(it => it && SHOP_PRODUCTS[it.id]);
let cartCheckout = false;

function cartCount() {
    return cart.reduce((n, it) => n + (it.qty || 1), 0);
}
function cartTotal() {
    return cart.reduce((sum, it) => {
        const product = SHOP_PRODUCTS[it.id];
        return sum + (product ? product.price * (it.qty || 1) : 0);
    }, 0);
}
function cartFinalTotal() {
    const total = cartTotal();
    return userDiscount > 0 ? Math.floor(total - total * (userDiscount / 100)) : total;
}
function saveCart() {
    localStorage.setItem('shopCart', JSON.stringify(cart));
    renderCartBar();
}
function addToCart(id) {
    const product = SHOP_PRODUCTS[id];
    if (!product) return;
    const found = cart.find(it => it.id === id);
    if (found) found.qty = (found.qty || 1) + 1;
    else cart.push({ id, qty: 1 });
    saveCart();
    haptic('light');
    showToast(`${product.title} в корзине`);
}
function removeFromCart(id) {
    const index = cart.findIndex(it => it.id === id);
    if (index === -1) return;
    if ((cart[index].qty || 1) > 1) cart[index].qty -= 1;
    else cart.splice(index, 1);
    saveCart();
    renderCart();
    if (!cart.length) closeModal('cart-modal');
}
function renderCartBar() {
    const bar = document.getElementById('cart-bar');
    if (!bar) return;
    const count = cartCount();
    bar.classList.toggle('visible', count > 0);
    const countEl = document.getElementById('cart-bar-count');
    if (countEl) countEl.innerText = count;
    const totalEl = document.getElementById('cart-bar-total');
    if (totalEl) totalEl.innerHTML = `${cartFinalTotal()}${starIcon()}`;
}
function openCart() {
    if (!cart.length) { showToast('Корзина пуста'); return; }
    renderCart();
    openModal('cart-modal');
}
function renderCart() {
    const list = document.getElementById('cart-list');
    if (!list) return;
    list.innerHTML = cart.map(it => {
        const product = SHOP_PRODUCTS[it.id];
        if (!product) return '';
        const qty = it.qty || 1;
        return `<div class="cart-item">
            <div class="cart-item-info">
                <span class="cart-item-title">${escapeHtml(product.title)}</span>
                <span class="cart-item-sub">${qty} × ${product.price}${starIcon()}</span>
            </div>
            <button class="cart-item-del" onclick="removeFromCart('${it.id}')" aria-label="Убрать">−</button>
        </div>`;
    }).join('');

    const totalEl = document.getElementById('cart-total');
    if (totalEl) {
        const base = cartTotal();
        const final = cartFinalTotal();
        totalEl.innerHTML = final < base
            ? `<span class="price-old">${base}${starIcon()}</span> ${final}${starIcon()}`
            : `${final}${starIcon()}`;
    }
    renderCartBar();
}
function checkoutCart() {
    if (!cart.length) return;
    const items = cart.map(it => {
        const product = SHOP_PRODUCTS[it.id];
        if (!product) return null;
        return {
            title: product.title,
            qty: it.qty || 1,
            prices: pricesFor(product.price, product.prices)
        };
    }).filter(Boolean);
    if (!items.length) return;
    const names = items.map(it => it.qty > 1 ? `${it.title} ×${it.qty}` : it.title);
    cartCheckout = true;
    closeModal('cart-modal');
    openBuyMenu(names.join(' + '), 0, '', items);
}

document.addEventListener('DOMContentLoaded', renderCartBar);

function updateBuyButtonLabel(btn, base) {
    if (!btn) return;
    const price = parseInt(base) || 0;
    const final = userDiscount > 0 ? Math.floor(price - price * (userDiscount / 100)) : price;
    btn.innerText = `Купить — ${final}⭐`;
}

function openProductModal(id) {
    const product = SHOP_PRODUCTS[id];
    if (!product) return;
    currentProduct = { name: product.title, price: product.price };
    document.getElementById('product-title').innerText = product.title;
    document.getElementById('product-tag').innerText = product.tag;
    document.getElementById('product-desc').innerText = product.desc;
    document.getElementById('product-features').innerHTML = product.bullets
        .map(b => `<li>${escapeHtml(b)}</li>`).join('');
    document.getElementById('product-price').innerText = product.prices;
    const buyBtn = document.getElementById('product-buy-btn');
    buyBtn.setAttribute('data-product', id);
    updateBuyButtonLabel(buyBtn, product.price);
    openModal('product-modal');
}

function buyCurrentProduct() {
    const id = document.getElementById('product-buy-btn').getAttribute('data-product');
    const product = SHOP_PRODUCTS[id];
    if (!product) return;
    openBuyMenu(product.title, product.price, product.prices, [
        { title: product.title, qty: 1, prices: pricesFor(product.price, product.prices) }
    ]);
}

// ------------------------------------------------------------------ покупка
const CURRENCIES = {
    UAH: { symbol: 'грн', word: 'грн', btn: 'Купить за грн' },
    RUB: { symbol: '₽', word: 'рубли', btn: 'Купить за рубли' },
    STARS: { symbol: '⭐', word: 'звёзды', btn: 'Купить за звёзды' }
};
let buyCurrency = 'STARS';
let buyState = { name: '', items: [] };
let lastOrderData = null;

function money(value) {
    return String(Math.round(Number(value) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/* цены в трёх валютах: берём из строки товара ('100⭐ · 100₽ · 65 грн') */
function pricesFor(stars, line) {
    const base = parseInt(stars) || 0;
    const text = String(line || '');
    const rub = text.match(/(\d+)\s*₽/);
    const uah = text.match(/(\d+)\s*грн/i);
    return {
        STARS: base,
        RUB: rub ? parseInt(rub[1]) : base,
        UAH: uah ? parseInt(uah[1]) : Math.round(base * 0.65)
    };
}

function discountedAmount(amount) {
    const base = Math.round(Number(amount) || 0);
    return userDiscount > 0 ? Math.floor(base - base * (userDiscount / 100)) : base;
}

function buyTotals() {
    const totals = { STARS: 0, RUB: 0, UAH: 0 };
    (buyState.items || []).forEach(it => {
        const qty = it.qty || 1;
        const prices = it.prices || {};
        totals.STARS += (prices.STARS || 0) * qty;
        totals.RUB += (prices.RUB || 0) * qty;
        totals.UAH += (prices.UAH || 0) * qty;
    });
    return totals;
}

/* openBuyMenu('Реклама 24ч', 50) или openBuyMenu(название, 0, '', items) */
function openBuyMenu(name, price, pricesLine, items) {
    const unit = pricesFor(price, pricesLine);
    const list = (items && items.length) ? items : [{ title: name, qty: 1, prices: unit }];
    buyState = {
        name: name,
        items: list.map(it => ({
            title: it.title || name,
            qty: it.qty || 1,
            prices: it.prices || unit
        }))
    };
    buyCurrency = 'STARS';
    currentProduct = { name, price };
    document.getElementById('buy-title').innerText = name;

    const totals = buyTotals();
    ['UAH', 'RUB', 'STARS'].forEach(cur => {
        const btn = document.getElementById('buy-cur-' + cur.toLowerCase());
        if (!btn) return;
        const amount = discountedAmount(totals[cur]);
        btn.setAttribute('data-amount', amount);
        btn.innerHTML = `${CURRENCIES[cur].btn} — ${money(amount)} <b>${CURRENCIES[cur].symbol}</b>`;
    });

    const priceEl = document.getElementById('buy-price');
    if (priceEl) {
        priceEl.innerHTML = userDiscount > 0
            ? `Скидка ${userDiscount}% уже учтена в цене`
            : 'Цена фиксируется в момент создания заказа';
    }

    const promoEl = document.getElementById('buy-promo');
    if (promoEl) {
        promoEl.innerText = userPromoCode
            ? `Промокод ${userPromoCode}: скидка ${userDiscount}%`
            : 'Промокод не активирован';
    }
    openModal('buy-modal');
}

function chooseCurrency(currency) {
    if (!CURRENCIES[currency]) return;
    buyCurrency = currency;
    const amount = discountedAmount(buyTotals()[currency]);
    const meta = CURRENCIES[currency];
    const textEl = document.getElementById('confirm-text');
    if (textEl) {
        textEl.innerHTML = `Товар: <b>${escapeHtml(buyState.name)}</b><br>` +
            `К оплате: <b>${money(amount)} ${meta.symbol}</b>` +
            `<span class="confirm-note">После подтверждения создадим заказ и админ пришлёт реквизиты для оплаты в ${meta.word}.</span>`;
    }
    haptic('light');
    closeModal('buy-modal');
    openModal('confirm-modal');
}

function showConfirmModal() { closeModal('buy-modal'); openModal('confirm-modal'); }

function makeTxCode() {
    let taken = [];
    try { taken = (JSON.parse(localStorage.getItem('myOrders')) || []).map(o => String(o.txCode)); } catch (e) { taken = []; }
    for (let i = 0; i < 40; i++) {
        const candidate = 'XRS-' + String(Math.floor(1000 + Math.random() * 9000));
        if (!taken.includes(candidate)) return candidate;
    }
    return 'XRS-' + String(Date.now()).slice(-4);
}

function receiptUrl(order) {
    if (!order || !order.txCode) return '';
    const query = new URLSearchParams({
        name: order.userName || '',
        username: order.username || '',
        item: order.item || '',
        price: order.price ?? 0,
        base: order.basePrice ?? order.price ?? 0,
        discount: order.discount || 0,
        promo: order.promo || '',
        currency: order.currency || 'STARS',
        status: order.status || 'Ожидает проверки',
        date: order.date || '',
        items: JSON.stringify(order.items || [])
    });
    return `${API_BASE}/api/orders/${encodeURIComponent(order.txCode)}/receipt.png?${query.toString()}`;
}

function openOrderReceipt() {
    const url = receiptUrl(lastOrderData);
    if (!url) { showToast('Чек ещё не готов'); return; }
    safeTg(() => {
        if (tg.openLink) tg.openLink(url);
        else window.open(url, '_blank');
    });
}

async function confirmOrder() {
    document.querySelectorAll('.modal-overlay').forEach(modal => modal.classList.remove('active'));

    const totals = buyTotals();
    const basePrice = totals[buyCurrency] || 0;
    const discount = userDiscount;
    const finalPrice = discountedAmount(basePrice);
    const promoCode = userPromoCode;
    const items = (buyState.items || []).map(it => ({
        title: it.title,
        qty: it.qty || 1,
        price: (it.prices || {})[buyCurrency] || 0
    }));

    if (userDiscount > 0) {
        userDiscount = 0;
        localStorage.removeItem('userDiscount');
    }
    if (userPromoCode) {
        userPromoCode = '';
        localStorage.removeItem('userPromo');
    }
    const promoStatus = document.getElementById('promo-status');
    if (promoStatus) { promoStatus.style.display = 'none'; promoStatus.innerText = ''; }
    applyDiscountToPrices();

    if (cartCheckout) {
        cartCheckout = false;
        cart = [];
        saveCart();
    }

    const txCode = makeTxCode();
    const newOrder = {
        id: Date.now(),
        userName: currentUser.first_name,
        username: currentUser.username || '',
        userId: currentUser.id,
        item: buyState.name,
        price: finalPrice,
        basePrice: basePrice,
        currency: buyCurrency,
        currencyWord: CURRENCIES[buyCurrency].word,
        priceLabel: `${money(finalPrice)} ${CURRENCIES[buyCurrency].symbol}`,
        items: items,
        promo: promoCode || null,
        discount: promoCode ? discount : 0,
        status: 'Ожидает проверки',
        date: new Date().toLocaleString('ru-RU'),
        txCode: txCode
    };

    const localOrders = JSON.parse(localStorage.getItem('myOrders')) || [];
    localOrders.unshift(newOrder);
    localStorage.setItem('myOrders', JSON.stringify(localOrders));
    renderProfileOrders();

    showOrderSuccess(txCode, newOrder);
    haptic('medium');

    try {
        await api('/api/orders', { method: 'POST', body: newOrder });
    } catch (e) {
        console.warn('Заказ не ушёл на сервер, повтор позже', e);
        socket.emit('new_order', newOrder);
        queueOrder(newOrder);
        showToast('Заказ сохранён, досылаем на сервер');
    }
}

function showOrderSuccess(code, order) {
    lastOrderCode = code;
    lastOrderData = order || null;
    document.getElementById('success-code').innerText = code;
    const btn = document.getElementById('copy-code-btn');
    if (btn) btn.innerText = 'Скопировать код';

    const img = document.getElementById('receipt-img');
    if (img) {
        if (order) {
            img.src = receiptUrl(order);
            img.style.display = 'block';
        } else {
            img.removeAttribute('src');
            img.style.display = 'none';
        }
    }
    openModal('success-modal');
}

function copyOrderCode() {
    const code = lastOrderCode || document.getElementById('success-code').innerText;
    const done = () => {
        const btn = document.getElementById('copy-code-btn');
        if (btn) btn.innerText = 'Скопировано';
        showToast('Код скопирован');
        haptic('light');
    };
    if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(code).then(done).catch(() => fallbackCopy(code, done));
    } else {
        fallbackCopy(code, done);
    }
}

function fallbackCopy(text, done) {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); done(); } catch (e) { showToast('Код: ' + text); }
    document.body.removeChild(area);
}

function openAdminDM() {
    const text = encodeURIComponent(`Оплатил заказ ${lastOrderCode}`);
    const url = `https://t.me/${ADMIN_USERNAME}?text=${text}`;
    safeTg(() => {
        if (tg.openTelegramLink) tg.openTelegramLink(url);
        else window.open(url, '_blank');
    });
}

function statusClass(status) {
    if (status === 'Оплачено') return 'status-paid';
    if (status === 'Отказано') return 'status-rejected';
    return 'status-pending';
}

function renderProfileOrders() {
    const container = document.getElementById('profile-orders-list');
    if (!container) return;
    const localOrders = JSON.parse(localStorage.getItem('myOrders')) || [];
    container.innerHTML = '';

    if (localOrders.length === 0) {
        container.innerHTML = '<p class="empty-hint">Заказов нет.</p>';
        return;
    }

    localOrders.forEach(o => {
        const row = document.createElement('div');
        row.className = 'order-row';
        row.innerHTML = `
            <div class="order-row-top">
                <span class="order-item">${escapeHtml(o.item)}</span>
                <span class="status-badge ${statusClass(o.status)}">${escapeHtml(o.status)}</span>
            </div>
            <span class="order-code">Код: ${escapeHtml(o.txCode || 'N/A')}</span>
            <span class="order-date">${escapeHtml(o.date || '')}</span>`;
        container.appendChild(row);
    });
}

// ------------------------------------------------------------------ админка
function openAdminPanel() {
    document.querySelectorAll('.modal-overlay').forEach(modal => modal.classList.remove('active'));
    orders.forEach(o => { o._seen = true; });
    refreshNotifyDot();
    renderAdminOrders();
    openModal('admin-modal');
    loadAdminOrders();
    startAdminPolling();
}

async function loadAdminOrders() {
    try {
        const data = await api('/api/orders');
        if (!Array.isArray(data)) return;
        orders = data.map(o => ({ ...o, _seen: true }));
        renderAdminOrders();
        refreshNotifyDot();
    } catch (e) { /* сервер просыпается */ }
}

function startAdminPolling() {
    stopAdminPolling();
    adminPollTimer = setInterval(loadAdminOrders, 2500);
}
function stopAdminPolling() {
    clearInterval(adminPollTimer);
    adminPollTimer = null;
}

function orderCard(o, withActions) {
    const code = escapeHtml(o.txCode || '');
    const actions = withActions ? `
        <div class="admin-order-actions">
            <button class="admin-btn admin-btn-approve" onclick="updateOrderStatus('${code}', 'Оплачено')">Одобрено (Оплачено)</button>
            <button class="admin-btn admin-btn-reject" onclick="updateOrderStatus('${code}', 'Отказано')">Отказано</button>
        </div>` : '';
    return `
        <div class="admin-order">
            <div class="admin-order-top">
                <span class="order-item">${escapeHtml(o.item)}</span>
                <span class="status-badge ${statusClass(o.status)}">${escapeHtml(o.status)}</span>
            </div>
            <p class="admin-order-meta">Клиент: ${escapeHtml(o.userName)} · ${escapeHtml(o.date || '')}</p>
            <p class="order-code">Код: ${code || 'N/A'}</p>
            ${actions}
        </div>`;
}

function renderAdminOrders() {
    const container = document.getElementById('admin-orders-list');
    if (!container) return;

    const groups = [
        { status: 'Ожидает проверки', title: 'Ожидают проверки', actions: true },
        { status: 'Оплачено', title: 'Одобрено (оплачено)', actions: false },
        { status: 'Отказано', title: 'Отказано', actions: false }
    ];

    container.innerHTML = groups.map(g => {
        const list = orders.filter(o => o.status === g.status);
        const body = list.length
            ? list.map(o => orderCard(o, g.actions)).join('')
            : '<p class="empty-hint">Пусто.</p>';
        return `
            <section class="admin-orders-group">
                <h4 class="admin-orders-group-title">${g.title}
                    <span class="admin-count">${list.length}</span>
                </h4>
                ${body}
            </section>`;
    }).join('');
    cacheOrders();
}

async function updateOrderStatus(txCode, status) {
    const idx = orders.findIndex(o => String(o.txCode) === String(txCode));
    if (idx !== -1) {
        orders[idx].status = status;
        renderAdminOrders();
    }
    // сразу показываем новый статус и в профиле покупателя
    syncMyOrderStatus({ txCode, status });
    haptic('light');
    socket.emit('update_order_status', { txCode: txCode, status: status });
    try {
        await api('/api/orders/status', { method: 'POST', body: { txCode, status } });
        showToast('Статус обновлён: ' + status);
    } catch (e) {
        showToast('Не удалось обновить статус, попробуйте ещё раз');
    }
    renderProfileOrders();
}

// ------------------------------------------------------------------ новости и промокоды
const NEWS_EMPTY = 'Новостей пока нет.';

function renderNews() {
    const el = document.getElementById('news-text');
    if (!el) return;
    const saved = localStorage.getItem('newsText');
    el.innerText = saved ? saved : NEWS_EMPTY;
}

function createNews() {
    const text = document.getElementById('admin-news-text').value;
    if (!text.trim()) { showToast('Напишите текст'); return; }
    localStorage.setItem('newsText', text.trim());
    const newsEl = document.getElementById('news-text');
    if (newsEl) newsEl.innerText = text.trim();
    document.getElementById('admin-news-text').value = '';
    closeModal('admin-modal');
    showToast('Новость опубликована');
}

function deleteLastNews() {
    if (!localStorage.getItem('newsText')) { showToast('Новостей нет'); return; }
    localStorage.setItem('newsText', '');
    renderNews();
    closeModal('admin-modal');
    showToast('Последняя новость удалена');
}

function createPromoCode() {
    const nameInput = document.getElementById('admin-promo-name');
    const usesInput = document.getElementById('admin-promo-uses');
    const discInput = document.getElementById('admin-promo-discount');
    const name = nameInput.value.toUpperCase().trim();
    const uses = parseInt(usesInput.value);
    const disc = parseInt(discInput.value);
    if (!name || isNaN(uses) || isNaN(disc)) { showToast('Заполните все поля'); return; }
    promoCodes.push({ code: name, uses: uses, discount: disc });
    localStorage.setItem('promoCodes', JSON.stringify(promoCodes));
    showToast(`Промокод ${name} создан`);
    nameInput.value = ''; usesInput.value = ''; discInput.value = '';
}

function starIcon() {
    return '<i class="ico-star"></i>';
}

function applyPromo() {
    const input = document.getElementById('promo-input').value.toUpperCase().trim();
    const statusText = document.getElementById('promo-status');
    if (!input) return;
    const promoIndex = promoCodes.findIndex(p => p.code === input);
    if (promoIndex === -1) { showToast('Такого промокода нет'); return; }

    const promo = promoCodes[promoIndex];
    if (promo.uses <= 0) { showToast('Промокод закончился'); return; }

    userDiscount = promo.discount;
    userPromoCode = promo.code;
    localStorage.setItem('userDiscount', userDiscount);
    localStorage.setItem('userPromo', userPromoCode);
    promoCodes[promoIndex].uses -= 1;
    localStorage.setItem('promoCodes', JSON.stringify(promoCodes));
    statusText.style.display = 'block';
    statusText.innerText = `Промокод активирован. Скидка ${promo.discount}%.`;
    document.getElementById('promo-input').value = '';
    applyDiscountToPrices();
}

function applyDiscountToPrices() {
    document.querySelectorAll('[data-base]').forEach(item => {
        const basePrice = parseInt(item.getAttribute('data-base'));
        const priceVal = item.querySelector('.price-val');
        if (!basePrice || !priceVal) return;
        if (!userDiscount) {
            priceVal.innerHTML = `${basePrice}${starIcon()}`;
            return;
        }
        const newPrice = Math.floor(basePrice - (basePrice * (userDiscount / 100)));
        priceVal.innerHTML = `<span class="price-old">${basePrice}${starIcon()}</span> ${newPrice}${starIcon()}` +
            (item.closest('.is-ads-row')
                ? `<br><span class="price-discount">Скидка ${userDiscount}%</span>`
                : '');
    });

    const buyBtn = document.getElementById('product-buy-btn');
    const productId = buyBtn?.getAttribute('data-product');
    if (buyBtn && productId && SHOP_PRODUCTS[productId]) {
        updateBuyButtonLabel(buyBtn, SHOP_PRODUCTS[productId].price);
    }
    renderCartBar();
}

// ------------------------------------------------------------------ тикеты
function getStoredTickets() {
    try {
        return JSON.parse(localStorage.getItem('tickets')) || {};
    } catch (e) {
        return {};
    }
}
function saveStoredTickets(data) {
    localStorage.setItem('tickets', JSON.stringify(data));
}

async function createTicket() {
    const text = document.getElementById('support-message').value.trim();
    if (!text) { showToast('Напишите текст'); return; }

    const ticketId = String(Date.now());
    const payload = {
        text: text,
        from: 'Пользователь',
        user_name: currentUser.first_name,
        user_id: currentUser.id
    };

    const stored = getStoredTickets();
    stored[ticketId] = { id: ticketId, status: 'Открыт', unread: 0, last: text };
    saveStoredTickets(stored);
    tickets = stored;

    document.getElementById('support-message').value = '';
    document.getElementById('notify-dot')?.classList.add('visible');

    // сначала открываем чат и рисуем текст, потом отправляем на сервер
    closeModal('support-modal');
    await openTicket(ticketId);
    sendTicketText(ticketId, payload);
}

function updateNotifyTabs() {
    const tabs = document.getElementById('notify-tabs');
    if (!tabs) return;
    tabs.style.display = isAdmin ? 'flex' : 'none';
    const activeTab = document.getElementById('notify-tab-active');
    const archiveTab = document.getElementById('notify-tab-archive');
    if (activeTab) activeTab.classList.toggle('active', notifyView === 'active');
    if (archiveTab) {
        archiveTab.classList.toggle('active', notifyView === 'archive');
        const count = Object.keys(archivedTickets).length;
        archiveTab.textContent = count ? `Архив (${count})` : 'Архив';
    }
}

function switchNotifyView(view) {
    notifyView = view === 'archive' ? 'archive' : 'active';
    haptic('light');
    renderNotificationsList();
    if (isAdmin) loadAdminTickets();
}

function renderNotificationsList() {
    if (!isAdmin) return;
    const container = document.getElementById('notifications-list');
    if (!container) return;

    const inArchive = notifyView === 'archive';
    const list = Object.values(inArchive ? archivedTickets : tickets)
        .filter(t => t && t.ticket_id)
        .sort((a, b) => (b.created || 0) - (a.created || 0));

    container.innerHTML = list.length
        ? ''
        : `<p class="empty-hint">${inArchive ? 'Архив пуст.' : 'Пусто.'}</p>`;
    list.forEach(t => {
        const row = document.createElement('div');
        row.className = 'notify-item';
        row.onclick = () => openTicket(t.ticket_id);
        row.innerHTML = `
            <div class="notify-item-top">
                <span class="notify-item-title">Тикет #${escapeHtml(String(t.ticket_id).slice(-4))}${inArchive ? ' <span class="archive-pill">архив</span>' : ''}</span>
                ${t.unread_admin ? `<span class="unread-pill">${t.unread_admin}</span>` : ''}
            </div>
            <p class="notify-item-meta">От: ${escapeHtml(t.user_name || 'Гость')}</p>
            <p class="notify-item-last">${escapeHtml(t.last_text || '')}</p>`;
        container.appendChild(row);
    });
    updateNotifyTabs();
    cacheTickets();
}

function openNotificationsModal() {
    const container = document.getElementById('notifications-list');
    container.innerHTML = '<p class="empty-hint">Загрузка...</p>';
    if (!isAdmin && typeof renderUserNotifs === 'function') {
        renderUserNotifs((typeof profile !== 'undefined' && profile.notifs) || []);
    }
    openModal('notify-modal');
    setNotifyDot(false);
    if (typeof window.flareNotifyOpened === 'function') window.flareNotifyOpened();

    if (isAdmin) {
        notifyView = 'active';
        renderNotificationsList();
        updateNotifyTabs();
        loadAdminTickets();
        startNotifyPolling();
        return;
    }
    updateNotifyTabs();

    const stored = getStoredTickets();
    tickets = stored;
    const list = Object.values(stored);
    container.innerHTML = list.length ? '' : '<p class="empty-hint">Обращений пока нет.</p>';
    list.sort((a, b) => String(b.id).localeCompare(String(a.id)));
    list.forEach(t => {
        const row = document.createElement('div');
        row.className = 'notify-item';
        row.onclick = () => openTicket(t.id);
        row.innerHTML = `
            <div class="notify-item-top">
                <span class="notify-item-title">Тикет #${escapeHtml(String(t.id).slice(-4))}</span>
                ${t.unread ? '<span class="unread-pill">1</span>' : ''}
            </div>
            <p class="notify-item-last">${escapeHtml(t.last || '')}</p>`;
        container.appendChild(row);
    });
}

async function loadAdminTickets() {
    try {
        const data = await api('/api/tickets');
        if (!Array.isArray(data)) return;
        data.forEach(t => {
            if (!t || !t.ticket_id) return;
            if (t.archived) {
                archivedTickets[t.ticket_id] = { ...(archivedTickets[t.ticket_id] || {}), ...t };
                delete tickets[t.ticket_id];
            } else {
                tickets[t.ticket_id] = { ...(tickets[t.ticket_id] || {}), ...t };
                delete archivedTickets[t.ticket_id];
            }
        });
        renderNotificationsList();
        refreshNotifyDot();
    } catch (e) {
        const container = document.getElementById('notifications-list');
        if (!Object.keys(tickets).length && container) {
            container.innerHTML = '<p class="empty-hint">Сервер просыпается, подождите 30 секунд.</p>';
        }
    }
}

function startNotifyPolling() {
    stopNotifyPolling();
    notifyPollTimer = setInterval(loadAdminTickets, 1500);
}
function stopNotifyPolling() {
    clearInterval(notifyPollTimer);
    notifyPollTimer = null;
}

async function openTicket(id) {
    currentTicketId = String(id);
    document.getElementById('ticket-title').innerText = `Тикет #${currentTicketId.slice(-4)}`;
    document.getElementById('ticket-chat-box').innerHTML = '';
    renderedMessageIds = new Set();
    lastServerMessages = [];
    lastHistorySignature = '';
    pendingMsgs = pendingMsgs.filter(m => String(m.ticketId) !== String(currentTicketId));

    socket.emit('join', {
        ticket_id: currentTicketId,
        role: isAdmin ? 'admin' : 'user',
        user_id: currentUser.id
    });

    if (isAdmin) {
        if (tickets[currentTicketId]) tickets[currentTicketId].unread_admin = 0;
        renderNotificationsList();
    } else {
        const stored = getStoredTickets();
        if (stored[currentTicketId]) stored[currentTicketId].unread = 0;
        saveStoredTickets(stored);
        tickets = stored;
    }
    refreshNotifyDot();

    document.getElementById('btn-admin-delete-ticket').style.display = isAdmin ? 'block' : 'none';
    document.getElementById('btn-user-close-ticket').style.display = isAdmin ? 'none' : 'block';
    closeModal('notify-modal');
    openModal('ticket-modal');

    // локальный кэш показываем сразу: даже если сервер просыпается,
    // игрок видит свой текст, а не пустой чат
    const cached = readJSON('ticketMsgCache', {})[currentTicketId];
    if (cached && Array.isArray(cached.messages) && cached.messages.length) {
        renderTicketView(cached.messages);
    }

    await loadTicketHistory();
    startTicketPolling();
}

async function loadTicketHistory() {
    if (!currentTicketId || document.hidden) return;
    try {
        const data = await api(`/api/tickets/${currentTicketId}`);
        renderTicketHistory(data?.messages || []);
    } catch (e) {
        const box = document.getElementById('ticket-chat-box');
        if (box && !box.children.length) {
            box.innerHTML = '<p class="empty-hint">Загрузка сообщений…</p>';
        }
    }
}

function startTicketPolling() {
    stopTicketPolling();
    ticketPollTimer = setInterval(loadTicketHistory, 900);
}
function stopTicketPolling() {
    clearInterval(ticketPollTimer);
    ticketPollTimer = null;
}

/* --- состояние чата: серверная история + ещё не отправленные сообщения --- */
let lastServerMessages = [];
let lastHistorySignature = '';
let pendingMsgs = [];

function renderTicketView(serverMessages) {
    const box = document.getElementById('ticket-chat-box');
    if (!box) return;

    if (Array.isArray(serverMessages)) {
        lastServerMessages = serverMessages.filter(m => m && String(m.text || '').trim());
        lastHistorySignature = lastServerMessages.map(m => String(m.id)).join('|');
    }

    box.innerHTML = '';
    renderedMessageIds = new Set();
    lastServerMessages.forEach(m => renderSingleMessage(m));

    // сообщения, которые ещё летят на сервер, не теряем при обновлении истории
    pendingMsgs
        .filter(m => String(m.ticketId) === String(currentTicketId))
        .forEach(m => {
            const bubble = renderSingleMessage({ id: m.localId, from: m.from, text: m.text });
            if (bubble) bubble.classList.add('chat-bubble-pending');
        });

    box.scrollTop = box.scrollHeight;
    if (currentTicketId) cacheTicketMessages(String(currentTicketId), lastServerMessages);
}

function renderTicketHistory(messages) {
    const list = (messages || []).filter(m => m && String(m.text || '').trim());
    const signature = list.map(m => String(m.id)).join('|');
    if (signature === lastHistorySignature) return;
    renderTicketView(list);
}

function mergeServerMessage(message) {
    if (!message || !message.id) return;
    if (!lastServerMessages.some(m => String(m.id) === String(message.id))) {
        lastServerMessages = [...lastServerMessages, message]
            .sort((a, b) => (a.ts || 0) - (b.ts || 0));
    }
    lastHistorySignature = lastServerMessages.map(m => String(m.id)).join('|');
    renderSingleMessage(message);
    if (currentTicketId) cacheTicketMessages(String(currentTicketId), lastServerMessages);
}

function dropPending(localId) {
    pendingMsgs = pendingMsgs.filter(m => m.localId !== localId);
    // пузырь не удаляем: сервер вернёт сообщение с тем же id, а если история
    // ещё не пришла — текст останется на экране вместо пустого чата
    const bubble = document.querySelector(`#ticket-chat-box [data-msg-id="${localId}"]`);
    if (bubble) bubble.classList.remove('chat-bubble-pending');
}

function renderSingleMessage(data) {
    if (!data) return;
    if (data.id && renderedMessageIds.has(data.id)) return;
    if (data.id) renderedMessageIds.add(data.id);

    const box = document.getElementById('ticket-chat-box');
    if (!box) return;

    const isAdm = data.from === 'Админ';
    const isAi = data.from === 'ИИ';
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble ' + (isAdm ? 'chat-bubble-admin' : isAi ? 'chat-bubble-ai' : 'chat-bubble-user');

    const author = document.createElement('span');
    author.className = 'chat-author';
    author.textContent = isAdm ? 'Админ' : isAi ? tr('ИИ-помощник', 'AI assistant', 'ИИ-көмекші') : 'Пользователь';

    const text = document.createElement('p');
    text.className = 'chat-text';
    text.textContent = data.text;

    bubble.appendChild(author);
    bubble.appendChild(text);
    if (data.pending) bubble.classList.add('chat-bubble-pending');
    box.appendChild(bubble);
    box.scrollTop = box.scrollHeight;
    if (data.id) bubble.dataset.msgId = String(data.id);
    return bubble;
}

/* отправка текста в тикет с очередью повторов */
async function sendTicketText(ticketId, payload) {
    const localId = 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    pendingMsgs.push({ localId, ticketId: String(ticketId), text: payload.text, from: payload.from });
    if (String(currentTicketId) === String(ticketId)) renderTicketView();

    // сначала пробуем сокет — доставка мгновенная, без ожидания HTTP-ответа Render
    if (socket.connected) {
        const ok = await new Promise((resolve) => {
            let done = false;
            const timer = setTimeout(() => { if (!done) { done = true; resolve(false); } }, 3500);
            socket.emit('send_ticket_msg', { ticket_id: String(ticketId), ...payload, msg_id: localId }, (res) => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                resolve(!!(res && res.ok));
            });
        });
        if (ok) {
            dropPending(localId);
            if (String(currentTicketId) === String(ticketId)) loadTicketHistory();
            return;
        }
    }

    try {
        const res = await api(`/api/tickets/${ticketId}/messages`, {
            method: 'POST',
            body: { ...payload, msg_id: localId },
            timeout: 12000
        });
        dropPending(localId);
        if (res?.message) mergeServerMessage(res.message);
    } catch (e) {
        queueTicketText(ticketId, payload, localId);
        showToast('Сервер просыпается — сообщение уйдёт само');
    }
}

function sendTicketMsg() {
    const input = document.getElementById('ticket-chat-input');
    const text = input.value.trim();
    if (!text || !currentTicketId) return;

    const payload = {
        text: text,
        from: isAdmin ? 'Админ' : 'Пользователь',
        user_name: currentUser.first_name,
        user_id: currentUser.id
    };
    input.value = '';
    haptic('light');
    sendTicketText(currentTicketId, payload);
}

/* ---------------------------------------------- ИИ-поддержка в чате */
const AI_QUESTIONS = {
    buy: {
        ru: 'Как купить товар?',
        en: 'How do I buy a product?',
        kk: 'Тауарды қалай сатып алуға болады?'
    },
    pay: {
        ru: 'Как оплатить заказ?',
        en: 'How do I pay for an order?',
        kk: 'Тапсырысты қалай төлеуге болады?'
    },
    order: {
        ru: 'Где мой заказ и когда будет выдача?',
        en: 'Where is my order and when will it be delivered?',
        kk: 'Менің тапсырысым қайда және қашан беріледі?'
    },
    terms: {
        ru: 'Какие сроки выдачи и есть ли гарантия?',
        en: 'What are the delivery times and is there a warranty?',
        kk: 'Беру мерзімі қандай және кепілдік бар ма?'
    }
};

const AI_LOCAL = {
    buy: {
        ru: 'Открой «Магазин», выбери товар и нажми «Купить». Корзина соберёт всё, потом нажми «Оформить» и выбери способ оплаты. Заказ создастся сразу.',
        en: 'Open Shop, pick a product and tap Buy. Then open the cart, tap Checkout and pick a payment method. The order is created at once.'
    },
    pay: {
        ru: 'Оплата звёздами Telegram или переводом. После оплаты пришли чек в этот чат — админ проверит и нажмёт «Оплачено».',
        en: 'Pay with Telegram Stars or a transfer. After payment send the receipt to this chat; the admin checks it and marks it as paid.'
    },
    order: {
        ru: 'Статус заказа виден в «Профиль» → «Мои заказы». Если статус «Ожидает проверки» — админ ещё проверяет оплату.',
        en: 'Order status is in Profile → My orders. If it says pending, the admin is still checking the payment.'
    },
    terms: {
        ru: 'Выдача вручную, обычно 5–30 минут. Премиум включается сразу после подтверждения оплаты и приходит уведомлением в бот.',
        en: 'Delivery is manual, usually 5–30 minutes. Premium turns on right after payment is confirmed and you get a bot notification.'
    }
};

function ensureTicket(firstText) {
    if (currentTicketId) return String(currentTicketId);
    const ticketId = String(Date.now());
    const stored = getStoredTickets();
    stored[ticketId] = { id: ticketId, status: 'Открыт', unread: 0, last: firstText };
    saveStoredTickets(stored);
    tickets = stored;
    openTicket(ticketId);
    return ticketId;
}

function showAiTyping(on) {
    const box = document.getElementById('ticket-chat-box');
    if (!box) return;
    let el = document.getElementById('ai-typing');
    if (on) {
        if (el) return;
        el = document.createElement('div');
        el.id = 'ai-typing';
        el.className = 'chat-bubble chat-bubble-ai is-typing';
        const who = document.createElement('span');
        who.className = 'chat-author';
        who.textContent = tr('ИИ-помощник', 'AI assistant', 'ИИ-көмекші');
        const line = document.createElement('p');
        line.className = 'chat-text';
        line.textContent = tr('ИИ печатает…', 'AI is typing…', 'ИИ жазып жатыр…');
        el.appendChild(who);
        el.appendChild(line);
        box.appendChild(el);
        box.scrollTop = box.scrollHeight;
    } else if (el) {
        el.remove();
    }
}

async function askAi(key) {
    const q = AI_QUESTIONS[key] || AI_QUESTIONS.buy;
    const question = q[LANG] || q.ru;
    haptic('light');
    const ticketId = ensureTicket(question);
    // мгновенный ответ на устройстве, без ожидания сети
    const localAnswer = AI_LOCAL[key]?.[LANG] || AI_LOCAL[key]?.ru || '';
    const tempId = 'ai-local-' + Date.now();
    if (localAnswer) mergeServerMessage({ id: tempId, from: 'ИИ', text: localAnswer });
    try {
        const res = await api('/api/ai/support', {
            method: 'POST',
            body: {
                ticket_id: ticketId,
                question: question,
                user_name: currentUser.first_name,
                user_id: currentUser.id
            },
            timeout: 20000
        });
        // заменяем мгновенный пузырь серверным, чтобы не было дубля
        document.querySelector(`#ticket-chat-box [data-msg-id="${tempId}"]`)?.remove();
        renderedMessageIds.delete(tempId);
        lastServerMessages = lastServerMessages.filter(m => String(m.id) !== tempId);
        (res.messages || []).forEach(m => mergeServerMessage(m));
        if (res.answer && !(res.messages || []).length) {
            mergeServerMessage({ id: 'ai-' + Date.now(), from: 'ИИ', text: res.answer });
        }
    } catch (e) {
        showToast(e.status === 403
            ? tr('Доступ ограничен', 'Access restricted', 'Қолжетімділік шектелген')
            : tr('ИИ не отвечает — попробуйте позже', 'AI is unavailable — try later', 'ИИ жауап бермейді'));
    }
}

function openAiChat() {
    haptic('light');
    const id = ensureTicket(tr('Чат с ИИ-помощником', 'AI assistant chat', 'ИИ-көмекшімен чат'));
    closeModal('support-modal');
    if (String(currentTicketId) !== String(id)) openTicket(id);
}

async function callAdmin() {
    haptic('medium');
    const ticketId = ensureTicket(tr('Нужна помощь администратора', 'Need admin help', 'Әкімші көмегі керек'));
    try {
        const res = await api(`/api/tickets/${ticketId}/escalate`, {
            method: 'POST',
            body: { user_name: currentUser.first_name, user_id: currentUser.id },
            timeout: 20000
        });
        if (res.message) mergeServerMessage(res.message);
        showToast(tr('Админ уже получил вызов', 'Admin has been notified', 'Әкімшіге хабарланды'));
    } catch (e) {
        showToast(e.status === 403
            ? tr('Доступ ограничен', 'Access restricted', 'Қолжетімділік шектелген')
            : tr('Не удалось вызвать админа', 'Could not call admin', 'Әкімшіні шақыру мүмкін болмады'));
    }
}

async function userCloseTicket() {
    const ticketId = currentTicketId;
    socket.emit('close_ticket', { ticket_id: ticketId });
    try { await api(`/api/tickets/${ticketId}/close`, { method: 'POST' }); } catch (e) { /* не критично */ }
    showToast('Тикет закрыт');
    closeModal('ticket-modal');
}

async function helperCloseTicket() {
    const ticketId = currentTicketId;
    const reason = prompt('Причина закрытия заявки:') || '';
    const helperName = (currentUser && (currentUser.first_name || currentUser.username)) || 'Хелпер';
    try {
        await api(`/api/tickets/${ticketId}/close`, { method: 'POST', body: { reason, closed_by: helperName } });
        socket.emit('close_ticket', { ticket_id: ticketId });
        showToast('Заявка закрыта');
        closeModal('ticket-modal');
    } catch (e) { showToast('Не получилось закрыть'); }
}

/* убирает тикет со всех локальных кэшей, чтобы он не вернулся после перезагрузки */
function removeTicketEverywhere(ticketId) {
    const id = String(ticketId);
    delete tickets[id];
    delete archivedTickets[id];

    const stored = getStoredTickets();
    delete stored[id];
    saveStoredTickets(stored);

    ['adminTicketsCache', 'ticketMsgCache'].forEach(key => {
        const cache = readJSON(key, {});
        if (cache && cache[id]) {
            delete cache[id];
            writeJSON(key, cache);
        }
    });

    renderedMessageIds = new Set();
    renderNotificationsList();
    refreshNotifyDot();
}

async function adminDeleteTicket() {
    const ticketId = String(currentTicketId || '');
    if (!ticketId) return;
    haptic('medium');

    try {
        await api(`/api/tickets/${ticketId}/delete`, { method: 'POST', timeout: 15000 });
    } catch (e) {
        showToast('Не удалось удалить тикет — проверьте интернет');
        return;
    }

    stopTicketPolling();
    currentTicketId = null;
    removeTicketEverywhere(ticketId);
    closeModal('ticket-modal');
    showToast('Тикет удалён');
}

// ------------------------------------------------------------------ язык RU / EN
const I18N = {
    'Главная': 'Home',
    'Новости': 'News',
    'Реклама': 'Ads',
    'Магазин': 'Shop',
    'Промокод': 'Promo code',
    'Профиль': 'Profile',
    'Ещё': 'More',
    'Тема оформления': 'Theme',
    'Смена темы': 'Change theme',
    'Новогодняя': 'New Year',
    'Красно-чёрная': 'Red and black',
    'Синий лёд, снег и ёлка': 'Blue ice, snow and tree',
    'Живое алое свечение': 'Living scarlet glow',
    'Поддержка 24/7 · лёд и снег': 'Support 24/7 · ice & snow',
    'Наши Соц Сети': 'Our socials',
    'Зимняя акция': 'Winter sale',
    'Новый год скоро!': 'New Year is coming!',
    'Скидка 15% на все товары': '15% off everything',
    '25 активаций': '25 activations',
    'Поддержка 24/7': 'Support 24/7',
    'Ответим в чате': 'We reply in chat',
    'О нас': 'About us',
    'Кто мы и зачем': 'Who we are',
    'Правила': 'Rules',
    'Честно и прозрачно': 'Fair and clear',
    'Админ-Панель': 'Admin panel',
    'Заказы и тикеты': 'Orders and tickets',
    'Мы обновили магазин!': 'We updated the shop!',
    'Реклама в ТГК': 'Ads in the channel',
    'Реклама в Ютубе': 'Ads on YouTube',
    'Баннер в видео': 'Banner in video',
    'баннер в углу видео · доход с рекламы': 'corner banner in video · ad revenue',
    '24 часа': '24 hours',
    '48 часов': '48 hours',
    '72 часа': '72 hours',
    '7 дней': '7 days',
    'пост в канале': 'channel post',
    'закреп в канале': 'pinned post',
    'Купить': 'Buy',
    'Конфиги': 'Configs',
    'Киты для PvP': 'PvP kits',
    'Конфиг': 'Config',
    'Кит': 'Kit',
    'Оплата звёздами Telegram · выдача 5–30 минут': 'Pay with Telegram Stars · delivery 5–30 min',
    'Оформить': 'Checkout',
    'Корзина': 'Cart',
    'Введите промокод...': 'Enter promo code...',
    'Активировать': 'Activate',
    'Мои заказы': 'My orders',
    'Заказов нет.': 'No orders yet.',
    'Создать промокод': 'Create promo code',
    'Активаций': 'Uses',
    'Скидка (%)': 'Discount (%)',
    'Создать': 'Create',
    'Создать новость': 'Create news',
    'Текст новости...': 'News text...',
    'Опубликовать': 'Publish',
    'Заказы': 'Orders',
    'Закрыть': 'Close',
    'Уведомления': 'Notifications',
    'Чат': 'Chat',
    'Написать...': 'Message...',
    'Спасибо, закрыть': 'Thanks, close',
    'Удалить': 'Delete',
    'Свернуть': 'Minimize',
    'Покупка': 'Purchase',
    'Я оплатил': 'I paid',
    'Отмена': 'Cancel',
    'Подтверждение': 'Confirm',
    'Да, я уверен': 'Yes, I am sure',
    'Заказ отправлен': 'Order sent',
    'Остался один шаг — отправьте чек в личные сообщения.': 'One step left — send the receipt in DM.',
    'Код заказа': 'Order code',
    'Скопировать код': 'Copy code',
    'Написать @xeroox9': 'Message @xeroox9',
    'Готово': 'Done',
    'Товар': 'Item',
    'Цена': 'Price',
    'Опишите проблему ниже. После отправки зайдите в колокольчик.': 'Describe the issue below. After sending, open the bell icon.',
    'Ваш текст...': 'Your text...',
    'Отправить': 'Send',
    'Итого': 'Total',
    'Оформить заказ': 'Place order',
    'Ежедневная награда': 'Daily reward',
    '−5% · −8% · KillAura': '−5% · −8% · KillAura',
    'Забрать': 'Claim',
    'Промокоды забирайте в ежедневной награде — они начисляются автоматически, сразу на аккаунт. В разделе «Магазин» вы увидите, что скидка уже применена.': 'Collect promo codes in the daily reward — they are credited automatically to your account. In the Shop tab you will see the discount already applied.',
    'Первый день доступен сразу, каждый следующий — через 24 часа.': 'Day one is available right away, each next one — in 24 hours.'
};

/* быстрые кнопки ИИ-поддержки */
Object.assign(I18N, {
    'Как купить?': 'How to buy?',
    'Оплата': 'Payment',
    'Мой заказ': 'My order',
    'Сроки': 'Timing',
    'Позвать админа': 'Call admin',
    'ИИ-помощник': 'AI assistant',
    'ИИ печатает…': 'AI is typing…',
    'Новостей пока нет.': 'No news yet.',
    'Удалить последнюю новость': 'Delete latest news',
    'В главное меню': 'Back to menu',
    'Спросить ИИ-помощника': 'Ask the AI assistant'
});

/* Flare Faceit */
Object.assign(I18N, {
    'Играть': 'Play',
    'Лига': 'League',
    'Обычная': 'Normal',
    'Квалификация': 'Qualification',
    'Про Лига': 'Pro League',
    'Игроки': 'Players',
    'Рейтинг': 'Rating',
    'Уровень': 'Level',
    'Нажми, подтверди лигу — и мы начнём поиск матча.': 'Tap, confirm the league, and we start the match search.',
    'Калибровка': 'Calibration',
    'Язык': 'Language',
    'Аватар': 'Avatar',
    'Премиум статус': 'Premium status',
    'Flare Premium': 'Flare Premium',
    'Тема оформления': 'Theme',
    'Чёрно-оранжевая': 'Black and orange',
    'Тёмная зима': 'Dark winter',
    'Основная тема Flare': 'Main Flare theme',
    'Снег и зимняя ночь': 'Snow and winter night',
    'Смена темы': 'Change theme',
    'Мои заказы': 'My orders',
    'Официальный ТГК': 'Official channel',
    'Новости, ивенты, розыгрыши': 'News, events, giveaways',
    'Промокод WINTER': 'Promo code WINTER',
    'Скидка −10% на все товары': '10% off all items',
    'Новый год': 'New Year',
    'нажми, чтобы скопировать': 'tap to copy',
    'Поддержка 24/7': 'Support 24/7',
    'Ответим в чате, поможем с заказом': 'We reply in chat and help with your order',
    'Начать поиск?': 'Start search?',
    'Подтвердить': 'Confirm',
    'Поиск матча': 'Match search',
    'Матч найден': 'Match found',
    'Победа': 'Win',
    'Поражение': 'Loss',
    'Ищем игроков…': 'Searching for players…',
    'Сыграй 10 игр, чтобы получить рейтинг.': 'Play 10 games to get your rating.',
    'Анимированные аватары открываются с премиум статусом.': 'Animated avatars open with Premium.'
});

/* казахский: ключ — русский текст из разметки */
const I18N_KK = {
    'Главная': 'Басты бет',
    'Новости': 'Жаңалықтар',
    'Реклама': 'Жарнама',
    'Магазин': 'Дүкен',
    'Промокод': 'Промокод',
    'Профиль': 'Профиль',
    'Ещё': 'Тағы',
    'Тема оформления': 'Безендіру тақырыбы',
    'Смена темы': 'Тақырыпты ауыстыру',
    'Новогодняя': 'Жаңа жылдық',
    'Красно-чёрная': 'Қызыл-қара',
    'Синий лёд, снег и ёлка': 'Көк мұз, қар және шырша',
    'Живое алое свечение': 'Тірі алқызыл жарқырау',
    'Наши Соц Сети': 'Әлеуметтік желілер',
    'Зимняя акция': 'Қысқы акция',
    'Новый год скоро!': 'Жаңа жыл жақын!',
    'Скидка 15% на все товары': 'Барлық тауарларға 15% жеңілдік',
    '25 активаций': '25 активация',
    'Поддержка 24/7': 'Қолдау 24/7',
    'Ответим в чате': 'Чатта жауап береміз',
    'О нас': 'Біз туралы',
    'Кто мы и зачем': 'Біз кімбіз',
    'Правила': 'Ережелер',
    'Честно и прозрачно': 'Адал және ашық',
    'Админ-Панель': 'Әкімші панелі',
    'Заказы и тикеты': 'Тапсырыстар мен тикеттер',
    'Мы обновили магазин!': 'Біз дүкенді жаңарттық!',
    'Реклама в ТГК': 'ТГК-дағы жарнама',
    'Реклама в Ютубе': 'YouTube-дағы жарнама',
    'Баннер в видео': 'Видеодағы баннер',
    'баннер в углу видео · доход с рекламы': 'видео бұрышындағы баннер · жарнама табысы',
    '24 часа': '24 сағат',
    '48 часов': '48 сағат',
    '72 часа': '72 сағат',
    '7 дней': '7 күн',
    'пост в канале': 'каналдағы пост',
    'закреп в канале': 'каналдағы бекіту',
    'Купить': 'Сатып алу',
    'Конфиги': 'Конфигтер',
    'Киты для PvP': 'PvP киттері',
    'Конфиг': 'Конфиг',
    'Кит': 'Кит',
    'Оплата звёздами Telegram · выдача 5–30 минут': 'Telegram жұлдыздарымен төлем · беру 5–30 минут',
    'Оформить': 'Рәсімдеу',
    'Корзина': 'Себет',
    'Введите промокод...': 'Промокодты енгізіңіз...',
    'Активировать': 'Іске қосу',
    'Мои заказы': 'Менің тапсырыстарым',
    'Заказов нет.': 'Тапсырыс жоқ.',
    'Создать промокод': 'Промокод жасау',
    'Активаций': 'Активация',
    'Скидка (%)': 'Жеңілдік (%)',
    'Создать': 'Жасау',
    'Создать новость': 'Жаңалық жасау',
    'Текст новости...': 'Жаңалық мәтіні...',
    'Опубликовать': 'Жариялау',
    'Заказы': 'Тапсырыстар',
    'Закрыть': 'Жабу',
    'Уведомления': 'Хабарламалар',
    'Чат': 'Чат',
    'Написать...': 'Жазу...',
    'Спасибо, закрыть': 'Рақмет, жабу',
    'Удалить': 'Жою',
    'Свернуть': 'Жию',
    'Покупка': 'Сатып алу',
    'Я оплатил': 'Мен төледім',
    'Отмена': 'Болдырмау',
    'Подтверждение': 'Растау',
    'Да, я уверен': 'Иә, сенімдімін',
    'Заказ отправлен': 'Тапсырыс жіберілді',
    'Остался один шаг — отправьте чек в личные сообщения.': 'Бір қадам қалды — чекті жеке хабарламаға жіберіңіз.',
    'Код заказа': 'Тапсырыс коды',
    'Скопировать код': 'Кодты көшіру',
    'Написать @xeroox9': '@xeroox9-ға жазу',
    'Готово': 'Дайын',
    'Товар': 'Тауар',
    'Цена': 'Баға',
    'Опишите проблему ниже. После отправки зайдите в колокольчик.': 'Мәселені төменде сипаттаңыз. Жібергеннен кейін қоңырауға кіріңіз.',
    'Ваш текст...': 'Мәтініңіз...',
    'Отправить': 'Жіберу',
    'Итого': 'Барлығы',
    'Оформить заказ': 'Тапсырыс беру',
    'Ежедневная награда': 'Күнделікті сыйлық',
    '−5% · −8% · KillAura': '−5% · −8% · KillAura',
    'Забрать': 'Алу',
    'Промокоды забирайте в ежедневной награде — они начисляются автоматически, сразу на аккаунт. В разделе «Магазин» вы увидите, что скидка уже применена.': 'Промокодтарды күнделікті сыйлықтан алыңыз — олар аккаунтқа автоматты түрде қосылады. «Дүкен» бөлімінде жеңілдік қолданылғанын көресіз.',
    'Первый день доступен сразу, каждый следующий — через 24 часа.': 'Бірінші күн бірден қолжетімді, әрбір келесісі — 24 сағаттан кейін.',
    'Как купить?': 'Қалай сатып алу?',
    'Оплата': 'Төлем',
    'Мой заказ': 'Менің тапсырысым',
    'Сроки': 'Мерзімдер',
    'Позвать админа': 'Әкімшіні шақыру',
    'ИИ-помощник': 'ИИ-көмекші',
    'ИИ печатает…': 'ИИ жазып жатыр…',
    'Новостей пока нет.': 'Әзірге жаңалық жоқ.',
    'Удалить последнюю новость': 'Соңғы жаңалықты жою',
    'В главное меню': 'Басты мәзірге',
    'Спросить ИИ-помощника': 'ИИ-көмекшіден сұрау'
};

const LANGS = ['ru', 'en'];
let LANG = localStorage.getItem('appLang') || 'ru';
if (!LANGS.includes(LANG)) LANG = 'ru';

/* запоминаем исходный русский текст, чтобы язык можно было переключать сколько угодно раз */
const NODE_RU = new WeakMap();

function tr(ru, en, kk) {
    if (LANG === 'en') return en;
    if (LANG === 'kk') return kk || ru;
    return ru;
}

function pickText(ruText) {
    if (LANG === 'ru') return ruText;
    const map = LANG === 'en' ? I18N : I18N_KK;
    return map[ruText] || ruText;
}

function swapNodeText(node) {
    if (!NODE_RU.has(node)) NODE_RU.set(node, node.nodeValue);
    const raw = NODE_RU.get(node) || '';
    const text = raw.trim();
    if (!text) return;
    const hit = pickText(text);
    // при возврате на русский текст нужно вернуть на место, иначе он остаётся переведённым
    node.nodeValue = hit === text ? raw : raw.replace(text, hit);
}

function applyLanguage() {
    document.documentElement.lang = LANG;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            const tag = parent.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') return NodeFilter.FILTER_REJECT;
            if (parent.closest('[data-i18n-skip]')) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
        }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(swapNodeText);

    document.querySelectorAll('[placeholder]').forEach(el => {
        if (el.closest('[data-i18n-skip]')) return;
        if (!el.dataset.phRu) el.dataset.phRu = el.getAttribute('placeholder') || '';
        el.setAttribute('placeholder', pickText(el.dataset.phRu));
    });

    document.querySelectorAll('.lang-btn, .lang-big').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.lang === LANG);
    });
    if (typeof renderFlareUi === 'function') renderFlareUi();
}

function setLang(lang) {
    LANG = LANGS.includes(lang) ? lang : 'ru';
    localStorage.setItem('appLang', LANG);
    haptic('light');
    applyLanguage();
}

// ------------------------------------------------------------------ снег
function initSnow() {
    const canvas = document.getElementById('snow-canvas');
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = 0, height = 0, dpr = 1;
    let flakes = [];
    let rafId = null;

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 1.6);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // снег в стиле Minecraft: пиксельные снежинки, квадратики и редкие крупные хлопья
        const count = Math.max(18, Math.min(46, Math.round((width * height) / 16000)));
        flakes = Array.from({ length: count }, () => {
            const roll = Math.random();
            const kind = roll < 0.35 ? 'flake' : roll < 0.8 ? 'square' : 'dot';
            return {
                kind: kind,
                x: Math.random() * width,
                y: Math.random() * height,
                size: kind === 'flake' ? 5 : kind === 'dot' ? 3 : 2,
                vy: Math.random() * 0.5 + 0.25,
                vx: Math.random() * 0.3 - 0.15,
                alpha: Math.random() * 0.4 + 0.4,
                phase: Math.random() * Math.PI * 2
            };
        });
    }

    let t = 0;
    function frame() {
        t += 0.012;
        ctx.clearRect(0, 0, width, height);
        for (const f of flakes) {
            f.y += f.vy;
            f.x += f.vx + Math.sin(t + f.phase) * 0.3;
            if (f.y - 8 > height) { f.y = -8; f.x = Math.random() * width; }
            if (f.x < -10) f.x = width + 10;
            if (f.x > width + 10) f.x = -10;

            const px = Math.round(f.x), py = Math.round(f.y), s = f.size;
            ctx.globalAlpha = f.alpha;
            ctx.fillStyle = '#eaf6ff';

            if (f.kind === 'flake') {
                // пиксельная снежинка: центр + 4 луча
                ctx.fillRect(px, py, s, s);
                ctx.fillRect(px - s, py + s / 2, s, s);
                ctx.fillRect(px + s, py + s / 2, s, s);
                ctx.fillRect(px + s / 2, py - s, s, s);
                ctx.fillRect(px + s / 2, py + s, s, s);
            } else if (f.kind === 'square') {
                ctx.fillRect(px, py, s + 1, s + 1);
            } else {
                ctx.globalAlpha = f.alpha * 0.7;
                ctx.fillRect(px, py, s, s);
            }
        }
        ctx.globalAlpha = 1;
        rafId = requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
        cancelAnimationFrame(rafId);
        if (!document.hidden) frame();
    });
    frame();
}

