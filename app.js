const tg = window.Telegram.WebApp;

function safeTg(fn) {
    try { fn(); } catch (e) { console.warn('Telegram WebApp недоступен:', e); }
}

safeTg(() => { tg.expand(); tg.setHeaderColor?.('#060b1a'); tg.setBackgroundColor?.('#060b1a'); });

setTimeout(() => {
    const splash = document.getElementById('splash-screen');
    const container = document.getElementById('app-container');
    if (splash) splash.classList.add('hidden');
    if (container) container.classList.add('visible');
}, 1500);

const user = tg?.initDataUnsafe?.user;
const ADMIN_ID = 1494459013;
const socket = io("https://myshop-o4pl.onrender.com");

let currentUser = user || { id: 123456789, first_name: "Гость", username: "guest", photo_url: "" };
const isAdmin = (currentUser.id === ADMIN_ID);

let orders = [];
let tickets = {};                 // ticket_id -> summary (админ) / {id, status, unread} (игрок)
let promoCodes = JSON.parse(localStorage.getItem('promoCodes')) || [];
let currentTicketId = null;
let currentProduct = {};
let userDiscount = parseInt(localStorage.getItem('userDiscount')) || 0;
let renderedMessageIds = new Set();

// ------------------------------------------------------------------ утилиты
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* КРАСНАЯ ТОЧКА НА КОЛОКОЛЬЧИКЕ */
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
    if (isAdmin) socket.emit('join_admin');
    socket.emit('join_user', { user_id: currentUser.id });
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
    } else {
        const localOrders = JSON.parse(localStorage.getItem('myOrders')) || [];
        const idx = localOrders.findIndex(o => String(o.txCode) === String(order.txCode));
        if (idx !== -1) {
            localOrders[idx].status = order.status;
            localStorage.setItem('myOrders', JSON.stringify(localOrders));
            renderProfileOrders();
            setNotifyDot(true);
        }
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
        renderSingleMessage(data);
        return;
    }
    // сообщение по тикету, который сейчас не открыт -> точка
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
    const box = document.getElementById('ticket-chat-box');
    if (!box) return;
    box.innerHTML = '';
    renderedMessageIds = new Set();
    (messages || []).forEach(msg => renderSingleMessage(msg, { silent: true }));
    box.scrollTop = box.scrollHeight;
});

socket.on('connect_error', () => console.warn('Socket недоступен, работаем офлайн'));

// ------------------------------------------------------------------ инициализация
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('user-name').innerText = currentUser.first_name;
    document.getElementById('user-tag').innerText = currentUser.username ? '@' + currentUser.username : '';
    document.getElementById('profile-page-name').innerText = currentUser.first_name;
    document.getElementById('profile-page-id').innerText = `ID: ${currentUser.id}`;

    if (currentUser.photo_url) {
        document.getElementById('user-avatar').style.backgroundImage = `url(${currentUser.photo_url})`;
        document.getElementById('user-avatar').innerText = '';
        document.getElementById('profile-page-avatar').style.backgroundImage = `url(${currentUser.photo_url})`;
        document.getElementById('profile-page-avatar').innerText = '';
    }

    document.getElementById('btn-admin-main').style.display = isAdmin ? 'flex' : 'none';

    renderProfileOrders();
    applyDiscountToPrices();
    startCarousel();
    initSnow();

    const savedNews = localStorage.getItem('newsText');
    if (savedNews) document.getElementById('news-text').innerText = savedNews;

    if (isAdmin) socket.emit('join_admin');
});

// ------------------------------------------------------------------ навигация и модалки
function switchTab(tabName, btnElement) {
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.getElementById('tab-' + tabName).classList.add('active');
    document.querySelectorAll('.nav-item').forEach(btn => btn.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');
}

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
}
function toggleFaq(element) {
    const item = element.classList.contains('faq-item') ? element : element.closest('.faq-item');
    if (item) item.classList.toggle('active');
}
function openSupportModal() { openModal('support-modal'); }
function openAboutModal() { openModal('about-modal'); }
function openRulesModal() { openModal('rules-modal'); }

// ------------------------------------------------------------------ карусель
let currentSlide = 0;
let carouselInterval;
let startX = 0;
let isDragging = false;

