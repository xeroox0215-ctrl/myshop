/* ============================================================
   FLARE FACEIT — всё на сервере: профиль, рамки, матчи, премиум
   ============================================================ */
const FLARE_MAPS = ['Dust2', 'Inferno', 'Mirage', 'Vertigo'];
const FLARE_SIDES = ['CT', 'T'];

const LEAGUES = {
    normal: { ru: 'Обычная', en: 'Normal' },
    qual: { ru: 'Квалификация', en: 'Qualification' },
    pro: { ru: 'Про Лига', en: 'Pro League' }
};

const DEFAULT_FRAMES = [
    { id: 'flare', name: 'Огонь', colors: ['#ff7a18', '#ffd166', '#ff3d00'] },
    { id: 'violet', name: 'Фиолет', colors: ['#8b5cf6', '#e879f9', '#4f46e5'] },
    { id: 'cyan', name: 'Лёд', colors: ['#22d3ee', '#a5f3fc', '#2563eb'] },
    { id: 'lime', name: 'Лайм', colors: ['#a3e635', '#facc15', '#16a34a'] },
    { id: 'rose', name: 'Роза', colors: ['#fb7185', '#f472b6', '#e11d48'] }
];
const DEFAULT_DECOR = [
    { id: 'moon', name: 'Луна' },
    { id: 'star', name: 'Звезда' },
    { id: 'bolt', name: 'Молния' }
];

let profile = {
    name: currentUser.first_name || 'Игрок', elo: 1000, level: 1, calib: 0, games: 0,
    wins: 0, losses: 0, avatar: 0, frame: 'flare', decor: '', premium: false,
    premium_until: 0, notifs: [], frames: DEFAULT_FRAMES, decorations: DEFAULT_DECOR
};
let currentLeague = localStorage.getItem('flareLeague') || 'normal';
let matchState = { phase: 'idle', queue: 0, wait: 0, match: null };
let matchPollTimer = null;
let matchRenderSig = '';
let countdownTimer = null;
let countdownStart = Date.now();
let pickedShot = null;
let notifSignature = '';
let profilePollTimer = null;
let mapFlashTimer = null;

function leagueLabel(code) {
    const item = LEAGUES[code] || LEAGUES.normal;
    return LANG === 'en' ? item.en : item.ru;
}

function setLeague(code) {
    if (!LEAGUES[code]) return;
    currentLeague = code;
    localStorage.setItem('flareLeague', code);
    haptic('light');
    renderFlareUi();
}

function frameColors(id) {
    const list = profile.frames && profile.frames.length ? profile.frames : DEFAULT_FRAMES;
    return (list.find(f => f.id === id) || list[0] || DEFAULT_FRAMES[0]).colors;
}

function applyAvatarVisual() {
    const colors = frameColors(profile.premium ? profile.frame : 'flare');
    const decor = profile.premium ? (profile.decor || '') : '';
    ['user-avatar', 'profile-page-avatar'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle('premium', !!profile.premium);
        el.dataset.decor = decor;
        el.style.setProperty('--fr1', colors[0]);
        el.style.setProperty('--fr2', colors[1]);
        el.style.setProperty('--fr3', colors[2]);
    });
}

function avatarGlyph(id) {
    return ['?', 'F', 'I', 'N', 'T'][id] || '?';
}

function renderFlareUi() {
    const nameEl = document.getElementById('league-current-name');
    if (nameEl) nameEl.textContent = leagueLabel(currentLeague);

    document.querySelectorAll('.league-chip').forEach(chip => {
        const code = chip.dataset.league;
        chip.classList.toggle('active', code === currentLeague);
        if (LEAGUES[code]) chip.textContent = leagueLabel(code);
    });

    const eloEl = document.getElementById('play-elo');
    if (eloEl) eloEl.textContent = String(profile.elo);
    const lvlEl = document.getElementById('play-level');
    if (lvlEl) lvlEl.textContent = String(profile.level);

    renderProfileStats();
    renderAvatarPicker();
    renderFrames();
    renderDecor();
    applyAvatarVisual();
}

function renderProfileStats() {
    const calib = Math.min(10, Number(profile.calib) || 0);
    const count = document.getElementById('calib-count');
    if (count) count.textContent = `${calib}/10`;
    const fill = document.getElementById('calib-fill');
    if (fill) fill.style.width = (calib * 10) + '%';

    const note = document.getElementById('calib-note');
    if (note) {
        if (calib >= 10) {
            note.textContent = LANG === 'en'
                ? `Calibrated. Rating ${profile.elo}, ${profile.wins}W / ${profile.losses}L.`
                : `Калибровка пройдена. Рейтинг ${profile.elo}, победы ${profile.wins} / поражения ${profile.losses}.`;
        } else {
            note.textContent = LANG === 'en'
                ? `Play ${10 - calib} more games to get your rating.`
                : `Сыграй ещё ${10 - calib} игр, чтобы получить рейтинг.`;
        }
    }

    const badge = document.getElementById('profile-level-badge');
    if (badge) badge.textContent = String(profile.level);
}

function renderAvatarPicker() {
    const box = document.getElementById('avatar-picker');
    if (!box) return;
    const avatars = ['Стандарт', 'Пламя', 'Лёд', 'Неон', 'Токсик'];
    box.innerHTML = avatars.map((name, id) => {
        const locked = id !== 0 && !profile.premium;
        const selected = Number(profile.avatar || 0) === id;
        const colors = frameColors(profile.frame || 'flare');
        return `<button class="avatar-opt av-grad-${id}${selected ? ' selected' : ''}${locked ? ' locked' : ''}" onclick="selectAvatar(${id})"
            style="--fr1:${colors[0]};--fr2:${colors[1]};--fr3:${colors[2]}">
            <span class="av-inner">${id === 0 ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>' : avatarGlyph(id)}</span>
        </button>`;
    }).join('');
    const hint = document.getElementById('avatar-hint');
    if (hint) {
        hint.textContent = profile.premium
            ? (LANG === 'en' ? 'Premium is active. Pick any avatar.' : 'Премиум активен. Выбирай любой аватар.')
            : (LANG === 'en' ? 'Animated avatars open with Premium.' : 'Анимированные аватары открываются с премиум статусом.');
    }
}

function renderFrames() {
    const box = document.getElementById('frame-picker');
    if (!box) return;
    const list = profile.frames && profile.frames.length ? profile.frames : DEFAULT_FRAMES;
    box.innerHTML = list.map(f => {
        const active = profile.premium && profile.frame === f.id;
        const style = `--fr1:${f.colors[0]};--fr2:${f.colors[1]};--fr3:${f.colors[2]}`;
        return `<button class="frame-opt${active ? ' selected' : ''}${profile.premium ? '' : ' locked'}" style="${style}" onclick="selectFrame('${f.id}')">
            <span class="frame-dot"></span><span class="frame-name">${f.name}</span>
        </button>`;
    }).join('');
    const hint = document.getElementById('frame-hint');
    if (hint) hint.textContent = profile.premium
        ? (LANG === 'en' ? 'Color is visible to other players.' : 'Цвет видят другие игроки в матчах.')
        : (LANG === 'en' ? 'Frame colors need Premium.' : 'Цвет обводки открывается с премиум статусом.');
}

function renderDecor() {
    const box = document.getElementById('decor-picker');
    if (!box) return;
    const list = profile.decorations && profile.decorations.length ? profile.decorations : DEFAULT_DECOR;
    box.innerHTML = list.map(d => {
        const active = profile.premium && profile.decor === d.id;
        return `<button class="decor-opt decor-${d.id}${active ? ' selected' : ''}${profile.premium ? '' : ' locked'}" onclick="selectDecor('${d.id}')">
            <span class="decor-art" aria-hidden="true"></span><span class="frame-name">${d.name}</span>
        </button>`;
    }).join('');
    const hint = document.getElementById('decor-hint');
    if (hint) hint.textContent = profile.premium
        ? (LANG === 'en' ? 'Decoration sits on your avatar in matches.' : 'Украшение анимировано на твоей аватарке в матчах.')
        : (LANG === 'en' ? 'Decorations need Premium.' : 'Украшения открываются с премиум статусом.');
}

async function savePrefs(patch) {
    try {
        const res = await api('/api/profile', {
            method: 'POST',
            body: { user_id: currentUser.id, name: currentUser.first_name, ...patch },
            timeout: 12000
        });
        if (res && res.profile) {
            profile = { ...profile, ...res.profile };
            renderFlareUi();
        }
        return true;
    } catch (e) {
        showToast(LANG === 'en' ? 'Server is waking up, try again' : 'Сервер просыпается, попробуй ещё раз');
        return false;
    }
}