function startCarousel() {
    const track = document.getElementById('carousel-track');
    const dots = document.querySelectorAll('.dot');
    const container = document.getElementById('carousel');
    if (!track || !container) return;
    const totalSlides = dots.length || 1;

    function updateCarousel() {
        track.style.transform = `translateX(-${currentSlide * (100 / totalSlides)}%)`;
        dots.forEach((dot, index) => dot.classList.toggle('active', index === currentSlide));
    }

    clearInterval(carouselInterval);
    carouselInterval = setInterval(() => {
        currentSlide = (currentSlide + 1) % totalSlides;
        updateCarousel();
    }, 5000);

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
        startCarousel();
    });
}

// ------------------------------------------------------------------ покупка
function openBuyMenu(name, price) {
    currentProduct = { name, price };
    document.getElementById('buy-title').innerText = name;
    openModal('buy-modal');
}
function showConfirmModal() { closeModal('buy-modal'); openModal('confirm-modal'); }

function confirmOrder() {
    document.querySelectorAll('.modal-overlay').forEach(modal => modal.classList.remove('active'));

    const basePrice = parseInt(currentProduct.price) || 0;
    const finalPrice = userDiscount > 0
        ? Math.floor(basePrice - basePrice * (userDiscount / 100))
        : basePrice;

    if (userDiscount > 0) {
        userDiscount = 0;
        localStorage.removeItem('userDiscount');
        alert('Промокод сгорел, так как заказ был оформлен.');
    }

    const txCode = 'XR-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    const newOrder = {
        id: Date.now(),
        userName: currentUser.first_name,
        userId: currentUser.id,
        item: currentProduct.name,
        price: finalPrice,
        status: 'Ожидает проверки',
        date: new Date().toLocaleString('ru-RU'),
        txCode: txCode
    };

    const localOrders = JSON.parse(localStorage.getItem('myOrders')) || [];
    localOrders.unshift(newOrder);
    localStorage.setItem('myOrders', JSON.stringify(localOrders));

    socket.emit('new_order', newOrder);

    alert(`Заказ отправлен!\nВАШ КОД: ${txCode}\nОтправьте чек и код в ЛС @xeroox9.`);
    renderProfileOrders();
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
}