function selectAvatar(id) {
    if (id !== 0 && !profile.premium) {
        showToast(LANG === 'en' ? 'Premium is required' : 'Нужен премиум статус');
        haptic('light');
        return;
    }
    haptic('light');
    profile.avatar = id;
    renderAvatarPicker();
    applyAvatarVisual();
    savePrefs({ avatar: id });
}

function selectFrame(id) {
    if (!profile.premium) {
        showToast(LANG === 'en' ? 'Premium is required' : 'Нужен премиум статус');
        return;
    }
    haptic('light');
    profile.frame = id;
    renderFrames();
    applyAvatarVisual();
    savePrefs({ frame: id });
}

function selectDecor(id) {
    if (!profile.premium) {
        showToast(LANG === 'en' ? 'Premium is required' : 'Нужен премиум статус');
        return;
    }
    haptic('light');
    profile.decor = profile.decor === id ? '' : id;
    renderDecor();
    applyAvatarVisual();
    savePrefs({ decor: profile.decor });
}

async function loadProfile() {
    try {
        const res = await api(`/api/profile?user_id=${encodeURIComponent(currentUser.id)}`, { timeout: 12000 });
        if (res && res.profile) {
            profile = { ...profile, ...res.profile };
            renderFlareUi();
            syncNotifs(res.profile.notifs || []);
        }
    } catch (e) { /* сервер просыпается */ }
}

function syncNotifs(list) {
    if (!Array.isArray(list)) return;
    const sig = list.map(n => n.ts + '|' + n.text).join('~');
    if (sig === notifSignature) return;
    const prev = notifSignature;
    notifSignature = sig;
    const fresh = list.filter(n => !prev.includes(n.ts + '|' + n.text));
    const last = fresh[fresh.length - 1];
    if (last && prev) showToast(last.text);
    renderUserNotifs(list);
}

function renderUserNotifs(list) {
    const box = document.getElementById('user-notify-list');
    if (!box) return;
    const items = (list || []).slice().reverse();
    box.innerHTML = items.length
        ? items.map(n => `<div class="notify-item"><p class="notify-item-last">${escapeHtml(n.text)}</p>
            <p class="notify-item-meta">${new Date((n.ts || 0) * 1000).toLocaleString()}</p></div>`).join('')
        : '<p class="empty-hint">Уведомлений пока нет.</p>';
}

/* ---------------------------------------------------- поиск и ход матча */
function openMatchFlow() {
    haptic('medium');
    pickedShot = null;
    matchRenderSig = '';
    openModal('match-modal');
    if (!matchState.match || matchState.phase === 'done') {
        matchState = { phase: 'idle', queue: 0, wait: 0, match: null };
    }
    renderMatchState();
    startMatchWatch();
}

function closeMatchModal() {
    closeModal('match-modal');
    stopMatchWatch();
    stopMapFlash();
    clearInterval(countdownTimer);
}

function startMatchWatch() {
    stopMatchWatch();
    fetchMatchState();
    matchPollTimer = setInterval(fetchMatchState, 900);
}

function stopMatchWatch() {
    clearInterval(matchPollTimer);
    matchPollTimer = null;
}

async function fetchMatchState() {
    if (!document.getElementById('match-modal')?.classList.contains('active')) return;
    try {
        const st = await api(`/api/match/state?user_id=${encodeURIComponent(currentUser.id)}&league=${currentLeague}`, { timeout: 8000 });
        if (!st || !st.ok) return;
        const before = matchState.phase;
        matchState = { phase: st.phase, queue: st.queue || 0, wait: st.wait || 0, match: st.match };
        if (matchState.phase === 'done' && before !== 'done') {
            loadProfile();
            haptic('heavy');
        }
        if (matchState.phase === 'confirm' && before === 'queue') haptic('heavy');
        renderMatchState();
    } catch (e) { /* ждём следующий тик */ }
}

function matchSignature() {
    const m = matchState.match || {};
    return [
        matchState.phase, matchState.queue, m.id, m.phase, m.map, m.side, m.code,
        m.confirmed, (m.players || []).map(p => p.id + (p.confirmed ? '1' : '0')).join(','),
        m.results_count, m.winner, m.helper, m.my_result, m.no_limit ? 1 : 0,
        m.deadline, m.host_id
    ].join('|');
}