function orderCard(o, withActions) {
    const actions = withActions ? `
        <div class="admin-order-actions">
            <button class="admin-btn admin-btn-approve" onclick="updateOrderStatus('${escapeHtml(o.txCode)}', 'Оплачено')">Одобрено (Оплачено)</button>
            <button class="admin-btn admin-btn-reject" onclick="updateOrderStatus('${escapeHtml(o.txCode)}', 'Отказано')">Отказано</button>
        </div>` : '';
    return `
        <div class="admin-order">
            <div class="admin-order-top">
                <span class="order-item">${escapeHtml(o.item)}</span>
                <span class="status-badge ${statusClass(o.status)}">${escapeHtml(o.status)}</span>
            </div>
            <p class="admin-order-meta">Клиент: ${escapeHtml(o.userName)} · ${escapeHtml(o.date || '')}</p>
            <p class="order-code">Код: ${escapeHtml(o.txCode || 'N/A')}</p>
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
}

function updateOrderStatus(txCode, status) {
    const idx = orders.findIndex(o => String(o.txCode) === String(txCode));
    if (idx !== -1) {
        orders[idx].status = status;
        renderAdminOrders();
    }
    socket.emit('update_order_status', { txCode: txCode, status: status });
}

// ------------------------------------------------------------------ новости и промокоды
function createNews() {
    const text = document.getElementById('admin-news-text').value;
    if (!text.trim()) { alert('Напишите текст!'); return; }
    localStorage.setItem('newsText', text);
    document.getElementById('news-text').innerText = text;
    alert('Новость опубликована!');
    document.getElementById('admin-news-text').value = '';
    closeModal('admin-modal');
}

function createPromoCode() {
    const nameInput = document.getElementById('admin-promo-name');
    const usesInput = document.getElementById('admin-promo-uses');
    const discInput = document.getElementById('admin-promo-discount');
    const name = nameInput.value.toUpperCase().trim();
    const uses = parseInt(usesInput.value);
    const disc = parseInt(discInput.value);
    if (!name || isNaN(uses) || isNaN(disc)) { alert('Заполните все поля!'); return; }
    promoCodes.push({ code: name, uses: uses, discount: disc });
    localStorage.setItem('promoCodes', JSON.stringify(promoCodes));
    alert(`Промокод ${name} создан!`);
    nameInput.value = ''; usesInput.value = ''; discInput.value = '';
}

function applyPromo() {
    const input = document.getElementById('promo-input').value.toUpperCase().trim();
    const statusText = document.getElementById('promo-status');
    if (!input) return;
    const promoIndex = promoCodes.findIndex(p => p.code === input);
    if (promoIndex === -1) { alert('Такого промокода нет!'); return; }

    const promo = promoCodes[promoIndex];
    if (promo.uses <= 0) { alert('Промокод закончился!'); return; }

    userDiscount = promo.discount;
    localStorage.setItem('userDiscount', userDiscount);
    promoCodes[promoIndex].uses -= 1;
    localStorage.setItem('promoCodes', JSON.stringify(promoCodes));
    statusText.style.display = 'block';
    statusText.innerText = `Промокод активирован! Скидка ${promo.discount}%.`;
    document.getElementById('promo-input').value = '';
    applyDiscountToPrices();
}

function applyDiscountToPrices() {
    if (userDiscount === 0) return;
    document.querySelectorAll('.ads-price-item').forEach(item => {
        const basePrice = parseInt(item.getAttribute('data-base'));
        const priceVal = item.querySelector('.price-val');
        if (basePrice && priceVal) {
            const newPrice = Math.floor(basePrice - (basePrice * (userDiscount / 100)));
            priceVal.innerHTML = `<span class="price-old">${basePrice} ⭐</span> ${newPrice} ⭐<br><span class="price-discount">Скидка ${userDiscount}%</span>`;
        }
    });
    const privatePriceEl = document.getElementById('private-price');
    if (privatePriceEl) {
        const base = parseInt(privatePriceEl.getAttribute('data-base'));
        if (base) {
            const newPrice = Math.floor(base - (base * (userDiscount / 100)));
            privatePriceEl.innerHTML = `<span class="price-old">${base} ⭐</span> ${newPrice} ⭐<br><span class="price-discount">Скидка ${userDiscount}%</span>`;
        }
    }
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

function createTicket() {
    const text = document.getElementById('support-message').value.trim();
    if (!text) { alert('Напишите текст!'); return; }

    currentTicketId = String(Date.now());
    socket.emit('send_ticket_msg', {
        ticket_id: currentTicketId,
        text: text,
        from: 'Пользователь',
        user_name: currentUser.first_name,
        user_id: currentUser.id
    });

    const stored = getStoredTickets();
    stored[currentTicketId] = { id: currentTicketId, status: 'Открыт', unread: 0, last: text };
    saveStoredTickets(stored);
    tickets = stored;

    document.getElementById('support-message').value = '';
    closeModal('support-modal');
    alert('Сообщение отправлено! Зайдите в колокольчик.');
}

function renderNotificationsList() {
    if (!isAdmin) return;
    const container = document.getElementById('notifications-list');
    if (!container) return;
    const list = Object.values(tickets)
        .filter(t => t && t.ticket_id)
        .sort((a, b) => (b.created || 0) - (a.created || 0));

    container.innerHTML = list.length ? '' : '<p class="empty-hint">Пусто.</p>';
    list.forEach(t => {
        const row = document.createElement('div');
        row.className = 'notify-item';
        row.onclick = () => openTicket(t.ticket_id);
        row.innerHTML = `
            <div class="notify-item-top">
                <span class="notify-item-title">Тикет #${escapeHtml(String(t.ticket_id).slice(-4))}</span>
                ${t.unread_admin ? `<span class="unread-pill">${t.unread_admin}</span>` : ''}
            </div>
            <p class="notify-item-meta">От: ${escapeHtml(t.user_name || 'Гость')}</p>
            <p class="notify-item-last">${escapeHtml(t.last_text || '')}</p>`;
        container.appendChild(row);
    });
}

function openNotificationsModal() {
    const container = document.getElementById('notifications-list');
    container.innerHTML = '<p class="empty-hint">Загрузка...</p>';
    openModal('notify-modal');
    setNotifyDot(false);

    if (isAdmin) {
        renderNotificationsList();
        fetch('https://myshop-o4pl.onrender.com/get_tickets')
            .then(res => res.json())
            .then(data => {
                Object.keys(data).forEach(id => {
                    tickets[id] = { ...(tickets[id] || {}), ...(data[id] || {}), ticket_id: id };
                });
                renderNotificationsList();
            })
            .catch(() => {
                if (!Object.keys(tickets).length) {
                    container.innerHTML = '<p class="empty-hint">Сервер просыпается…<br>Подождите 30 секунд и нажмите ещё раз.</p>';
                }
            });
        return;
    }

    const stored = getStoredTickets();
    tickets = stored;
    const list = Object.values(stored);
    container.innerHTML = list.length ? '' : '<p class="empty-hint">Пусто.</p>';
    list.sort((a, b) => String(b.id).localeCompare(String(a.id)));
    list.forEach(t => {
        const row = document.createElement('div');
        row.className = 'notify-item';
        row.onclick = () => openTicket(t.id);
        row.innerHTML = `
            <div class="notify-item-top">
                <span class="notify-item-title">Тикет #${escapeHtml(String(t.id).slice(-4))}</span>
                ${t.unread ? '<span class="unread-pill">!</span>' : ''}
            </div>
            <p class="notify-item-last">${escapeHtml(t.last || '')}</p>`;
        container.appendChild(row);
    });
}

function openTicket(id) {
    currentTicketId = String(id);
    document.getElementById('ticket-title').innerText = `Тикет #${currentTicketId.slice(-4)}`;
    document.getElementById('ticket-chat-box').innerHTML = '';
    renderedMessageIds = new Set();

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
}