function playerRowHtml(p, me) {
    const colors = frameColors(p.frame || 'flare');
    return `<div class="match-player${p.is_host ? ' is-host' : ''}${me ? ' is-me' : ''}">
        <span class="p-avatar" data-decor="${p.decor || ''}" style="--fr1:${colors[0]};--fr2:${colors[1]};--fr3:${colors[2]}">${avatarGlyph(p.avatar)}${p.decor ? `<i class="p-decor decor-${p.decor}"></i>` : ''}</span>
        <span class="p-name">${escapeHtml(p.name || 'Игрок')}</span>
        <span class="p-lvl">${p.level}</span>
        ${p.confirmed ? '<span class="p-ok">✓</span>' : '<span class="p-wait">…</span>'}
    </div>`;
}

function teamBlock(match) {
    const me = String(currentUser.id);
    const a = (match.players || []).filter(p => p.side === 'a');
    const b = (match.players || []).filter(p => p.side === 'b');
    const block = (list, title) => `<div class="match-team"><span class="match-team-title">${title}</span>
        ${list.map(p => playerRowHtml(p, p.id === me)).join('')}</div>`;
    return `<div class="match-teams">${block(a, 'CT')}${block(b, 'T')}</div>`;
}

function renderMatchState() {
    const body = document.getElementById('match-body');
    if (!body) return;
    const sig = matchSignature();
    const m = matchState.match;
    if (sig === matchRenderSig && matchState.phase !== 'idle' && matchState.phase !== 'queue') return;
    matchRenderSig = sig;

    const phase = matchState.phase;
    const isEn = LANG === 'en';

    if (phase === 'idle') {
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Start matchmaking?' : 'Начать поиск матча?'}</h2>
            <p class="match-league-line">${isEn ? 'League' : 'Лига'}: <b>${leagueLabel(currentLeague)}</b></p>
            <div class="match-maps">${FLARE_MAPS.map(x => `<span class="match-map-chip">${x}</span>`).join('')}</div>
            <p class="match-note">${isEn ? '10 players, 5 vs 5. Map and side are picked after the match is found.' : '10 игроков, 5 на 5. Карту и сторону выбирают после того, как матч найдётся.'}</p>
            <button class="send-btn btn-play" onclick="startSearch()">${isEn ? 'Find match' : 'Начать поиск'}</button>`;
    } else if (phase === 'queue') {
        const n = Math.min(10, matchState.queue);
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Finding players' : 'Подбор игроков'}</h2>
            <div class="queue-count"><b>${n}</b><span>/10</span></div>
            <div class="queue-bar"><i style="width:${n * 10}%"></i></div>
            <p class="match-status">${isEn ? 'Players join the same match. Wait a little.' : 'Игроки заходят в тот же матч. Подожди немного.'}</p>
            <div class="match-veto veto-flash">${FLARE_MAPS.map(x => `<span class="match-map-chip">${x}</span>`).join('')}</div>
            <p class="match-timer"><span id="match-countdown">${matchState.wait}s</span></p>
            <button class="close-btn close-btn-muted" onclick="cancelMatch()">${isEn ? 'Cancel' : 'Отменить'}</button>`;
        startMapFlash();
        startCountdown();
    } else if (phase === 'confirm') {
        const myId = String(currentUser.id);
        const me = (m.players || []).find(p => p.id === myId);
        const ready = me && me.confirmed;
        body.innerHTML = `
            <span class="match-found-badge">${isEn ? 'Match found' : 'Матч найден'}</span>
            <h2 class="modal-title">${isEn ? 'Confirm your spot' : 'Подтверди участие'}</h2>
            <p class="match-status">${isEn ? 'Confirmed' : 'Подтвердили'} ${m.confirmed}/10</p>
            ${teamBlock(m)}
            <button class="send-btn btn-approve" ${ready ? 'disabled' : ''} onclick="confirmMatch()">
                ${ready ? (isEn ? 'Waiting for others…' : 'Ждём остальных…') : (isEn ? 'I am in' : 'Я участвую')}
            </button>`;
        stopMapFlash();
    } else if (phase === 'pick') {
        const myId = String(currentUser.id);
        const canMap = String(m.map_picker) === myId && !m.map;
        const canSide = String(m.side_picker) === myId && !m.side;
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Map and side' : 'Карта и сторона'}</h2>
            <p class="match-status">${isEn ? 'Map' : 'Карта'}: <b>${m.map || '—'}</b> · ${isEn ? 'Side' : 'Сторона'}: <b>${m.side || '—'}</b></p>
            ${canMap ? `<div class="pick-block"><span class="section-label">${isEn ? 'You pick the map' : 'Ты выбираешь карту'}</span>
                <div class="pick-row">${FLARE_MAPS.map(x => `<button class="pick-btn" onclick="pickMatch('map','${x}')">${x}</button>`).join('')}</div></div>` : ''}
            ${canSide ? `<div class="pick-block"><span class="section-label">${isEn ? 'You pick the side' : 'Ты выбираешь сторону'}</span>
                <div class="pick-row">${FLARE_SIDES.map(x => `<button class="pick-btn" onclick="pickMatch('side','${x}')">${x}</button>`).join('')}</div></div>` : ''}
            ${!canMap && !canSide ? `<p class="match-note">${isEn ? 'The strongest players of each team choose map and side.' : 'Карту выбирает сильнейший игрок первой стороны, сторону — второй.'}</p>` : ''}
            ${teamBlock(m)}`;
    } else if (phase === 'room') {
        const isHost = String(m.host_id) === String(currentUser.id);
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Create the room' : 'Создайте комнату'}</h2>
            <div class="room-brief">
                <span>${isEn ? 'Mode' : 'Режим'}: <b>${isEn ? 'Premier, 13 rounds' : 'Премьер, 13 раундов'}</b></span>
                <span>${isEn ? 'Map' : 'Карта'}: <b>${m.map || '—'}</b></span>
                <span>${isEn ? 'Side' : 'Сторона'}: <b>${m.side || '—'}</b></span>
            </div>
            ${m.code ? `<div class="room-code"><span>${isEn ? 'Room code' : 'Код комнаты'}</span><b id="room-code-value">${escapeHtml(m.code)}</b>
                <button class="copy-mini" onclick="copyRoomCode()">${isEn ? 'Copy' : 'Копировать'}</button></div>
                <p class="room-go">${isEn ? 'Join the game!' : 'Заходите в игру!'}</p>` : ''}
            ${isHost ? (m.code
                ? `<button class="send-btn btn-play" onclick="startMatchGame()">${isEn ? 'Game started' : 'Игра началась'}</button>`
                : `<input type="text" id="room-code-input" class="promo-input" placeholder="${isEn ? 'Paste the room code' : 'Вставьте код комнаты'}">
                   <button class="send-btn" onclick="createRoom()">${isEn ? 'Send code to players' : 'Отправить код игрокам'}</button>`)
                : `<p class="match-note">${m.code ? (isEn ? 'Wait for the host to start.' : 'Ждите, хост начнёт игру.') : (isEn ? 'Host creates the room and sends the code.' : 'Хост создаёт комнату и присылает код.')}</p>`}
            ${teamBlock(m)}`;
    } else if (phase === 'live' || phase === 'result') {
        const limit = m.no_limit ? 0 : (m.deadline || 0);
        const left = limit ? Math.max(0, Math.round(limit - Date.now() / 1000)) : 0;
        const open = m.no_limit || !limit || left <= 0;
        const mine = m.my_result;
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Match is live' : 'Матч идёт'}</h2>
            <p class="match-status">${isEn ? 'Map' : 'Карта'} <b>${m.map || '—'}</b> · ${isEn ? 'Room' : 'Комната'} <b>${escapeHtml(m.code || '—')}</b> · ${isEn ? 'Side' : 'Сторона'} <b>${m.side || '—'}</b></p>
            <p class="match-timer">${m.no_limit ? (isEn ? 'No time limit' : 'Без ограничения времени')
                : (isEn ? `Results in ${formatLeft(left)}` : `Результат через ${formatLeft(left)}`)}</p>
            ${mine ? `<div class="result-done">${isEn ? 'Your result sent' : 'Твой результат отправлен'}: <b>${mine === 'win' ? (isEn ? 'win' : 'победа') : (isEn ? 'loss' : 'поражение')}</b></div>` : ''}
            ${open && !mine ? `
                <div class="result-panel">
                    <label class="shot-pick" for="match-shot">
                        <input type="file" id="match-shot" accept="image/*" onchange="pickShot(this)">
                        <span id="shot-name">${isEn ? 'Attach a screenshot (required)' : 'Прикрепи скриншот (обязательно)'}</span>
                    </label>
                    <div class="match-result-row">
                        <button class="send-btn btn-approve" onclick="sendMatchResult('win')">${isEn ? 'We won' : 'Мы выиграли'}</button>
                        <button class="send-btn btn-reject" onclick="sendMatchResult('lose')">${isEn ? 'We lost' : 'Мы проиграли'}</button>
                    </div>
                </div>` : ''}
            <p class="match-note">${isEn ? 'Screenshots' : 'Скриншоты'}: ${m.results_count}/${m.results_needed}. ${isEn ? 'Result is counted automatically.' : 'Результат считается автоматически.'}</p>
            ${teamBlock(m)}`;
        startCountdown();
    } else if (phase === 'helper') {
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Helper check' : 'Проверка хелпера'}</h2>
            <p class="match-status">${escapeHtml(m.helper || (isEn ? 'Helper checks your match, wait.' : 'Хелпер проверяет ваш матч, ожидайте.'))}</p>
            <p class="match-note">${isEn ? 'The decision comes to your notifications.' : 'Решение придёт в уведомления.'}</p>
            <button class="close-btn close-btn-muted" onclick="closeMatchModal()">${isEn ? 'Close' : 'Закрыть'}</button>`;
    } else if (phase === 'done') {
        const win = m && m.winner === 'win';
        body.innerHTML = `
            <span class="match-found-badge">${isEn ? 'Match finished' : 'Матч завершён'}</span>
            <h2 class="modal-title">${win ? (isEn ? 'Victory' : 'Победа') : (isEn ? 'Defeat' : 'Поражение')}</h2>
            <p class="match-status">${isEn ? 'Rating' : 'Рейтинг'}: <b>${profile.elo}</b> · ${isEn ? 'level' : 'уровень'} ${profile.level}</p>
            <p class="match-note">${isEn ? 'Map' : 'Карта'}: ${(m && m.map) || '—'}. ${isEn ? 'Result is saved on the server.' : 'Результат сохранён на сервере.'}</p>
            <button class="close-btn close-btn-muted" onclick="closeMatchModal()">${isEn ? 'Close' : 'Закрыть'}</button>`;
    }
}