function renderSingleMessage(data) {
    if (!data) return;
    if (data.id && renderedMessageIds.has(data.id)) return;
    if (data.id) renderedMessageIds.add(data.id);

    const box = document.getElementById('ticket-chat-box');
    if (!box) return;

    const isAdm = data.from === 'Админ';
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble ' + (isAdm ? 'chat-bubble-admin' : 'chat-bubble-user');

    const author = document.createElement('span');
    author.className = 'chat-author';
    author.textContent = isAdm ? 'Админ' : 'Пользователь';

    const text = document.createElement('p');
    text.className = 'chat-text';
    text.textContent = data.text;

    bubble.appendChild(author);
    bubble.appendChild(text);
    box.appendChild(bubble);
    box.scrollTop = box.scrollHeight;
}

function sendTicketMsg() {
    const input = document.getElementById('ticket-chat-input');
    const text = input.value.trim();
    if (!text || !currentTicketId) return;

    socket.emit('send_ticket_msg', {
        ticket_id: currentTicketId,
        text: text,
        from: isAdmin ? 'Админ' : 'Пользователь',
        user_name: currentUser.first_name,
        user_id: currentUser.id
    });
    input.value = '';
}

function userCloseTicket() {
    socket.emit('close_ticket', { ticket_id: currentTicketId });
    alert('Тикет закрыт');
    closeModal('ticket-modal');
}

function adminDeleteTicket() {
    socket.emit('close_ticket', { ticket_id: currentTicketId });
    if (tickets[currentTicketId]) delete tickets[currentTicketId];
    renderNotificationsList();
    closeModal('ticket-modal');
}

// ------------------------------------------------------------------ снег
function initSnow() {
    const canvas = document.getElementById('snow-canvas');
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    let width = 0, height = 0, dpr = 1;
    let flakes = [];
    let rafId = null;

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const count = Math.min(140, Math.round((width * height) / 9000));
        flakes = Array.from({ length: count }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            r: Math.random() * 2 + 0.8,
            vy: Math.random() * 0.6 + 0.25,
            vx: Math.random() * 0.4 - 0.2,
            alpha: Math.random() * 0.5 + 0.25,
            phase: Math.random() * Math.PI * 2
        }));
    }

    let t = 0;
    function frame() {
        t += 0.01;
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = '#ffffff';
        for (const f of flakes) {
            f.y += f.vy;
            f.x += f.vx + Math.sin(t + f.phase) * 0.35;
            if (f.y - f.r > height) { f.y = -f.r * 2; f.x = Math.random() * width; }
            if (f.x < -10) f.x = width + 10;
            if (f.x > width + 10) f.x = -10;

            ctx.globalAlpha = f.alpha;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        rafId = requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            cancelAnimationFrame(rafId);
        } else {
            cancelAnimationFrame(rafId);
            frame();
        }
    });
    frame();
}