function formatLeft(sec) {
    const s = Math.max(0, Math.round(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function startCountdown() {
    clearInterval(countdownTimer);
    countdownStart = Date.now();
    countdownTimer = setInterval(() => {
        const el = document.getElementById('match-countdown');
        if (el) {
            el.textContent = `${Math.max(0, matchState.wait + Math.floor((Date.now() - countdownStart) / 1000))}s`;
        }
        const m = matchState.match;
        if (m && m.deadline && !m.no_limit && (matchState.phase === 'live' || matchState.phase === 'result')) {
            const left = Math.max(0, Math.round(m.deadline - Date.now() / 1000));
            const timer = document.querySelector('#match-body .match-timer');
            if (timer) timer.textContent = LANG === 'en' ? `Results in ${formatLeft(left)}` : `Результат через ${formatLeft(left)}`;
            if (left <= 0 && matchState.phase === 'live') {
                matchRenderSig = '';
                renderMatchState();
            }
        }
    }, 500);
}

function startMapFlash() {
    stopMapFlash();
    let i = 0;
    mapFlashTimer = setInterval(() => {
        const chips = document.querySelectorAll('#match-body .match-veto .match-map-chip');
        chips.forEach(c => c.classList.remove('hot'));
        if (chips.length) chips[i++ % chips.length].classList.add('hot');
    }, 110);
}

function stopMapFlash() {
    clearInterval(mapFlashTimer);
    mapFlashTimer = null;
}

async function startSearch() {
    haptic('medium');
    countdownStart = Date.now();
    matchState = { phase: 'queue', queue: 1, wait: 0, match: null };
    matchRenderSig = '';
    renderMatchState();
    startMatchWatch();
    try {
        const res = await api('/api/match/join', {
            method: 'POST',
            body: {
                user_id: currentUser.id,
                name: currentUser.first_name,
                username: currentUser.username || '',
                league: currentLeague
            },
            timeout: 12000
        });
        if (res) {
            matchState = { phase: res.phase, queue: res.queue || 0, wait: res.wait || 0, match: res.match };
            matchRenderSig = '';
            renderMatchState();
        }
    } catch (e) {
        showToast(LANG === 'en' ? 'Server is waking up, try again' : 'Сервер просыпается, попробуй ещё раз');
    }
}

async function cancelMatch() {
    stopMapFlash();
    stopMatchWatch();
    matchState = { phase: 'idle', queue: 0, wait: 0, match: null };
    try { await api('/api/match/leave', { method: 'POST', body: { user_id: currentUser.id } }); } catch (e) { /* ok */ }
    closeModal('match-modal');
}

async function confirmMatch() {
    haptic('medium');
    try {
        const res = await api('/api/match/confirm', {
            method: 'POST', body: { user_id: currentUser.id }, timeout: 12000
        });
        if (res && res.match) {
            matchState.match = res.match;
            matchState.phase = res.match.phase;
            matchRenderSig = '';
            renderMatchState();
        }
    } catch (e) { showToast(LANG === 'en' ? 'Try again' : 'Попробуй ещё раз'); }
}

async function pickMatch(kind, value) {
    haptic('light');
    try {
        const res = await api('/api/match/pick', {
            method: 'POST', body: { user_id: currentUser.id, kind, value }, timeout: 12000
        });
        if (res && res.match) {
            matchState.match = res.match;
            matchState.phase = res.match.phase;
            matchRenderSig = '';
            renderMatchState();
        }
    } catch (e) { showToast(LANG === 'en' ? 'Try again' : 'Попробуй ещё раз'); }
}

async function createRoom() {
    const input = document.getElementById('room-code-input');
    const code = (input?.value || '').trim();
    if (!code) { showToast(LANG === 'en' ? 'Enter the room code' : 'Введи код комнаты'); return; }
    await roomRequest('/api/match/room', { user_id: currentUser.id, code });
    showToast(LANG === 'en' ? 'Code sent to all players' : 'Код отправлен всем игрокам');
}

async function startMatchGame() {
    await roomRequest('/api/match/start', { user_id: currentUser.id });
    haptic('heavy');
}

async function roomRequest(path, body) {
    try {
        const res = await api(path, { method: 'POST', body, timeout: 12000 });
        if (res && res.match) {
            matchState.match = res.match;
            matchState.phase = res.match.phase;
            matchRenderSig = '';
            renderMatchState();
        }
    } catch (e) { showToast(LANG === 'en' ? 'Try again' : 'Попробуй ещё раз'); }
}

function copyRoomCode() {
    const code = matchState.match && matchState.match.code;
    if (!code) return;
    const done = () => showToast(LANG === 'en' ? 'Code copied' : 'Код скопирован');
    if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(code).then(done).catch(() => fallbackCopy(code, done));
    } else fallbackCopy(code, done);
}

function pickShot(input) {
    pickedShot = input.files && input.files[0] ? input.files[0] : null;
    const name = document.getElementById('shot-name');
    if (name) {
        name.textContent = pickedShot
            ? pickedShot.name
            : (LANG === 'en' ? 'Attach a screenshot (required)' : 'Прикрепи скриншот (обязательно)');
    }
}

async function sendMatchResult(result) {
    if (!pickedShot) {
        showToast(LANG === 'en' ? 'Attach a screenshot first' : 'Сначала прикрепи скриншот');
        haptic('heavy');
        return;
    }
    haptic('medium');
    const form = new FormData();
    form.append('user_id', String(currentUser.id));
    form.append('result', result);
    form.append('shot', pickedShot);
    try {
        const res = await fetch(API_BASE + '/api/match/result', { method: 'POST', body: form });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'error');
        pickedShot = null;
        matchState.match = data.match;
        matchState.phase = data.match.phase;
        matchRenderSig = '';
        renderMatchState();
        showToast(LANG === 'en' ? 'Result sent' : 'Результат отправлен');
    } catch (e) {
        showToast(LANG === 'en' ? 'Result not sent, try again' : 'Результат не ушёл, попробуй ещё раз');
    }
}

/* ---------------------------------------------------- админ-матч и логи */
async function openAdminMatch() {
    haptic('medium');
    openModal('admin-match-modal');
    await loadAdminMatches();
}

async function loadAdminMatches() {
    const box = document.getElementById('admin-match-list');
    if (box) box.innerHTML = '<p class="empty-hint">Загрузка...</p>';
    try {
        const res = await api(`/api/match/admin/list?user_id=${currentUser.id}`, { timeout: 12000 });
        renderAdminMatches(res);
    } catch (e) {
        if (box) box.innerHTML = '<p class="empty-hint">Сервер просыпается, подожди.</p>';
    }
}

function renderAdminMatches(res) {
    const list = document.getElementById('admin-match-list');
    const log = document.getElementById('admin-log-list');
    if (log) {
        log.innerHTML = (res.log || []).slice().reverse()
            .map(x => `<p class="admin-log-line"><span>${new Date((x.ts || 0) * 1000).toLocaleTimeString()}</span> ${escapeHtml(x.text)}</p>`)
            .join('') || '<p class="empty-hint">Лог пуст.</p>';
    }
    if (!list) return;
    const items = res.matches || [];
    list.innerHTML = items.length ? items.map(m => {
        const names = (m.players || []).map(p => p.name).join(', ');
        const phase = { confirm: 'подтверждение', pick: 'выбор', room: 'комната', live: 'идёт', result: 'результаты', helper: 'у хелпера', done: 'завершён' }[m.phase] || m.phase;
        return `<div class="admin-match-card">
            <div class="admin-match-top"><b>${m.map || 'карта не выбрана'}</b><span>${phase}</span></div>
            <p class="admin-match-meta">${escapeHtml(names)}</p>
            <p class="admin-match-meta">Скриншоты: ${m.results_count}/${m.results_needed}${m.winner ? ' · итог: ' + (m.winner === 'win' ? 'победа' : 'поражение') : ''}</p>
            <div class="admin-match-actions">
                ${m.phase !== 'done' ? `<button class="mini-btn" onclick="adminHelperMatch('${m.id}')">Хелпер</button>` : ''}
                ${m.phase !== 'done' ? `<button class="mini-btn ok" onclick="adminFinishMatch('${m.id}','win')">Победа</button>
                <button class="mini-btn bad" onclick="adminFinishMatch('${m.id}','lose')">Поражение</button>` : ''}
            </div>
        </div>`;
    }).join('') : '<p class="empty-hint">Матчей пока нет.</p>';
}

async function adminInstantMatch() {
    haptic('medium');
    try {
        await api('/api/match/admin', {
            method: 'POST',
            body: { user_id: currentUser.id, name: currentUser.first_name, league: currentLeague },
            timeout: 12000
        });
        showToast('Админ-матч создан: 10/10, без ограничений');
        closeModal('admin-match-modal');
        openMatchFlow();
    } catch (e) {
        showToast('Не получилось: сервер просыпается');
    }
}

async function adminHelperMatch(id) {
    try {
        await api('/api/match/helper', {
            method: 'POST',
            body: { user_id: currentUser.id, match_id: id, helper: currentUser.first_name || 'Админ' },
            timeout: 12000
        });
        showToast('Матч ушёл хелперу');
        await loadAdminMatches();
    } catch (e) { showToast('Ошибка'); }
}

async function adminFinishMatch(id, result) {
    try {
        await api('/api/match/helper', {
            method: 'POST',
            body: { user_id: currentUser.id, match_id: id, action: 'finish', result, helper: currentUser.first_name || 'Админ' },
            timeout: 12000
        });
        showToast('Результат выставлен');
        await loadAdminMatches();
    } catch (e) { showToast('Ошибка'); }
}

async function grantPremiumById() {
    const input = document.getElementById('admin-premium-id');
    const target = (input?.value || '').trim();
    if (!target) { showToast('Введи ID игрока'); return; }
    try {
        await api('/api/premium/grant', {
            method: 'POST',
            body: { user_id: currentUser.id, target_id: target, days: 30 },
            timeout: 12000
        });
        showToast('Премиум выдан, игрок получил уведомление');
        input.value = '';
    } catch (e) { showToast('Не удалось выдать'); }
}

function initFlare() {
    renderFlareUi();
    loadProfile();
    clearInterval(profilePollTimer);
    profilePollTimer = setInterval(loadProfile, 5000);
}

document.addEventListener('DOMContentLoaded', () => {
    if (new URLSearchParams(location.search).get('tab') === 'match') openMatchFlow();
});

function copyWinterCode(e) {
    e?.stopPropagation?.();
    const done = () => showToast(LANG === 'en' ? 'Promo WINTER copied' : 'Промокод WINTER скопирован');
    if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText('WINTER').then(done).catch(() => fallbackCopy('WINTER', done));
    } else {
        fallbackCopy('WINTER', done);
    }
    haptic('light');
}
