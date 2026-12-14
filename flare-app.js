/* ============================================================
   FLARE FACEIT — всё на сервере: профиль, матчи, рамки, премиум,
   история матчей, хелперы и регистрация.
   ============================================================ */
/* Подпись Telegram для запросов с файлами (fetch/XHR не идут через api()). */
function flareAuthHeaders() {
    const initData = window.Telegram?.WebApp?.initData || '';
    return initData ? { 'X-Telegram-Init-Data': initData } : {};
}

const FLARE_MAPS = ['Dust2', 'Inferno', 'Mirage', 'Vertigo'];
const FLARE_MAP_IMG = {
    Dust2: 'assets/maps/dust2.jpg',
    Inferno: 'assets/maps/inferno.jpg',
    Mirage: 'assets/maps/mirage.jpg',
    Vertigo: 'assets/maps/vertigo.jpg'
};
const FLARE_SIDES = ['CT', 'T'];

const LEAGUES = {
    normal: { ru: 'ОБЫЧНАЯ', en: 'REGULAR' },
    qual: { ru: 'КВАЛИФИКАЦИЯ', en: 'QUALIFICATION' },
    pro: { ru: 'ПРО ЛИГА', en: 'PRO LEAGUE' }
};

const DEFAULT_FRAMES = [
    { id: 'gold', name: 'Империал', cls: 'gold' },
    { id: 'diamond', name: 'Алмаз', cls: 'diamond' },
    { id: 'sun', name: 'Феникс', cls: 'sun' },
    { id: 'dragon', name: 'Дракон', cls: 'dragon' },
    { id: 'aurora', name: 'Аврора', cls: 'aurora' }
];
const DEFAULT_DECOR = [
    { id: 'd1', name: 'Шлем астронавта', img: "assets/decor/10_Astronaut-Helmet.png" },
    { id: 'd2', name: 'Чёрная дыра', img: "assets/decor/10_Black-Hole.png" },
    { id: 'd3', name: 'Созвездия', img: "assets/decor/10_Constellations.png" },
    { id: 'd4', name: 'Солнечная орбита', img: "assets/decor/10_Solar-Orbit.png" },
    { id: 'd5', name: 'Звёздная пыль', img: "assets/decor/10_Stardust.png" },
    { id: 'd6', name: 'НЛО', img: "assets/decor/10_UFO.png" },
    { id: 'd7', name: 'Гёко зелёный', img: "assets/decor/11_Gyoko-Green.png" },
    { id: 'd8', name: 'Гёко розовый', img: "assets/decor/11_Gyoko-Pink.png" },
    { id: 'd9', name: 'Злость', img: "assets/decor/1_Angry.png" },
    { id: 'd10', name: 'Влюблённость', img: "assets/decor/1_In-Love.png" },
    { id: 'd11', name: 'Излучающая энергия', img: "assets/decor/1_Radiating-Energy.png" },
    { id: 'd12', name: 'Шок', img: "assets/decor/1_Shocked.png" },
    { id: 'd13', name: 'Душа покидает тело', img: "assets/decor/1_Soul-Leaving-Body.png" },
    { id: 'd14', name: 'Звёздные глаза', img: "assets/decor/1_Starry-Eyed.png" },
    { id: 'd15', name: 'Капли пота', img: "assets/decor/1_Sweat-Drops.png" },
    { id: 'd16', name: 'Кошачьи ушки', img: "assets/decor/1_cat-ears.png" },
    { id: 'd17', name: 'Уныние', img: "assets/decor/1_dismay.png" },
    { id: 'd18', name: 'Цветение сердца', img: "assets/decor/1_heartbloom.png" },
    { id: 'd19', name: 'В слезах', img: "assets/decor/1_in-tears.png" },
    { id: 'd20', name: 'Ки-энергия', img: "assets/decor/1_ki-energy.png" },
    { id: 'd21', name: 'Ярость', img: "assets/decor/1_rage.png" },
    { id: 'd22', name: 'Кибернетика', img: "assets/decor/2_Cybernetic.png" },
    { id: 'd23', name: 'Цифровой рассвет', img: "assets/decor/2_Digital Sunrise.png" },
    { id: 'd24', name: 'Глитч', img: "assets/decor/2_Glitch.png" },
    { id: 'd25', name: 'Имплант', img: "assets/decor/2_Implant.png" },
    { id: 'd26', name: 'Гарнитура DISXCORE', img: "assets/decor/3_DISXCORE Headset.png" },
    { id: 'd27', name: 'Футуристичный интерфейс', img: "assets/decor/3_Futuristic UI.png" },
    { id: 'd28', name: 'Дым', img: "assets/decor/3_Smoke.png" },
    { id: 'd29', name: 'Защитный щит', img: "assets/decor/4_Defensive Shield.png" },
    { id: 'd30', name: 'Феи-спрайты', img: "assets/decor/4_Fairy Sprites.png" },
    { id: 'd31', name: 'Пылающий меч', img: "assets/decor/4_Flaming Sword.png" },
    { id: 'd32', name: 'Светящиеся руны', img: "assets/decor/4_GLowing Runes.png" },
    { id: 'd33', name: 'Волшебное зелье', img: "assets/decor/4_Magical Potion.png" },
    { id: 'd34', name: 'Череп-медальон', img: "assets/decor/4_Skull Medallion.png" },
    { id: 'd35', name: 'Сокровище и ключ', img: "assets/decor/4_Treasure and Key.png" },
    { id: 'd36', name: 'Посох волшебника', img: "assets/decor/4_Wizard's Staff.png" },
    { id: 'd37', name: 'Улыбка дракона', img: "assets/decor/5_Dragon's Smile.png" },
    { id: 'd38', name: 'Веерный взмах', img: "assets/decor/5_Fan Fluorish.png" },
    { id: 'd39', name: 'Хлопушки', img: "assets/decor/5_Firecrackers.png" },
    { id: 'd40', name: 'Пруд с кои', img: "assets/decor/5_Koi Pond.png" },
    { id: 'd41', name: 'Счастливые конверты', img: "assets/decor/5_Lucky Envelopes.png" },
    { id: 'd42', name: 'Лунные фонари', img: "assets/decor/5_Lunar Lanterns.png" },
    { id: 'd43', name: 'Воздух', img: "assets/decor/6_Air.png" },
    { id: 'd44', name: 'Баланс', img: "assets/decor/6_Balance.png" },
    { id: 'd45', name: 'Земля', img: "assets/decor/6_Earth.png" },
    { id: 'd46', name: 'Огонь', img: "assets/decor/6_Fire.png" },
    { id: 'd47', name: 'Молния', img: "assets/decor/6_Lightning.png" },
    { id: 'd48', name: 'Вода', img: "assets/decor/6_Water.png" },
    { id: 'd49', name: 'Хромаволна', img: "assets/decor/7_Chromawave.png" },
    { id: 'd50', name: 'Уютный кот', img: "assets/decor/7_Cozy-Cat.png" },
    { id: 'd51', name: 'Уютные наушники', img: "assets/decor/7_Cozy-Headphones.png" },
    { id: 'd52', name: 'Каракули', img: "assets/decor/7_Doodling.png" },
    { id: 'd53', name: 'Оазис', img: "assets/decor/7_Oasis.png" },
    { id: 'd54', name: 'Дождливое настроение', img: "assets/decor/7_Rainy-Mood.png" },
    { id: 'd55', name: 'Намёк на гвоздику', img: "assets/decor/8_a-hint-of-clove.png" },
    { id: 'd56', name: 'Буря клинков', img: "assets/decor/8_blade-storm.png" },
    { id: 'd57', name: 'Фраг наружу', img: "assets/decor/8_frag-out.png" },
    { id: 'd58', name: 'Капюшон омена', img: "assets/decor/8_omens-cowl.png" },
    { id: 'd59', name: 'Взгляд Рейны', img: "assets/decor/8_reynas-leer.png" },
    { id: 'd60', name: 'Бабочки', img: "assets/decor/9_butterflies.png" },
    { id: 'd61', name: 'Дуэт одуванчиков', img: "assets/decor/9_dandelion-duo.png" },
    { id: 'd62', name: 'Медовый цветок', img: "assets/decor/9_honeyblossom.png" },
    { id: 'd63', name: 'Обними радугу', img: "assets/decor/9_hug-the-rainbow.png" },
    { id: 'd64', name: 'Клубничная лоза', img: "assets/decor/9_strawberry-vine.png" },
    { id: 'd65', name: 'Набор лепестков', img: "assets/decor/9_the-petal-pack.png" },
];
const AVATAR_GLYPHS = ['', 'F', 'I', 'N', 'T', 'X', 'A', 'Z', 'K', 'R'];

let profile = {
    name: currentUser.first_name || 'Игрок', nick: '', game_id: '', registered: false,
    elo: 1000, level: 1, calib: 0, games: 0, wins: 0, losses: 0, avatar: 0,
    avatar_url: '', frame: 'aurora', decor: '', premium: false, unread: 0,
    owned_decors: [],
    blocked: [],
    helper: false, nick_changed: 0, premium_until: 0, notifs: [],
    frames: DEFAULT_FRAMES, decorations: DEFAULT_DECOR
};
try {
    const cached = JSON.parse(localStorage.getItem('flareProfile') || 'null');
    if (cached && String(cached.id) === String(currentUser.id)) profile = { ...profile, ...cached };
} catch (e) { /* нет кэша */ }
try { profile.blocked = JSON.parse(localStorage.getItem('flareBlocked') || '[]') || []; } catch (e) { profile.blocked = []; }

let currentLeague = localStorage.getItem('flareLeague') || 'normal';
let matchState = { phase: 'idle', queue: 0, wait: 0, match: null };
let confirmLeft = 30;
let confirmTimer = null;
let confirmShellBuilt = false;
let confirmMatchId = null;
let matchPollTimer = null;
let matchRenderSig = '';
let countdownTimer = null;
let countdownStart = Date.now();
let pickedShot = null;
let notifSignature = '';
let profilePollTimer = null;
let keepAliveTimer = null;
let lastPing = 0;
let historyCache = [];
let helperTimer = null;
let helperTab = 'rules';
let lastFlash = 0;
let loginAttempted = false;
let avatarBusy = false;
let helperReportStatus = 'open';
let helperReportsCache = [];
let activeReportId = '';

/* ---------------------------------------------------- мелкие утилиты */
function leagueLabel(code) {
    const item = LEAGUES[code] || LEAGUES.normal;
    return LANG === 'en' ? item.en : item.ru;
}

function levelImg(level, cls) {
    const lvl = Math.max(1, Math.min(10, Number(level) || 1));
    return `<img class="faceit-level ${cls || ''}" src="assets/faceit/level-${lvl}.svg" alt="Уровень FACEIT ${lvl}" width="64" height="64">`;
}

function frameClass(id) {
    const item = (profile.frames || DEFAULT_FRAMES).find(f => f.id === id);
    const cls = (item && item.cls) || id || 'aurora';
    return 'frame-' + cls;
}

function avatarGlyph(id) {
    return AVATAR_GLYPHS[Number(id) || 0] || '?';
}

function decorLayerHtml(id) {
    if (!id) return '';
    const info = (DEFAULT_DECOR || []).find(d => d.id === id);
    if (!info || !info.img) return '';
    return `<span class="decor-layer" aria-hidden="true" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;">
        <img src="${info.img}" alt="" style="width:85%;height:85%;object-fit:contain;">
    </span>`;
}

function avatarInner(p) {
    if (p && p.avatar_url) {
        const src = API_BASE + p.avatar_url;
        if (/\.(mp4|webm|mov)(\?|$)/i.test(src)) {
            return `<video class="av-photo" src="${src}" autoplay loop muted playsinline></video>`;
        }
        return `<img class="av-photo" src="${src}" alt="" loading="lazy">`;
    }
    const glyph = avatarGlyph(p && p.avatar);
    if (!glyph) {
        return `<svg viewBox="0 0 24 24" width="45%" height="45%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`;
    }
    return `<span class="av-glyph">${glyph}</span>`;
}

function applyAvatarVisual() {
    ['user-avatar', 'profile-page-avatar'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const owned = Array.isArray(profile.owned_decors) ? profile.owned_decors : [];
        const frame = profile.premium ? (profile.frame || 'aurora') : 'aurora';
        const decor = (profile.premium || owned.includes(profile.decor)) ? (profile.decor || '') : '';
        const sig = `${profile.avatar_url || profile.avatar || 0}|${frame}|${decor}|${profile.premium ? 1 : 0}`;
        if (el.dataset.avSig === sig) return;   // не перерисовываем: видео не мигает
        el.dataset.avSig = sig;
        const base = id === 'user-avatar' ? 'avatar' : 'profile-page-avatar';
        el.className = base + ' avatar-frame ' + frameClass(frame);
        el.dataset.decor = decor;
        el.dataset.premium = profile.premium ? '1' : '0';
        el.innerHTML = avatarInner(profile) + '<i class="frame-ring" aria-hidden="true"></i>'
            + '<i class="frame-sparks" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b><b></b></i>'
            + decorLayerHtml(decor);
    });
}

/* Аватар игрока в матче: фото или буква, рамка, украшение, уровень и эло. */
function playerAvatarHtml(p) {
    const frame = (p && p.frame) || 'aurora';
    return `<span class="p-avatar ${frameClass(frame)}" data-decor="${(p && p.decor) || ''}">
        <span class="p-av-in">${avatarInner(p)}</span>
        <i class="frame-ring" aria-hidden="true"></i>
        <i class="frame-sparks" aria-hidden="true"><b></b><b></b><b></b><b></b></i>
        ${decorLayerHtml((p && p.decor) || '')}
        <span class="p-level">${levelImg(p && p.level ? p.level : 1, '')}</span>
    </span>`;
}

/* ---------------------------------------------------- мгновенный отклик */
function flashNow() {
    /* Белая вспышка убрана: экран больше не мерцает. */
}

async function wakeServer() {
    if (Date.now() - lastPing < 25000) return;
    lastPing = Date.now();
    try { await api('/api/keepalive', { timeout: 9000 }); } catch (e) { /* проснётся позже */ }
}

function startKeepAlive() {
    clearInterval(keepAliveTimer);
    wakeServer();
    keepAliveTimer = setInterval(wakeServer, 120000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeServer(); });
}

/* ---------------------------------------------------- профиль */
function cacheProfile() {
    try { localStorage.setItem('flareProfile', JSON.stringify(profile)); } catch (e) { /* полный диск */ }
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
    const lvlEl = document.getElementById('play-level-badge');
    if (lvlEl) lvlEl.innerHTML = levelImg(profile.level);

    const headName = document.getElementById('user-name');
    if (headName) headName.textContent = profile.nick || profile.name || 'Игрок';
    const headTag = document.getElementById('user-tag');
    if (headTag) headTag.textContent = profile.game_id ? `ID: ${profile.game_id} · Эло ${profile.elo}` : `ID: ${currentUser.id}`;

    const pageName = document.getElementById('profile-page-name');
    if (pageName) pageName.textContent = profile.nick || profile.name || 'Игрок';
    const pageId = document.getElementById('profile-page-id');
    if (pageId) pageId.textContent = `ID: ${currentUser.id}${profile.game_id ? ' · ' + profile.game_id : ''}`;
    const pageElo = document.getElementById('profile-page-elo');
    if (pageElo) pageElo.innerHTML = `<b>${profile.elo}</b> эло`;
    const badge = document.getElementById('profile-level-badge');
    if (badge) badge.innerHTML = levelImg(profile.level, 'big');

    renderProfileStats();
    renderV3Stats();
    renderAvatarPicker();
    renderFrames();
    renderDecor();
    applyAvatarVisual();
    renderNotifyDot(profile.unread);
    const helperBtn = document.getElementById('btn-helpers');
    if (helperBtn) helperBtn.style.display = isHelper() ? 'flex' : 'none';
    applyBanState();
    cacheProfile();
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
                ? `Calibrated. Elo ${profile.elo}, ${profile.wins}W / ${profile.losses}L.`
                : `Калибровка пройдена. Эло ${profile.elo}, победы ${profile.wins} / поражения ${profile.losses}.`;
        } else {
            note.textContent = LANG === 'en'
                ? `Play ${10 - calib} more games to get your rating.`
                : `Сыграй ещё ${10 - calib} игр, чтобы получить эло.`;
        }
    }
}

function renderAvatarPicker() {
    const box = document.getElementById('avatar-picker');
    if (!box) return;
    box.innerHTML = `<button class="avatar-hero" onclick="pickAvatarFile()">
        <span class="avatar-hero-badge">${profile.premium ? 'PREMIUM' : 'НУЖЕН PREMIUM'}</span>
        <b>🎬 Поставить анимированную аватарку</b>
        <i>GIF или видео до 10 секунд. Видно всем игрокам в матче.</i>
    </button>`;
    const hint = document.getElementById('avatar-hint');
    if (hint) {
        hint.textContent = profile.premium
            ? 'Загрузи GIF или короткое видео до 10 секунд — аватар будет двигаться у всех в матче.'
            : 'Анимированная аватарка открывается с премиум статусом.';
    }
    const up = document.getElementById('avatar-upload-row');
    if (up) up.style.display = 'none';
}

async function uploadProfileBg(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    if (!window.isTop100) { showToast('Фон доступен только игрокам Топ-100'); return; }
    if (file.size > 20 * 1024 * 1024) { showToast('Файл больше 20 МБ'); return; }
    const reader = new FileReader();
    reader.onload = () => {
        try { localStorage.setItem('flare_profile_bg', reader.result); } catch (e) {}
        const preview = document.getElementById('profile-bg-preview');
        if (preview) {
            if (file.type.startsWith('video/')) {
                preview.innerHTML = `<video src="${reader.result}" autoplay loop muted playsinline style="max-width:100%;border-radius:12px;"></video>`;
            } else {
                preview.innerHTML = `<img src="${reader.result}" alt="" style="max-width:100%;border-radius:12px;">`;
            }
        }
        showToast('Фон сохранён');
        applyProfileBg();
    };
    reader.readAsDataURL(file);
}

function applyProfileBg() {
    const bg = localStorage.getItem('flare_profile_bg');
    const bar = document.querySelector('.profile-bar');
    const page = document.querySelector('.profile-page');
    // главный профиль — фон приложения, без анимированного фона
    if (page) {
        const vid = page.querySelector('.profile-bg-video');
        if (vid) vid.remove();
        page.style.backgroundImage = '';
        page.style.background = '';
    }
    if (!bar) return;
    let vid = bar.querySelector('.profile-bg-video');
    if (bg && bg.startsWith('data:video')) {
        if (!vid) { vid = document.createElement('video'); vid.className = 'profile-bg-video'; vid.autoplay = true; vid.loop = true; vid.muted = true; vid.playsInline = true; vid.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;pointer-events:none;opacity:0.45;'; bar.style.position = 'relative'; bar.insertBefore(vid, bar.firstChild); }
        vid.src = bg; vid.play().catch(()=>{});
        bar.style.backgroundImage = '';
    } else if (bg) {
        if (vid) vid.remove();
        bar.style.backgroundImage = `url(${bg})`;
        bar.style.backgroundSize = 'cover';
        bar.style.backgroundPosition = 'center';
        bar.style.backgroundRepeat = 'no-repeat';
    } else {
        if (vid) vid.remove();
        bar.style.backgroundImage = '';
    }
}

function pickAvatarFile() {
    if (!profile.premium) {
        showToast('Анимированная аватарка — с премиумом');
        return;
    }
    const input = document.getElementById('avatar-file');
    if (!input) return;
    input.onchange = () => uploadAvatar();
    input.click();
}

function renderFrames() {
    const box = document.getElementById('frame-picker');
    if (!box) return;
    const list = profile.frames && profile.frames.length ? profile.frames : DEFAULT_FRAMES;
    box.innerHTML = list.map(f => {
        const active = profile.premium && profile.frame === f.id;
        return `<button class="frame-card${active ? ' selected' : ''}${profile.premium ? '' : ' locked'}" onclick="selectFrame('${f.id}')">
            <span class="frame-preview frame-${f.cls || f.id}"><i></i></span>
            <span class="frame-name">${f.name}</span>
            ${f.id === 'gold' ? '<span class="frame-tag">ЛЕГЕНДА</span>' : ''}
        </button>`;
    }).join('');
    const hint = document.getElementById('frame-hint');
    if (hint) hint.textContent = profile.premium
        ? (LANG === 'en' ? 'Animated frame is visible to other players.' : 'Анимированную рамку видят другие игроки в матчах.')
        : (LANG === 'en' ? 'Frames need Premium.' : 'Рамки открываются с премиум статусом.');
}

function renderDecor() {
    const box = document.getElementById('decor-picker');
    if (!box) return;
    const premiumDecorIds = ['d1', 'd10', 'd11'];
    const baseList = profile.decorations && profile.decorations.length ? profile.decorations : DEFAULT_DECOR;
    const owned = Array.isArray(profile.owned_decors) ? profile.owned_decors : [];
    const ids = new Set();
    if (profile.premium) premiumDecorIds.forEach(id => ids.add(id));
    owned.forEach(id => ids.add(id));
    const list = baseList.filter(d => ids.has(d.id));
    box.innerHTML = list.length ? list.map(d => {
        const active = profile.decor === d.id;
        const locked = !(profile.premium && premiumDecorIds.includes(d.id)) && !owned.includes(d.id);
        const img = d.img ? `<img src="${d.img}" alt="" style="width:48px;height:48px;object-fit:contain;">` : (d.name || '');
        return `            <button class="decor-opt decor-${d.id}${active ? ' selected' : ''}${locked ? ' locked' : ''}" onclick="selectDecor('${d.id}')">
            <span class="decor-thumb" aria-hidden="true">${img}</span><span class="frame-name">${d.name}</span>
        </button>`;
    }).join('') : '<p class="empty-hint">Нет доступных украшений. Купи в магазине или получи от админа.</p>';
    const hint = document.getElementById('decor-hint');
    if (hint) hint.textContent = profile.premium
        ? (LANG === 'en' ? 'Decoration flies around your avatar.' : 'Украшение летает вокруг твоей аватарки в матчах.')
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
    flashNow();
    profile.avatar = id;
    profile.avatar_url = '';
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
    flashNow();
    profile.frame = id;
    renderFrames();
    applyAvatarVisual();
    savePrefs({ frame: id });
}

function selectDecor(id) {
    const owned = Array.isArray(profile.owned_decors) ? profile.owned_decors : [];
    const premiumDecorIds = ['d1', 'd10', 'd11'];
    const allowed = owned.includes(id) || (profile.premium && premiumDecorIds.includes(id));
    if (!allowed) {
        showToast(LANG === 'en' ? 'Premium is required' : 'Нужен премиум статус');
        return;
    }
    haptic('light');
    flashNow();
    profile.decor = profile.decor === id ? '' : id;
    renderDecor();
    applyAvatarVisual();
    savePrefs({ decor: profile.decor });
}

const DECOR_PRICE_STARS = 100;
const DECOR_PRICE_RUB = 150;
function renderShopDecors() {
    const box = document.getElementById('shop-decor-grid');
    if (!box) return;
    const list = (typeof DEFAULT_DECOR !== 'undefined') ? DEFAULT_DECOR : [];
    box.innerHTML = list.map(d => {
        const img = d.img ? `<img src="${d.img}" alt="" style="width:56px;height:56px;object-fit:contain;">` : '';
        return `<button class="shop-decor-card" onclick="buyDecor('${d.id}')">
            <span class="shop-decor-thumb">${img}</span>
            <span class="shop-decor-name">${escapeHtml(d.name)}</span>
            <span class="shop-decor-price"><i class="ico-star"></i>${DECOR_PRICE_STARS} <small>≈ ${DECOR_PRICE_RUB} ₽</small></span>
        </button>`;
    }).join('');
}
function buyDecor(id) {
    const info = (DEFAULT_DECOR || []).find(d => d.id === id);
    const name = info ? info.name : 'украшение';
    const hero = document.getElementById('decor-buy-hero');
    if (hero) hero.innerHTML = info && info.img ? `<img src="${info.img}" alt="" style="width:80px;height:80px;object-fit:contain;">` : '';
    const title = document.getElementById('decor-buy-title');
    if (title) title.textContent = name;
    const text = document.getElementById('decor-buy-text');
    if (text) text.innerHTML = `Чтобы получить «${escapeHtml(name)}», напишите мне в личные сообщения <a href="https://t.me/xeroox9" target="_blank" rel="noopener" style="color:#ffb066;font-weight:800;">@xeroox9</a>. Любые страны — оплата только криптовалютой.`;
    openModal('decor-buy-modal');
}

async function loadProfile(silent) {
    try {
        const res = await api(`/api/profile?user_id=${encodeURIComponent(currentUser.id)}`, { timeout: 9000 });
        if (res && res.profile) {
            const keepAvatar = avatarBusy ? profile.avatar_url : '';
            profile = { ...profile, ...res.profile };
            if (keepAvatar) profile.avatar_url = keepAvatar;
            renderFlareUi();
            syncNotifs(profile.notifs || []);
            syncRegistration();
        }
    } catch (e) {
        if (!silent) showToast(LANG === 'en' ? 'Server is waking up…' : 'Сервер просыпается…');
    }
}

function syncNotifs(list) {
    if (!Array.isArray(list)) return;
    const sig = list.map(n => n.ts + '|' + n.text).join('~');
    if (sig === notifSignature) return;
    const prev = notifSignature;
    notifSignature = sig;
    const fresh = list.filter(n => !prev.includes(n.ts + '|' + n.text));
    const last = fresh[fresh.length - 1];
    if (last && prev) {
        const t = String(last.text || '');
        // матч начался и подобные — всплывающим окном, не в уведомлениях
        if (/матч начался|матч найден|хелпер/i.test(t)) {
            showPopup(t, last.map || '', last.match_id || '');
        } else {
            showToast(t);
        }
    }
    renderUserNotifs(list);
}

function renderNotifyDot(count) {
    const dot = document.getElementById('notify-dot');
    if (!dot) return;
    const n = Number(count) || 0;
    dot.classList.toggle('visible', n > 0);
    dot.dataset.count = n > 9 ? '9+' : String(n);
    document.querySelector('.notify-btn')?.classList.toggle('has-unread', n > 0);
}

/* открыть матч из уведомления или всплывашки */
function notifOpen(id) {
    closeModal('notify-modal');
    if (id) openMatchInfo(id);
    else openMatchFlow();
}

/* ---------- карточки уведомлений ---------- */
function notifCardHtml(n) {
    const raw = String(n.text || '');
    const ts = Number(n.ts) || 0;
    const when = new Date(ts * 1000).toLocaleString();
    const isReport = n.kind === 'report' || /жалоб/i.test(raw);
    const isFound = n.kind === 'match_found' || /матч найден/i.test(raw);
    const win = /победа/i.test(raw) && !/поражение/i.test(raw);
    const lose = /поражение/i.test(raw);
    const eloMatch = raw.match(/[+\-−]\s*\d+/);
    const eloText = eloMatch ? eloMatch[0].replace(/\s+/g, '') : '';
    const mapName = escapeHtml(n.map || '');
    const mapImg = n.map && FLARE_MAP_IMG[n.map] ? FLARE_MAP_IMG[n.map] : '';

    if (isFound) {
        const left = Math.max(0, 30 - Math.round(Date.now() / 1000 - ts));
        return `<button class="notif-card notif-found" type="button" onclick="notifOpen('${n.match_id || ''}')">
            <span class="nf-ico" aria-hidden="true">🎮</span>
            <span class="nf-main">
                <span class="nf-label">Матч найден</span>
                <b class="nf-title">Подтверди участие</b>
                <i class="nf-sub">Осталось ${left} с · нажми, чтобы открыть</i>
            </span>
            <span class="nf-open">Открыть</span>
            <span class="nf-bar" aria-hidden="true"><i style="width:${Math.round(left / 30 * 100)}%"></i></span>
        </button>`;
    }

    if (isReport) {
        return `<div class="notif-card notif-report">
            <span class="nf-ico shield" aria-hidden="true">🛡</span>
            <span class="nf-main">
                <span class="nf-label">Жалоба рассмотрена</span>
                <b class="nf-title">Решение хелпера</b>
                <i class="nf-sub">${escapeHtml(matchNotifyBrief(n))}</i>
            </span>
        </div>`;
    }

    if (n.match_id && (win || lose)) {
        return `<button class="notif-card notif-res ${win ? 'win' : 'lose'}" type="button" onclick="notifOpen('${n.match_id}')">
            <span class="nr-thumb"${mapImg ? ` style="background-image:url('${mapImg}')"` : ''} aria-hidden="true"></span>
            <span class="nf-main">
                <span class="nf-label">Матч завершён${mapName ? ' · ' + mapName : ''}</span>
                <b class="nf-title">${win ? 'Победа' : 'Поражение'}</b>
                <i class="nf-sub">${escapeHtml(matchNotifyBrief(n))}</i>
            </span>
            <span class="nr-elo ${win ? 'pos' : 'neg'}">${escapeHtml(eloText)}</span>
        </button>`;
    }

    return `<div class="notify-item${n.match_id ? ' notify-match' : ''}${win ? ' notify-win' : (lose ? ' notify-lose' : '')}" ${n.match_id ? `onclick="notifOpen('${n.match_id}')"` : ''}>
        <p class="notify-item-last">${escapeHtml(matchNotifyBrief(n))}</p>
        <p class="notify-item-meta">${when}${n.match_id ? ' · открыть матч ›' : ''}</p>
        ${mapImg ? `<span class="notify-item-map" style="background-image:url('${mapImg}')"></span>` : ''}
    </div>`;
}

function renderUserNotifs(list) {
    const box = document.getElementById('user-notify-list');
    if (!box) return;
    const items = (list || []).slice().reverse();
    box.innerHTML = items.length ? items.map(notifCardHtml).join('') : '<p class="empty-hint">Уведомлений пока нет.</p>';
}

/* ---------------------------------------------------- настройки профиля */
function openSettings() {
    haptic('light');
    const nick = document.getElementById('settings-nick');
    if (nick) {
        nick.value = profile.nick || profile.name || '';
        nick.disabled = !!profile.nick_changed;
    }
    const nickHint = document.getElementById('settings-nick-hint');
    if (nickHint) {
        nickHint.textContent = profile.nick_changed
            ? 'Ник уже менялся. Следующая смена — через поддержку.'
            : 'Ник можно сменить один раз. Потом — через поддержку.';
    }
    const gameId = document.getElementById('settings-game-id');
    if (gameId) gameId.textContent = profile.game_id || '—';
    const mail = document.getElementById('settings-method');
    if (mail) mail.textContent = profile.reg_method === 'google' ? 'Google' : 'Telegram';
    openModal('settings-modal');
}

async function saveNickname() {
    const input = document.getElementById('settings-nick');
    const nick = (input?.value || '').trim();
    if (nick.length < 2) { showToast('Ник слишком короткий'); return; }
    flashNow();
    try {
        const res = await api('/api/profile/nickname', {
            method: 'POST', body: { user_id: currentUser.id, nick }, timeout: 12000
        });
        if (!res || !res.profile) throw new Error('bad');
        profile = { ...profile, ...res.profile };
        renderFlareUi();
        openSettings();
        showToast('Ник сохранён');
    } catch (e) {
        showToast(e.status === 403 ? 'Ник можно менять один раз' : 'Не получилось, попробуй ещё');
    }
}

function videoUnder10s(file) {
    return new Promise(resolve => {
        const url = URL.createObjectURL(file);
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
            const d = Number(video.duration);
            URL.revokeObjectURL(url);
            resolve(!d || !isFinite(d) || d <= 10.9);
        };
        video.onerror = () => { URL.revokeObjectURL(url); resolve(true); };
        video.src = url;
    });
}

function avatarProgress(percent, text) {
    const box = document.getElementById('avatar-progress');
    if (!box) return;
    if (percent === null) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = 'block';
    box.innerHTML = `<i style="width:${Math.max(4, Math.min(100, percent))}%"></i><span>${escapeHtml(text || '')}</span>`;
}

function uploadAvatar() {
    const input = document.getElementById('avatar-file');
    const file = input?.files?.[0];
    if (!file) { showToast('Выбери файл аватара'); return; }
    if (!profile.premium) { showToast('Анимированный аватар — с премиумом'); return; }
    if (file.size > 10 * 1024 * 1024) { showToast('Файл больше 10 МБ'); return; }
    if (avatarBusy) { showToast('Аватар уже загружается'); return; }

    const send = () => {
        avatarBusy = true;
        const form = new FormData();
        form.append('user_id', String(currentUser.id));
        form.append('avatar', file);
        avatarProgress(0, 'Загружаем 0%');
        const xhr = new XMLHttpRequest();
        xhr.open('POST', API_BASE + '/api/profile/avatar');
        const avatarHeaders = flareAuthHeaders();
        Object.keys(avatarHeaders).forEach(k => xhr.setRequestHeader(k, avatarHeaders[k]));
        xhr.upload.onprogress = e => {
            if (e.lengthComputable) {
                avatarProgress(Math.round(e.loaded / e.total * 100), `Загружаем ${Math.round(e.loaded / e.total * 100)}%`);
            }
        };
        xhr.onload = () => {
            avatarBusy = false;
            let data = {};
            try { data = JSON.parse(xhr.responseText || '{}'); } catch (err) { data = {}; }
            if (xhr.status >= 200 && xhr.status < 300 && data.ok) {
                profile = { ...profile, ...data.profile };
                renderAvatarPicker();
                applyAvatarVisual();
                avatarProgress(null);
                showToast('Аватар обновлён');
            } else {
                avatarProgress(null);
                showToast(data.error === 'too_big' ? 'Файл больше 10 МБ'
                    : data.error === 'premium_only' ? 'Анимированный аватар — с премиумом'
                    : 'Аватар не загрузился');
            }
            if (input) input.value = '';
        };
        xhr.onerror = () => {
            avatarBusy = false;
            avatarProgress(null);
            showToast('Аватар не загрузился. Проверь интернет');
        };
        xhr.send(form);
    };

    if (/^video\//.test(file.type)) {
        videoUnder10s(file).then(ok => {
            if (!ok) { showToast('Видео длиннее 10 секунд — обрежь до 10'); return; }
            send();
        });
        return;
    }
    send();
}

function logoutAccount() {
    localStorage.removeItem('flareProfile');
    localStorage.removeItem('flareRegDraft');
    haptic('heavy');
    closeModal('settings-modal');
    profile.registered = false;
    profile.nick = '';
    profile.game_id = '';
    openRegistration(true);
    showToast('Вы вышли из аккаунта');
}

/* ---------------------------------------------------- регистрация */
function regDraft() {
    try { return JSON.parse(localStorage.getItem('flareRegDraft') || '{}') || {}; } catch (e) { return {}; }
}
function saveRegDraft(obj) {
    localStorage.setItem('flareRegDraft', JSON.stringify(obj));
}

function openRegistration(reset) {
    if (reset) {
        saveRegDraft({});
        document.getElementById('reg-nick').value = '';
        document.getElementById('reg-game-id').value = '';
        const codeInp = document.getElementById('reg-code');
        if (codeInp) codeInp.value = '';
        const codeBox = document.getElementById('reg-code-display');
        if (codeBox) { codeBox.style.display = 'none'; codeBox.textContent = ''; }
    }
    regStep(1);
    const box = document.getElementById('register-overlay');
    if (box) box.classList.add('active');
}

function syncRegistration() {
    const reg = document.getElementById('register-overlay');
    const login = document.getElementById('login-overlay');
    if (profile.registered) {
        if (reg) reg.classList.remove('active');
        if (login) login.classList.remove('active');
        return;
    }
    if (reg && reg.classList.contains('active')) return;
    if (login && !loginAttempted) login.classList.add('active');
}

/* Вход: в Telegram игрок уже известен, вход мгновенный. */
async function fastLogin() {
    haptic('medium');
    loginAttempted = true;
    const btn = document.getElementById('login-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'ВХОДИМ…'; }
    await wakeServer();
    await loadProfile(false);
    if (btn) { btn.disabled = false; btn.textContent = 'ВОЙТИ В ИГРУ'; }
    const login = document.getElementById('login-overlay');
    if (login) login.classList.remove('active');
    if (profile.registered) {
        showToast(`С возвращением, ${profile.nick || profile.name || 'игрок'}`);
    } else {
        openRegistration(true);
    }
}

function loginToRegister() {
    haptic('light');
    loginAttempted = true;
    const login = document.getElementById('login-overlay');
    if (login) login.classList.remove('active');
    openRegistration(true);
}

function regStep(step) {
    document.querySelectorAll('.reg-step').forEach(el => el.classList.remove('active'));
    const el = document.getElementById('reg-step-' + step);
    if (el) el.classList.add('active');
    const dots = document.querySelectorAll('.reg-dot');
    dots.forEach((d, i) => d.classList.toggle('done', i < step - 1));
}

function regNext(toStep) {
    const draft = regDraft();
    if (toStep === 2) {
        const nick = (document.getElementById('reg-nick').value || '').trim();
        if (nick.length < 2) { showToast('Введи ник в игре'); return; }
        draft.nick = nick;
        saveRegDraft(draft);
    }
    if (toStep === 3) {
        const gid = (document.getElementById('reg-game-id').value || '').trim();
        if (gid.length < 2) { showToast('Введи ID в игре'); return; }
        draft.game_id = gid;
        saveRegDraft(draft);
    }
    haptic('light');
    flashNow();
    regStep(toStep);
}

async function regSendCode(method) {
    const draft = regDraft();
    if (!draft.nick || !draft.game_id) { regStep(1); return; }
    flashNow();
    if (method === 'google') {
        showToast('Вход через Google ещё не подключён. Код придёт в Telegram.');
    }
    const btns = document.querySelectorAll('.reg-method');
    btns.forEach(b => { b.disabled = true; b.style.opacity = '0.6'; });
    showToast('Подключаемся к серверу…');
    try {
        await wakeServer();
        showToast('Отправляем код…');
        let res;
        let lastErr;
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                res = await api('/api/register/start', {
                    method: 'POST',
                    body: { user_id: currentUser.id, nick: draft.nick, game_id: draft.game_id, method },
                    timeout: 60000
                });
                break;
            } catch (e1) {
                lastErr = e1;
                if (attempt < 2) {
                    showToast('Сервер просыпается, ещё секунду…');
                    await new Promise(r => setTimeout(r, 1500));
                    await wakeServer();
                }
            }
        }
        if (!res || !res.ok) throw (lastErr || new Error('bad'));
        saveRegDraft({ ...draft, method });
        const code = res.code ? String(res.code) : '';
        if (code) {
            const box = document.getElementById('reg-code-display');
            if (box) { box.style.display = 'block'; box.textContent = 'Твой код: ' + code; }
            const inp = document.getElementById('reg-code');
            if (inp) inp.value = code;
        }
        regStep(4);
        showToast('Код готов. Нажми «Подтвердить»');
    } catch (e) {
        showToast('Не получилось отправить код. Проверь интернет и попробуй ещё');
        regStep(3);
    } finally {
        btns.forEach(b => { b.disabled = false; b.style.opacity = ''; });
    }
}

async function regResendCode() {
    const draft = regDraft();
    if (!draft.nick || !draft.game_id) { regStep(3); return; }
    flashNow();
    showToast('Отправляем новый код…');
    try {
        await wakeServer();
        const res = await api('/api/register/start', {
            method: 'POST',
            body: { user_id: currentUser.id, nick: draft.nick, game_id: draft.game_id, method: draft.method || 'telegram' },
            timeout: 60000
        });
        if (!res || !res.ok) throw new Error('bad');
        const code = res.code ? String(res.code) : '';
        if (code) {
            const box = document.getElementById('reg-code-display');
            if (box) { box.style.display = 'block'; box.textContent = 'Твой код: ' + code; }
            const inp = document.getElementById('reg-code');
            if (inp) inp.value = code;
        }
        showToast('Новый код готов');
    } catch (e) {
        showToast('Не получилось. Попробуй ещё раз');
    }
}

async function regVerify() {
    const code = (document.getElementById('reg-code').value || '').trim();
    if (code.length !== 6) { showToast('Код из 6 цифр'); return; }
    flashNow();
    const btn = document.querySelector('#reg-step-4 .btn-play');
    if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; btn.textContent = 'Проверяем…'; }
    try {
        await wakeServer();
        let res;
        let lastErr;
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                res = await api('/api/register/verify', {
                    method: 'POST', body: { user_id: currentUser.id, code }, timeout: 30000
                });
                break;
            } catch (e1) {
                lastErr = e1;
                if (attempt < 1) {
                    showToast('Сервер просыпается, ещё секунду…');
                    await new Promise(r => setTimeout(r, 1500));
                    await wakeServer();
                }
            }
        }
        if (!res || !res.ok) throw (lastErr || new Error('bad'));
        profile = { ...profile, ...res.profile };
        renderFlareUi();
        syncRegistration();
        loadProfile(true);
        showToast('Регистрация завершена');
    } catch (e) {
        showToast(e.status === 400 ? 'Неверный или устаревший код' : 'Попробуй ещё раз');
    } finally {
        if (btn) { btn.disabled = false; btn.style.opacity = ''; btn.textContent = 'Подтвердить'; }
    }
}

/* ---------------------------------------------------- матч: поиск */
function openMatchFlow() {
    if (profile.ban) {
        showToast('Вы забанены: ' + (profile.ban.reason || 'нарушение правил'));
        return;
    }
    haptic('medium');
    pickedShot = null;
    matchRenderSig = '';
    openModal('match-modal');
    if (!matchState.match || matchState.phase === 'done') {
        matchState = { phase: 'idle', queue: 0, wait: 0, match: null };
    }
    renderMatchState();
    startMatchWatch();
    wakeServer();
}

function closeMatchModal() {
    closeModal('match-modal');
    stopMatchWatch();
    clearInterval(countdownTimer);
    stopConfirmTimer();
    confirmShellBuilt = false;
    confirmMatchId = null;
}

function startMatchWatch() {
    stopMatchWatch();
    fetchMatchState();
    matchPollTimer = setInterval(fetchMatchState, 3000);
}

function stopMatchWatch() {
    clearInterval(matchPollTimer);
    matchPollTimer = null;
}

async function fetchMatchState() {
    const modal = document.getElementById('match-modal');
    const open = modal && modal.classList.contains('active');
    if (!open && !matchState.match) return;
    try {
        const st = await api(`/api/match/state?user_id=${encodeURIComponent(currentUser.id)}&league=${currentLeague}`, { timeout: 8000 });
        if (!st || !st.ok) return;
        const before = matchState.phase;
        const beforeHelper = (matchState.match && matchState.match.helper_in) || '';
        const beforeMatchId = matchState.match && matchState.match.id;
        matchState = { phase: st.phase, queue: st.queue || 0, wait: st.wait || 0, match: st.match };
        const nowHelper = (matchState.match && matchState.match.helper_in) || '';
        if (nowHelper && nowHelper !== beforeHelper) {
            helperAnnounce(nowHelper);
        } else if (matchState.phase === 'helper' && before !== 'helper') {
            helperAnnounce('Хелпер проверяет ваш матч');
        }
        if (matchState.match && matchState.match.id !== beforeMatchId) applyMatchPresence();
        if (matchState.phase !== 'confirm') { stopConfirmTimer(); confirmShellBuilt = false; confirmMatchId = null; }
        if (matchState.phase === 'done' && before !== 'done') {
            loadProfile(true);
            haptic('heavy');
            openResultSummary(matchState.match);
        }
        if (matchState.phase === 'confirm' && before === 'queue') {
            haptic('heavy');
            flashNow();
            playMatchFoundSound();
            confirmLeft = 30;
            startConfirmTimer();
        }
        renderMatchState();
    } catch (e) { /* ждём следующий тик */ }
}

function matchSignature() {
    const m = matchState.match || {};
    return [
        matchState.phase, matchState.queue, m.id, m.phase, m.map, m.side, m.code,
        m.confirmed, (m.players || []).map(p => p.id + (p.confirmed ? '1' : '0') + (p.avatar_url || '')).join(','),
        m.results_count, m.winner, m.helper, m.my_result, m.no_limit ? 1 : 0,
        m.deadline, m.host_id, m.helper_in, m.rounds_a, m.rounds_b, m.cancel_reason
    ].join('|');
}

function mapCardHtml(name, onclick, extra) {
    return `<button class="map-card" ${onclick || ''}>
        <span class="map-photo" style="background-image:url('${FLARE_MAP_IMG[name] || ''}')"></span>
        <span class="map-name">${name}</span>
        ${extra || ''}
    </button>`;
}

function playerRowHtml(p, me) {
    return `<div class="match-player${p.is_host ? ' is-host' : ''}${me ? ' is-me' : ''}" onclick="openPlayerCard('${p.id}')">
        ${playerAvatarHtml(p)}
        <span class="p-main">
            <span class="p-name">${escapeHtml(p.name || 'Игрок')}</span>
            <span class="p-elo"><b>${p.elo}</b> эло</span>
        </span>
        <span class="p-side-col">
            ${p.confirmed ? '<span class="p-ok">✓</span>' : '<span class="p-wait">…</span>'}
            <button class="p-report" title="Пожаловаться на игрока" onclick="event.stopPropagation(); openReport('${p.id}')">⚠</button>
        </span>
    </div>`;
}

function teamBlock(match) {
    const me = String(currentUser.id);
    const a = (match.players || []).filter(p => p.side === 'a');
    const b = (match.players || []).filter(p => p.side === 'b');
    const slot = (p) => p ? playerRowHtml(p, p.id === me) : `<div class="match-player empty-slot"><span class="p-name">—</span></div>`;
    const block = (list, title) => `<div class="match-team"><span class="match-team-title">${title}</span>
        ${Array.from({length:5}, (_, i) => slot(list[i])).join('')}</div>`;
    return `<div class="match-teams">${block(a, 'CT')}${block(b, 'T')}</div>`;
}

/* ---------- экран «Матч найден» ---------- */
const MF_RINGS = ["linear-gradient(135deg,#7DD3FC,#A78BFA,#F472B6)","linear-gradient(135deg,#FF5A1F,#FFB347)","rgba(255,255,255,.22)","linear-gradient(135deg,#22C55E,#BEF264)","linear-gradient(135deg,#38BDF8,#E0F2FE)","linear-gradient(135deg,#B8860B,#FFE9A8)","rgba(255,255,255,.22)"];
const MF_HUES = [24,200,350,150,265,32,215,335,165,280];

function mfCardBg(hue, isMe) {
    const stripes = `repeating-linear-gradient(115deg,hsl(${hue},40%,26%) 0 9px,hsl(${hue},45%,19%) 9px 18px)`;
    const dark = `linear-gradient(90deg,rgba(6,5,7,.94) 0,rgba(6,5,7,.86) 40%,rgba(6,5,7,.35) 100%)`;
    return `${dark},${stripes}`;
}

function setMatchClose(hide) {
    const card = document.querySelector('#match-modal .match-modal-content');
    if (card) card.classList.toggle('mf-hide-close', !!hide);
}

function buildConfirmShell(m, isEn) {
    const body = document.getElementById('match-body');
    if (!body) return;
    const myId = String(currentUser.id);
    const me = (m && m.players || []).find(p => p.id === myId);
    const meBanner = (function(){
        try { const bg = localStorage.getItem('flare_profile_bg'); if (bg) return bg; } catch(e){}
        return '';
    })();
    const bannerStyle = meBanner ? `background-image:url(${meBanner});` : 'background:linear-gradient(135deg,rgba(255,106,0,.35),rgba(6,5,7,.2));';

    const renderCard = (p, idx, isMe) => {
        const hue = MF_HUES[idx % MF_HUES.length];
        const ring = isMe ? MF_RINGS[0] : MF_RINGS[idx % MF_RINGS.length];
        const avInner = avatarInner(p);
        const name = escapeHtml(p.name || 'Игрок');
        const elo = p.elo || 1000;
        const level = p.level || 1;
        return `<div class="mf-p${isMe ? ' mf-me' : ''}" data-pid="${escapeHtml(p.id)}" style="background:${mfCardBg(hue, isMe)};">
            ${isMe ? `<div class="mf-p-bg" style="${bannerStyle}"></div>` : ''}
            <div class="mf-av" style="background:${ring};">
                <div class="mf-ai">${avInner}</div>
                <span class="mf-lv">${levelImg(level, 'lv-icon')}</span>
            </div>
            <div class="mf-inf">
                <div class="mf-nk">${name}${isMe ? '<em>ТЫ</em>' : ''}</div>
                <div class="mf-el"><b>${elo}</b> эло</div>
                ${isMe ? `<div class="mf-id">ID ${escapeHtml(currentUser.id)}</div>` : ''}
            </div>
            <div class="mf-st w" data-status="wait"></div>
        </div>`;
    };

    const players = (m && m.players) || [];
    const mySide = (me && me.side) || (players.find(p => p.id === myId) || {}).side || 'a';
    const teamMine = players.filter(p => p.side === mySide);
    const teamOpp = players.filter(p => p.side !== mySide);
    const slot = (list, i) => list[i] ? renderCard(list[i], i, list[i].id === myId) : `<div class="mf-p"><span class="mf-nk">—</span></div>`;

    const teamsHtml = `
        <div class="mf-teams">
            <div class="mf-col">
                <h2 class="mf-th">Твоя команда</h2>
                <div class="mf-list" id="mf-team-mine">${Array.from({length:5}, (_,i) => slot(teamMine, i)).join('')}</div>
            </div>
            <div class="mf-col">
                <h2 class="mf-th en">Соперники</h2>
                <div class="mf-list" id="mf-team-opp">${Array.from({length:5}, (_,i) => slot(teamOpp, i)).join('')}</div>
            </div>
        </div>`;

    body.innerHTML = `
        <div class="mf-wrap" id="mf-root">
            <div class="mf-pill"><i></i><span id="mf-pill">Матч найден</span></div>
            <h1 class="mf-title" id="mf-title">Подтверди участие</h1>
            <div class="mf-ring">
                <div class="mf-spin"></div>
                <svg viewBox="0 0 200 200" aria-hidden="true"><defs>
                    <linearGradient id="mf-gO" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF4A3D"/><stop offset=".5" stop-color="#FF7A1A"/><stop offset="1" stop-color="#FFB347"/></linearGradient>
                </defs>
                    <circle class="mf-trk" cx="100" cy="100" r="88"/><circle class="mf-prg" id="mf-prg" cx="100" cy="100" r="88"/>
                </svg>
                <div class="mf-mid"><div class="mf-num" id="mf-num">30</div><div class="mf-sub" id="mf-sub">секунд на подтверждение</div></div>
            </div>
            <div class="mf-cnt">Подтвердили <b id="mf-cn"></b></div>
            <div class="mf-seg" id="mf-seg"></div>
            ${teamsHtml}
            <div class="mf-bar"><button class="mf-btn" id="mf-btn" type="button" onclick="confirmMatch()">Подтвердить участие</button></div>
            <button class="close-btn close-btn-muted" id="mf-exit" style="margin-top:10px;" onclick="leaveCurrentMatch()">ВЫЙТИ ИЗ МАТЧА</button>
        </div>`;
    // сегменты
    const seg = document.getElementById('mf-seg');
    if (seg) { seg.innerHTML = ''; for (let k = 0; k < 10; k++) seg.appendChild(document.createElement('i')); }
    // начальные статусы
    updateConfirmDynamic(m, isEn);
}

function updateConfirmDynamic(m, isEn) {
    if (!m) return;
    const myId = String(currentUser.id);
    const me = (m.players || []).find(p => p.id === myId);
    const ready = !!(me && me.confirmed);
    const confirmed = m.confirmed || 0;
    const allReady = confirmed >= 10;
    const timedOut = (confirmLeft <= 0) && !ready && !allReady;

    const root = document.getElementById('mf-root');
    if (root) {
        root.classList.toggle('mf-low', confirmLeft <= 10 && !allReady && !timedOut && !ready);
        root.classList.toggle('mf-done', allReady);
    }

    const pill = document.getElementById('mf-pill');
    const title = document.getElementById('mf-title');
    const sub = document.getElementById('mf-sub');
    const num = document.getElementById('mf-num');
    const prg = document.getElementById('mf-prg');
    const cn = document.getElementById('mf-cn');
    const seg = document.getElementById('mf-seg');
    const btn = document.getElementById('mf-btn');

    if (timedOut) {
        if (pill) pill.textContent = 'Время вышло';
        if (title) title.textContent = 'Время вышло';
        if (sub) sub.textContent = 'ты не успел';
        if (num) num.textContent = '0';
    } else if (allReady) {
        if (pill) pill.textContent = 'Матч готов';
        if (title) title.textContent = 'Все в сборе';
        if (sub) sub.textContent = 'переход к выбору карты';
        if (num) num.textContent = '10/10';
    } else {
        if (pill) pill.textContent = 'Матч найден';
        if (title) title.textContent = 'Подтверди участие';
        if (sub) sub.textContent = 'секунд на подтверждение';
        if (num) num.textContent = String(Math.max(0, confirmLeft));
    }
    if (prg) prg.style.strokeDashoffset = allReady ? 0 : (553 * (1 - Math.max(0, confirmLeft) / 30));
    if (cn) { cn.textContent = ''; const s = document.createElement('span'); s.textContent = confirmed; cn.appendChild(s); cn.appendChild(document.createTextNode('/10')); }
    if (seg) {
        const cells = seg.children;
        for (let i = 0; i < cells.length; i++) cells[i].className = i < confirmed ? 'on' : '';
    }
    // статусы игроков
    const statusMap = {};
    (m.players || []).forEach(p => { statusMap[p.id] = !!p.confirmed; });
    document.querySelectorAll('.mf-st').forEach(el => {
        // найти pid по родительской карточке
        const card = el.closest('.mf-p');
        const pid = card && card.dataset.pid;
        const ok = pid ? !!statusMap[pid] : false;
        el.className = 'mf-st ' + (ok ? 'ok' : 'w');
        el.textContent = ok ? '✓' : '';
    });
    // кнопка
    if (btn) {
        if (timedOut) {
            btn.className = 'mf-btn bad';
            btn.textContent = 'Искать заново';
            btn.disabled = false;
            btn.onclick = function(){ cancelMatch(); startSearch(); };
        } else if (allReady) {
            btn.className = 'mf-btn';
            btn.textContent = 'Показать ещё раз';
            btn.disabled = true;
        } else if (ready) {
            btn.className = 'mf-btn ok';
            btn.textContent = 'Ты в игре. Ждём остальных';
            btn.disabled = true;
        } else {
            btn.className = 'mf-btn';
            btn.textContent = 'Подтвердить участие';
            btn.disabled = false;
            btn.onclick = function(){ confirmMatch(); };
        }
    }
}

function startConfirmTimer() {
    stopConfirmTimer();
    confirmLeft = (typeof confirmLeft === 'number' && confirmLeft > 0) ? confirmLeft : 30;
    if (confirmLeft <= 0) confirmLeft = 30;
    confirmTimer = setInterval(() => {
        confirmLeft = Math.max(0, confirmLeft - 1);
        const num = document.getElementById('mf-num');
        const prg = document.getElementById('mf-prg');
        const root = document.getElementById('mf-root');
        if (num) num.textContent = String(confirmLeft);
        if (prg) prg.style.strokeDashoffset = 553 * (1 - confirmLeft / 30);
        if (root && confirmLeft <= 10 && confirmLeft > 0) root.classList.add('mf-low');
        if (confirmLeft <= 0) {
            stopConfirmTimer();
            // перерисовать динамику (таймаут-состояние)
            updateConfirmDynamic(matchState.match, LANG === 'en');
        }
    }, 1000);
}

function stopConfirmTimer() {
    if (confirmTimer) { clearInterval(confirmTimer); confirmTimer = null; }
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
    setMatchClose(phase === 'queue' || phase === 'confirm');

    if (phase === 'idle') {
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Start matchmaking?' : 'Начать поиск матча?'}</h2>
            <p class="match-league-line">${isEn ? 'League' : 'Лига'}: <b>${leagueLabel(currentLeague)}</b></p>
            <div class="map-gallery">${FLARE_MAPS.map(x => mapCardHtml(x)).join('')}</div>
            <p class="match-note">${isEn ? '10 players, 5 vs 5. Map and side are picked after the match is found.' : '10 игроков, 5 на 5. Карту и сторону выбирают после того, как матч найдётся.'}</p>
            <button class="send-btn btn-play" onclick="startSearch()">${isEn ? 'Find match' : 'Начать поиск'}</button>`;
    } else if (phase === 'queue') {
        const n = Math.min(10, matchState.queue || 1);
        body.innerHTML = `
            <div class="mf-wrap" id="mfq-root">
                <div class="mf-pill"><i></i><span>${isEn ? 'Searching' : 'Поиск матча'}</span></div>
                <h1 class="mf-title">${isEn ? 'Waiting for players' : 'Ждём игроков'}</h1>
                <div class="mf-ring">
                    <div class="mf-spin"></div>
                    <svg viewBox="0 0 200 200" aria-hidden="true"><defs>
                        <linearGradient id="mf-gQ" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF4A3D"/><stop offset=".5" stop-color="#FF7A1A"/><stop offset="1" stop-color="#FFB347"/></linearGradient>
                    </defs>
                        <circle class="mf-trk" cx="100" cy="100" r="88"/>
                        <circle class="mf-prg" id="mfq-prg" cx="100" cy="100" r="88" style="stroke:url(#mf-gQ);stroke-dashoffset:${553 * (1 - n / 10)};"/>
                    </svg>
                    <div class="mf-mid"><div class="mf-num">${n}</div><div class="mf-sub">${isEn ? 'of 10 players' : 'из 10 игроков'}</div></div>
                </div>
                <div class="mf-cnt">${isEn ? 'In queue' : 'В очереди'} <b>${n}<span>/10</span></b></div>
                <div class="mf-seg">${Array.from({length:10}, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>
                <p class="match-status">${isEn ? 'Players join the same match. Wait a little.' : 'Игроки заходят в тот же матч. Подожди немного.'}</p>
                <div class="map-strip">${FLARE_MAPS.map(x => `<span class="map-mini" style="background-image:url('${FLARE_MAP_IMG[x]}')"><b>${x}</b></span>`).join('')}</div>
                <p class="mf-wait">${isEn ? 'Search time' : 'Ищем'} <b id="match-countdown">${matchState.wait}s</b></p>
                <div class="mf-bar"><button class="mf-btn ok" type="button" onclick="cancelMatch()">${isEn ? 'Cancel' : 'Отменить поиск'}</button></div>
                <button class="close-btn close-btn-muted" style="margin-top:12px" onclick="closeMatchModal()">${isEn ? 'Collapse' : 'Свернуть'}</button>
            </div>`;
        setMatchClose(true);
        startCountdown();
    } else if (phase === 'confirm') {
        // стоп таймера предыдущего состояния не нужен; стартуем если ещё не идёт
        if (!confirmTimer) startConfirmTimer();
        if (!confirmShellBuilt || confirmMatchId !== (m && m.id)) {
            buildConfirmShell(m, isEn);
            confirmShellBuilt = true;
            confirmMatchId = m && m.id;
        }
        setMatchClose(true);
        updateConfirmDynamic(m, isEn);
    } else if (phase === 'pick') {
        const myId = String(currentUser.id);
        const canMap = String(m.map_picker) === myId && !m.map;
        const canSide = String(m.side_picker) === myId && !m.side;
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Map and side' : 'Карта и сторона'}</h2>
            <p class="match-status">${isEn ? 'Map' : 'Карта'}: <b>${m.map || '—'}</b> · ${isEn ? 'Side' : 'Сторона'}: <b>${m.side || '—'}</b></p>
            ${m.map ? `<div class="picked-map" style="background-image:url('${FLARE_MAP_IMG[m.map] || ''}')"><b>${m.map}</b><span>${m.side || ''}</span></div>` : ''}
            ${canMap ? `<div class="pick-block"><span class="section-label">${isEn ? 'You pick the map' : 'Ты выбираешь карту'}</span>
                <div class="pick-maps">${FLARE_MAPS.map(x => mapCardHtml(x, `onclick="pickMatch('map','${x}')"`)).join('')}</div></div>` : ''}
            ${m.map && !m.side ? `<div class="pick-block"><span class="section-label">${isEn ? 'Vote for side' : 'Голосуй за сторону'}</span>
                <div class="side-vote-row">
                    ${FLARE_SIDES.map(x => `<button class="side-vote-btn glass side-${x.toLowerCase()}" onclick="pickMatch('side','${x}')"><span class="side-photo side-photo-${x.toLowerCase()}"></span><span>${x === 'CT' ? 'Сторона CT' : 'Сторона T'}</span></button>`).join('')}
                </div>
                <p class="match-note" id="side-timer">${isEn ? 'Voting ends in 30s' : 'Голосование 30 сек'}</p>
            </div>` : ''}
            ${!canMap && !m.map ? `<p class="match-note">${isEn ? 'The strongest player picks the map.' : 'Карту выбирает сильнейший игрок.'}</p>` : ''}
            ${teamBlock(m)}`;
    } else if (phase === 'room') {
        const isHost = String(m.host_id) === String(currentUser.id);
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Create the room' : 'Создайте комнату'}</h2>
            <div class="room-brief">
                <span><i>${isEn ? 'Mode' : 'Режим'}</i><b>${isEn ? 'Premier, 13 rounds' : 'Премьер, 13 раундов'}</b></span>
                <span><i>${isEn ? 'Map' : 'Карта'}</i><b>${m.map || '—'}</b></span>
                <span><i>${isEn ? 'Side' : 'Сторона'}</i><b>${m.side || '—'}</b></span>
            </div>
            ${m.map ? `<div class="picked-map small" style="background-image:url('${FLARE_MAP_IMG[m.map] || ''}')"><b>${m.map}</b></div>` : ''}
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
            ${m.helper_in ? `<p class="helper-in">🛡 ${escapeHtml(m.helper_in)} зашёл к вам и проверяет матч</p>` : ''}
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
            <p class="match-note">${isEn ? 'The decision comes to your notifications.' : 'Решение придёт в уведомления и в бота.'}</p>
            <button class="close-btn close-btn-muted" onclick="closeMatchModal()">${isEn ? 'Close' : 'Закрыть'}</button>`;
    } else if (phase === 'done') {
        body.innerHTML = resultCardHtml(m, isEn);
    }
    if (['pick', 'room', 'live', 'result'].includes(phase)) {
        body.innerHTML += `<button class="close-btn close-btn-muted" style="margin-top:10px;" onclick="leaveCurrentMatch()">ВЫЙТИ ИЗ МАТЧА</button>`;
    }
}

function formatLeft(sec) {
    const s = Math.max(0, Math.round(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function resultCardHtml(m, isEn) {
    if (m && m.winner === 'cancel') {
        return `<span class="match-found-badge badge-lose">МАТЧ ОТМЕНЁН</span>
            <h2 class="modal-title">+0 ЭЛО</h2>
            <p class="match-status">Причина: <b>${escapeHtml(m.cancel_reason || 'матч отменён')}</b></p>
            <p class="match-note">Эло не изменилось. Можно сразу искать новый матч.</p>
            <button class="send-btn btn-play" onclick="closeMatchModal(); openMatchFlow()">ИСКАТЬ НОВЫЙ МАТЧ</button>
            <button class="close-btn close-btn-muted" onclick="closeMatchModal()">Закрыть</button>`;
    }
    const win = m && m.winner === 'win';
    const rounds = m && m.rounds_a ? `${m.rounds_a}:${m.rounds_b}` : '—';
    return `
        <span class="match-found-badge ${win ? 'badge-win' : 'badge-lose'}">${isEn ? 'Match finished' : 'Матч завершён'}</span>
        <h2 class="modal-title">${win ? (isEn ? 'Victory' : 'Победа') : (isEn ? 'Defeat' : 'Поражение')}</h2>
        <div class="result-score">${rounds}</div>
        <p class="match-status">${isEn ? 'Elo' : 'Эло'}: <b>${profile.elo}</b> · ${isEn ? 'level' : 'уровень'} ${profile.level}</p>
        <p class="match-note">${isEn ? 'Map' : 'Карта'}: ${(m && m.map) || '—'}. ${isEn ? 'Result is saved on the server.' : 'Результат сохранён на сервере.'}</p>
        <button class="send-btn" onclick="openMatchHistory()">${isEn ? 'Match history' : 'История матчей'}</button>
        <button class="close-btn close-btn-muted" onclick="closeMatchModal()">${isEn ? 'Close' : 'Закрыть'}</button>`;
}

function openResultSummary(m) {
    if (!m) return;
    openModal('match-modal');
    renderMatchState();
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

async function startSearch() {
    haptic('medium');
    flashNow();
    await wakeServer();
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
                name: profile.nick || currentUser.first_name,
                username: currentUser.username || '',
                league: currentLeague
            },
            timeout: 15000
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
    haptic('light');
    flashNow();
    stopMatchWatch();
    matchState = { phase: 'idle', queue: 0, wait: 0, match: null };
    try { await api('/api/match/leave', { method: 'POST', body: { user_id: currentUser.id } }); } catch (e) { /* ok */ }
    matchRenderSig = '';
    renderMatchState();
}

async function confirmMatch() {
    // не срабатывает дважды
    const me = matchState.match && (matchState.match.players || []).find(p => p.id === String(currentUser.id));
    if (me && me.confirmed) return;
    haptic('medium');
    flashNow();
    if (matchState.match) {
        const me = (matchState.match.players || []).find(p => p.id === String(currentUser.id));
        if (me) me.confirmed = true;
        matchState.match.confirmed = Math.min(10, (matchState.match.confirmed || 0) + 1);
        matchRenderSig = '';
        renderMatchState();
    }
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
    flashNow();
    if (matchState.match) {
        matchState.match[kind] = value;
        if (matchState.match.map && matchState.match.side) matchState.phase = 'room';
        matchRenderSig = '';
        renderMatchState();
    }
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
    flashNow();
    try {
        await api('/api/match/room', {
            method: 'POST', body: { user_id: currentUser.id, code }, timeout: 12000
        });
        if (matchState.match) matchState.match.code = code;
        matchRenderSig = '';
        renderMatchState();
        showToast(LANG === 'en' ? 'Code sent to all players' : 'Код отправлен всем игрокам');
    } catch (e) { showToast(LANG === 'en' ? 'Try again' : 'Попробуй ещё раз'); }
}

async function startMatchGame() {
    flashNow();
    haptic('heavy');
    try {
        await api('/api/match/start', { method: 'POST', body: { user_id: currentUser.id }, timeout: 12000 });
        if (matchState.match) {
            matchState.match.started_at = Date.now() / 1000;
            matchState.phase = 'live';
        }
        matchRenderSig = '';
        renderMatchState();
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
function copyId(id) {
    if (!id) return;
    const done = () => showToast('ID скопирован');
    if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(String(id)).then(done).catch(() => fallbackCopy(String(id), done));
    } else fallbackCopy(String(id), done);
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
    flashNow();
    const form = new FormData();
    form.append('user_id', String(currentUser.id));
    form.append('result', result);
    form.append('shot', pickedShot);
    try {
        const res = await fetch(API_BASE + '/api/match/result', { method: 'POST', body: form, headers: flareAuthHeaders() });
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

/* ---------------------------------------------------- история матчей */
async function openMatchHistory() {
    haptic('light');
    const box = document.getElementById('history-list');
    if (box) box.innerHTML = '<p class="empty-hint">Загрузка...</p>';
    openModal('history-modal');
    flashNow();
    try {
        const res = await api(`/api/matches/history?user_id=${currentUser.id}`, { timeout: 12000 });
        historyCache = (res && res.history) || [];
        renderHistoryList();
    } catch (e) {
        if (box) box.innerHTML = '<p class="empty-hint">Сервер просыпается, подожди.</p>';
    }
}

function uploadRatingBanner(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { showToast('Файл больше 20 МБ'); input.value = ''; return; }
    const reader = new FileReader();
    reader.onload = (e) => {
        try { localStorage.setItem('ratingBannerBg', e.target.result); applyRatingBannerBg(); } catch (err) { showToast('Не удалось сохранить фон'); }
    };
    reader.readAsDataURL(file);
}
function applyRatingBannerBg() {
    const el = document.getElementById('rating-banner');
    if (!el) return;
    const bg = localStorage.getItem('ratingBannerBg');
    if (bg) { el.style.backgroundImage = `url(${bg})`; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; }
}
let ratingFilter = 'all';
let ratingRegion = 'all';
let ratingCache = [];
const HOF_HUES = [24, 205, 350, 150, 265, 32, 215, 335, 165, 280];
function setRatingFilter(val, btn) {
    ratingFilter = val;
    document.querySelectorAll('.rating-switch[data-rfilter]').forEach(b => b.classList.toggle('active', b.dataset.rfilter === val));
    renderRatingList();
}
function setRatingRegion(val, btn) {
    ratingRegion = val;
    document.querySelectorAll('.rating-switch[data-region]').forEach(b => b.classList.toggle('active', b.dataset.region === val));
    renderRatingList();
}
function renderRatingList() {
    const box = document.getElementById('rating-list');
    const empty = document.getElementById('rating-empty');
    if (!box) return;
    let players = ratingCache.slice();
    if (ratingFilter !== 'all') {
        const lvl = parseInt(ratingFilter, 10);
        players = players.filter(p => (p.level || 1) >= lvl);
    }
    window.isTop100 = ratingCache.some(p => String(p.id) === String(currentUser.id));
    if (!players.length) {
        box.innerHTML = '<p class="empty-hint">Пока никого нет.</p>';
        if (empty) empty.style.display = window.isTop100 ? 'none' : 'flex';
        return;
    }
    const top = players.slice(0, 3);
    const rest = players.slice(3);
    const nick = p => escapeHtml(p.name || p.nick || 'Игрок');
    const hue = i => HOF_HUES[i % HOF_HUES.length];
    let html = '<div class="hof-top">';
    if (top[0]) {
        html += `<button class="hof-hero" type="button" style="--h:${hue(0)}" onclick="openPlayerCard('${top[0].id}')">
            <span class="hof-num">#1</span>
            ${playerAvatarHtml(top[0])}
            <span class="hof-hero-main">
                <b class="hof-name">${nick(top[0])}</b>
                <i class="hof-sub">${top[0].wins || 0}W · ${top[0].losses || 0}L</i>
            </span>
            <span class="hof-big"><b>${top[0].elo}</b><i>эло</i></span>
        </button>`;
    }
    if (top[1] || top[2]) {
        html += '<div class="hof-pair">';
        [1, 2].forEach(i => {
            const p = top[i];
            if (!p) return;
            html += `<button class="hof-tile" type="button" style="--h:${hue(i)}" onclick="openPlayerCard('${p.id}')">
                <span class="hof-num">#${i + 1}</span>
                ${playerAvatarHtml(p)}
                <b class="hof-name">${nick(p)}</b>
                <span class="hof-elo"><b>${p.elo}</b><i>эло</i></span>
            </button>`;
        });
        html += '</div>';
    }
    html += '</div>';
    html += rest.map((p, i) => `
        <button class="hof-row" type="button" style="--h:${hue(i + 3)}" onclick="openPlayerCard('${p.id}')">
            <span class="hof-rank">${i + 4}</span>
            ${playerAvatarHtml(p)}
            <span class="hof-row-main"><b>${nick(p)}</b><i>${p.wins || 0}W · ${p.losses || 0}L</i></span>
            <span class="hof-elo"><b>${p.elo}</b><i>эло</i></span>
        </button>`).join('');
    box.innerHTML = html;
    if (empty) empty.style.display = 'none';
}
async function openRating() {
    haptic('light');
    const box = document.getElementById('rating-list');
    if (box) box.innerHTML = '<p class="empty-hint">Загрузка…</p>';
    const empty = document.getElementById('rating-empty');
    if (empty) empty.style.display = 'none';
    openModal('rating-modal');
    applyRatingBannerBg();
    flashNow();
    try {
        const res = await api(`/api/rating?user_id=${currentUser.id}&limit=100`, { timeout: 12000 });
        ratingCache = (res && res.players) || [];
        renderRatingList();
    } catch (e) {
        if (box) box.innerHTML = '<p class="empty-hint">Сервер просыпается.</p>';
    }
}

let historyView = 'all';
function setHistoryView(val, btn) {
    historyView = val;
    document.querySelectorAll('.report-tab[data-hview]').forEach(b => b.classList.toggle('active', b.dataset.hview === val));
    renderHistoryList();
}
function renderHistoryList() {
    const box = document.getElementById('history-list');
    if (!box) return;
    const me = String(currentUser.id);
    let list = historyCache.slice();
    if (historyView === 'archived') list = list.filter(h => h.helper);
    box.innerHTML = list.length ? list.map((h) => {
        const i = historyCache.indexOf(h);
        const mine = (h.players || []).find(p => String(p.id) === me);
        const win = h.winner === 'win';
        const score = h.rounds_a ? `${h.rounds_a}:${h.rounds_b}` : '—';
        return `<button class="history-card" onclick="openHistoryItem(${i})">
            <span class="history-photo" style="background-image:url('${FLARE_MAP_IMG[h.map] || ''}')"></span>
            <span class="history-main">
                <b>${escapeHtml(h.map || '—')}</b>
                <i>${new Date((h.finished || 0) * 1000).toLocaleString()}</i>
            </span>
            <span class="history-score">${score}</span>
            <span class="history-tag ${win ? 'win' : 'lose'}">${mine ? (win ? 'Победа' : 'Поражение') : (win ? 'CT' : 'T')}</span>
        </button>`;
    }).join('') : '<p class="empty-hint">Матчей пока нет.</p>';
}

function openHistoryItem(index) {
    const h = historyCache[index];
    if (!h) return;
    const isEn = LANG === 'en';
    const hostName = (h.players || []).find(p => p.confirmed)?.name || '';
    const rows = (h.players || []).map(p => `
        <div class="match-player${p.result ? ' has-result' : ''}">
            ${playerAvatarHtml(p)}
            <span class="p-main">
                <span class="p-name">${escapeHtml(p.name || 'Игрок')}</span>
                <span class="p-elo">${p.elo} эло · ${p.side === 'a' ? 'CT' : 'T'}</span>
            </span>
            <span class="p-res ${p.result === 'win' ? 'ok' : (p.result === 'lose' ? 'bad' : '')}">${p.result === 'win' ? 'W' : (p.result === 'lose' ? 'L' : '·')}</span>
        </div>`).join('');
    const body = document.getElementById('match-info-body');
    if (!body) return;
    body.innerHTML = `
        <div class="picked-map" style="background-image:url('${FLARE_MAP_IMG[h.map] || ''}')"><b>${escapeHtml(h.map || '—')}</b><span>${h.rounds_a || 0}:${h.rounds_b || 0}</span></div>
        <p class="match-status">${isEn ? 'Result' : 'Итог'}: <b>${h.winner === 'win' ? 'победа' : 'поражение'}</b> · ${isEn ? 'side' : 'сторона'} <b>${h.side || '—'}</b></p>
        <p class="match-note">${isEn ? 'Finished' : 'Завершён'}: ${new Date((h.finished || 0) * 1000).toLocaleString()}${h.code ? ' · ' + escapeHtml(h.code) : ''}</p>
        <p class="match-note">${isEn ? 'Source' : 'Источник'}: ${escapeHtml(h.source || '—')}</p>
        ${h.helper ? `<p class="helper-in">🛡 ${escapeHtml(h.helper)}</p>` : ''}
        ${h.cancel_reason ? `<p class="match-note">Причина отмены: ${escapeHtml(h.cancel_reason)}</p>` : ''}
        <p class="match-note">${isEn ? 'Confirmed' : 'Подтвердили'}: ${(h.players || []).filter(p => p.confirmed).length}/10${hostName ? ' · ' + escapeHtml(hostName) : ''}</p>
        <div class="match-history-players">${rows}</div>
        ${isHelper() ? `<button class="send-btn btn-approve" onclick="interveneMatch('${h.id}')">ЗАЙТИ В МАТЧ КАК ХЕЛПЕР</button>
        <button class="send-btn" onclick="openHelperResult('${h.id}')">ИТОГИ МАТЧА И РЕШЕНИЕ</button>` : ''}
        <button class="close-btn close-btn-muted" onclick="closeModal('match-info-modal')">Закрыть</button>`;
    openModal('match-info-modal');
}

async function openMatchInfo(matchId) {
    if (!matchId) return;
    haptic('light');
    closeModal('notify-modal');
    flashNow();
    try {
        const res = await api(`/api/match/info?match_id=${matchId}&user_id=${currentUser.id}`, { timeout: 12000 });
        if (!res || !res.ok) throw new Error('bad');
        if (res.live) {
            matchState = { phase: res.match.phase, queue: 0, wait: 0, match: res.match };
            matchRenderSig = '';
            openModal('match-modal');
            renderMatchState();
            startMatchWatch();
            return;
        }
        historyCache = [res.match];
        openHistoryItem(0);
    } catch (e) {
        showToast('Матч не найден');
    }
}

/* ---------------------------------------------------- хелперы */
function isHelper() {
    return !!profile.helper || String(currentUser.id) === String(ADMIN_ID);
}

function openHelpers(tab) {
    if (!isHelper()) {
        showToast('Раздел только для хелперов');
        return;
    }
    haptic('light');
    helperTab = tab || 'rules';
    openModal('helpers-modal');
    renderHelperTabs();
    if (helperTab !== 'rules') loadHelperState();
    clearInterval(helperTimer);
    helperTimer = setInterval(() => {
        if (document.getElementById('helpers-modal')?.classList.contains('active')) loadHelperState(true);
    }, 4000);
}

function renderHelperTabs() {
    document.querySelectorAll('.helper-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === helperTab));
    document.querySelectorAll('.helper-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === helperTab));
}

function switchHelperTab(tab) {
    helperTab = tab;
    haptic('light');
    renderHelperTabs();
    if (tab !== 'rules') loadHelperState();
}

async function loadHelperState(silent) {
    try {
        const res = await api(`/api/helper/state?user_id=${currentUser.id}`, { timeout: 12000 });
        if (!res || !res.ok) return;
        renderHelperChat(res.chat || []);
        renderHelperLog(res.log || [], res.matches || []);
    } catch (e) {
        if (!silent) showToast('Сервер просыпается');
    }
    if (helperTab === 'reports') loadHelperReports(silent);
    if (helperTab === 'bans') loadHelperBans(silent);
    if (helperTab === 'support') loadHelperSupport(silent);
}

/* --- жалобы для хелперов ----------------------------------- */
async function loadHelperSupport(silent) {
    const box = document.getElementById('helper-support-list');
    if (box && !silent) box.innerHTML = '<p class="empty-hint">Загрузка…</p>';
    try {
        const res = await api(`/api/tickets`, { timeout: 12000 });
        const list = Array.isArray(res) ? res : (res && res.tickets) || [];
        if (box) {
            box.innerHTML = list.length ? list.map(t => `
                <button class="report-row" onclick="openTicket('${t.ticket_id || t.id}')">
                    <span class="report-row-top"><b>Тикет #${escapeHtml(String(t.ticket_id || t.id))}</b><i>${new Date((t.created || t.ts || 0) * 1000).toLocaleString()}</i></span>
                    <span class="report-row-mid">${escapeHtml(t.user_name || t.name || 'Игрок')} · ${escapeHtml(t.status || 'Открыт')}</span>
                    <span class="report-row-bot">${escapeHtml((t.last || t.text || '').slice(0, 80))}</span>
                </button>`).join('') : '<p class="empty-hint">Тикетов нет.</p>';
        }
    } catch (e) {
        if (box && !silent) box.innerHTML = '<p class="empty-hint">Сервер просыпается.</p>';
    }
}

async function loadHelperReports(silent) {
    const box = document.getElementById('helper-reports-list');
    if (box && !helperReportsCache.length) box.innerHTML = '<p class="empty-hint">Загрузка…</p>';
    try {
        const res = await api(`/api/mod/reports?user_id=${currentUser.id}&status=${helperReportStatus}`, { timeout: 12000 });
        if (!res || !res.ok) return;
        helperReportsCache = res.reports || [];
        renderHelperReports(res.counts || {});
    } catch (e) {
        if (!silent && box) box.innerHTML = '<p class="empty-hint">Сервер просыпается.</p>';
    }
}

async function loadHelperBans(silent) {
    const box = document.getElementById('helper-bans-list');
    if (box && !silent) box.innerHTML = '<p class="empty-hint">Загрузка…</p>';
    try {
        const res = await api(`/api/mod/bans?user_id=${currentUser.id}`, { timeout: 12000 });
        if (!res || !res.ok) return;
        const bans = res.bans || [];
        if (box) box.innerHTML = bans.length ? bans.map(b => `
            <button class="hresult-row" style="width:100%;text-align:left;cursor:pointer;" onclick="openPlayerCard('${b.id}'); copyId('${b.id}')">
                ${playerAvatarHtml(b)}
                <span style="flex:1;min-width:0;"><b>${escapeHtml(b.name || 'Игрок')}</b><br><i>${escapeHtml(b.reason || '—')} · ${b.by ? 'забанил: ' + escapeHtml(b.by) : ''}${b.until ? ' · до ' + new Date(b.until * 1000).toLocaleString() : ' · навсегда'}</i><br><small style="opacity:.7;">Нажми — открыть профиль · ID скопировать</small></span>
            </button>`).join('') : '<p class="empty-hint">Банов нет.</p>';
    } catch (e) { if (!silent && box) box.innerHTML = '<p class="empty-hint">Сервер просыпается.</p>'; }
}

async function unbanHelperPlayer() {
    const id = (document.getElementById('helper-unban-id')?.value || '').trim();
    const reason = (document.getElementById('helper-unban-reason')?.value || '').trim();
    if (!id) { showToast('Введи ID игрока'); return; }
    try {
        const res = await api('/api/mod/action', {
            method: 'POST', body: { user_id: currentUser.id, target_id: id, action: 'unban', reason: reason || 'Разбан хелпером' }, timeout: 12000
        });
        if (res && res.ok) { showToast('Игрок разбанен'); loadHelperBans(); }
        else throw new Error('bad');
    } catch (e) { showToast('Не получилось разбанить'); }
}

function setReportStatus(status) {
    helperReportStatus = status;
    helperReportsCache = [];
    haptic('light');
    document.querySelectorAll('.report-tab').forEach(b => b.classList.toggle('active', b.dataset.rstatus === status));
    loadHelperReports(false);
}

function renderHelperReports(counts) {
    const box = document.getElementById('helper-reports-list');
    if (!box) return;
    document.querySelectorAll('.report-tab').forEach(b => {
        const n = counts[b.dataset.rstatus] || 0;
        b.textContent = ({ open: 'Активные', closed: 'Закрытые', archived: 'Архив' })[b.dataset.rstatus] + (n ? ` · ${n}` : '');
    });
    box.innerHTML = helperReportsCache.length ? helperReportsCache.map(r => `
        <button class="report-row ${r.status}" onclick="openHelperReport('${r.id}')">
            <span class="report-row-top"><b>${escapeHtml(r.reason || 'Жалоба')}</b><i>${new Date((r.ts || 0) * 1000).toLocaleString()}</i></span>
            <span class="report-row-mid">${escapeHtml(r.reporter || 'Игрок')} → ${escapeHtml(r.target || 'Игрок')}</span>
            <span class="report-row-bot">${r.status === 'open' ? 'Ждёт решения' : (r.status === 'closed' ? 'Закрыта: ' + escapeHtml(r.closed_by || 'хелпер') : 'В архиве')}${r.file ? ' · есть доказательство' : ''}</span>
        </button>`).join('') : '<p class="empty-hint">Жалоб нет.</p>';
}

function openHelperReport(id) {
    const r = helperReportsCache.find(x => x.id === id);
    if (!r) return;
    activeReportId = id;
    haptic('light');
    const body = document.getElementById('report-view-body');
    if (!body) return;
    const evidence = r.file
        ? (/\\.(mp4|webm|mov)$/i.test(r.file)
            ? `<video class="report-evidence" src="${API_BASE}/api/reports/file/${encodeURIComponent(r.file)}" controls playsinline></video>`
            : `<a class="report-evidence-link" href="${API_BASE}/api/reports/file/${encodeURIComponent(r.file)}" target="_blank" rel="noopener"><img class="report-evidence" src="${API_BASE}/api/reports/file/${encodeURIComponent(r.file)}" alt="Доказательство"></a>`)
        : '<p class="mod-note">Доказательства нет.</p>';
    body.innerHTML = `
        <span class="report-view-reason">${escapeHtml(r.reason || 'Жалоба')}</span>
        <div class="report-view-grid">
            <span><i>На кого</i><b>${escapeHtml(r.target || 'Игрок')}</b></span>
            <span><i>Кто пожаловался</i><b>${escapeHtml(r.reporter || 'Игрок')}</b></span>
            <span><i>Номер жалобы</i><b>#${escapeHtml(r.id)}</b></span>
            <span><i>Статус</i><b>${r.status === 'open' ? 'Активная' : r.status === 'closed' ? 'Закрыта' : 'Архив'}</b></span>
        </div>
        ${r.note ? `<p class="mod-note">Комментарий: ${escapeHtml(r.note)}</p>` : ''}
        ${evidence}
        ${r.status !== 'open' ? `
        <button class="big-action mod-check" onclick="reopenHelperReport('${r.id}')">ОТКРЫТЬ ЖАЛОБУ СНОВА</button>` : ''}
        ${r.status === 'open' ? `
        <div class="report-panels">
            <button class="report-panel" onclick="openReportClose()">
                <b>ЗАКРЫТЬ ЖАЛОБУ</b><i>Причина и ваше имя хелпера</i>
            </button>
            <button class="report-panel is-archive" onclick="archiveHelperReport('${r.id}')">
                <b>УБРАТЬ В АРХИВ</b><i>Жалоба сохранится в архиве</i>
            </button>
            <button class="report-panel is-cancel" onclick="openPlayerCard('${r.target_id}')">
                <b>КАРТОЧКА ИГРОКА</b><i>Бан, мут, проверка читов</i>
            </button>
        </div>
        <div id="report-close-box" class="report-close-box" style="display:none;">
            <label class="setting-label" for="report-close-reason">Причина закрытия</label>
            <textarea id="report-close-reason" class="promo-input textarea" placeholder="Что решили: бан 30 дней, предупреждение..."></textarea>
            <label class="setting-label" for="report-close-name">Ваше имя хелпера</label>
            <input type="text" id="report-close-name" class="promo-input" value="${escapeHtml(profile.nick || profile.name || 'Хелпер')}" maxlength="40">
            <button class="send-btn btn-approve" onclick="submitReportClose()">ЗАКРЫТЬ И ПОДТВЕРДИТЬ</button>
        </div>` : `<p class="mod-note">Закрывана: ${escapeHtml(r.closed_by || '—')}${r.close_reason ? ' · ' + escapeHtml(r.close_reason) : ''}</p>`}
        <button class="close-btn close-btn-muted" onclick="closeModal('report-view-modal')">Закрыть панель</button>`;
    openModal('report-view-modal');
}

function openReportClose() {
    const box = document.getElementById('report-close-box');
    if (box) box.style.display = 'block';
    document.getElementById('report-close-reason')?.focus();
}

async function submitReportClose() {
    const reason = (document.getElementById('report-close-reason')?.value || '').trim();
    const name = (document.getElementById('report-close-name')?.value || '').trim();
    if (!reason) { showToast('Напиши причину закрытия'); return; }
    if (!name) { showToast('Напиши имя хелпера'); return; }
    await finishHelperReport('close', reason, name);
}

async function archiveHelperReport(id) {
    const reason = 'Убрана в архив';
    const name = profile.nick || profile.name || 'Хелпер';
    const r = helperReportsCache.find(x => x.id === id);
    if (!r) return;
    await finishHelperReport('archive', reason, name, id);
}

async function finishHelperReport(action, reason, helperName, id) {
    const rid = id || activeReportId;
    if (!rid) return;
    try {
        const res = await api('/api/mod/reports/close', {
            method: 'POST',
            body: { user_id: currentUser.id, report_id: rid, action, reason, helper_name: helperName },
            timeout: 15000
        });
        if (!res || !res.ok) throw new Error('bad');
        closeModal('report-view-modal');
        showToast(action === 'close' ? 'Жалоба закрыта' : 'Жалоба убрана в архив');
        helperReportsCache = [];
        loadHelperReports(false);
    } catch (e) {
        showToast('Не получилось. Попробуй ещё раз');
    }
}

async function reopenHelperReport(id) {
    const rid = id || activeReportId;
    if (!rid) return;
    try {
        const res = await api('/api/mod/reports/reopen', {
            method: 'POST',
            body: { user_id: currentUser.id, report_id: rid },
            timeout: 15000
        });
        if (!res || !res.ok) throw new Error('bad');
        closeModal('report-view-modal');
        showToast('Жалоба снова открыта');
        helperReportsCache = [];
        helperReportStatus = 'open';
        document.querySelectorAll('.report-tab').forEach(b => b.classList.toggle('active', b.dataset.rstatus === 'open'));
        loadHelperReports(false);
    } catch (e) {
        showToast('Не получилось. Попробуй ещё раз');
    }
}

function renderHelperChat(list) {
    const box = document.getElementById('helper-chat-box');
    if (!box) return;
    box.innerHTML = list.length ? list.map(m => `
        <div class="helper-msg${String(m.user_id) === String(currentUser.id) ? ' mine' : ''}">
            <b>${escapeHtml(m.name)}</b>
            <p>${escapeHtml(m.text)}</p>
            <i>${new Date((m.ts || 0) * 1000).toLocaleTimeString()}</i>
        </div>`).join('') : '<p class="empty-hint">Сообщений нет.</p>';
    box.scrollTop = box.scrollHeight;
}

async function sendHelperMsg() {
    const input = document.getElementById('helper-chat-input');
    const text = (input?.value || '').trim();
    if (!text) return;
    input.value = '';
    flashNow();
    try {
        const res = await api('/api/helper/chat', {
            method: 'POST', body: { user_id: currentUser.id, text }, timeout: 12000
        });
        if (res && res.chat) renderHelperChat(res.chat);
    } catch (e) { showToast('Сообщение не ушло'); }
}

function renderHelperLog(log, liveMatches) {
    const box = document.getElementById('helper-log-list');
    if (!box) return;
    const liveIds = new Set((liveMatches || []).map(m => m.id));
    box.innerHTML = log.length ? log.slice().reverse().map((x, i) => {
        const mid = (String(x.text).match(/Матч ([a-f0-9]{6,12})/) || [])[1];
        const open = mid && liveIds.has(mid);
        return `<button class="helper-log-line${open ? ' live' : ''}" ${mid ? `onclick="openHelperMatch('${mid}')"` : ''}>
            <span>${new Date((x.ts || 0) * 1000).toLocaleTimeString()}</span>
            <b>${escapeHtml(x.text)}</b>
            ${open ? '<i class="live-dot"></i>' : ''}
        </button>`;
    }).join('') : '<p class="empty-hint">Лог пуст.</p>';
}

async function openHelperMatch(matchId) {
    haptic('light');
    flashNow();
    try {
        const res = await api(`/api/match/info?match_id=${matchId}&user_id=${currentUser.id}`, { timeout: 12000 });
        if (!res || !res.ok) throw new Error('bad');
        historyCache = [res.match];
        openHistoryItem(0);
    } catch (e) { showToast('Матч не найден'); }
}

async function interveneMatch(matchId) {
    haptic('heavy');
    flashNow();
    try {
        await api('/api/match/intervene', {
            method: 'POST', body: { user_id: currentUser.id, match_id: matchId }, timeout: 12000
        });
        showToast('Игроки получили сообщение о хелпере');
        openHelperResult(matchId);
    } catch (e) { showToast('Не получилось вмешаться'); }
}

/* ---------------------------------------------------- админ-матч и логи */
async function openAdminMatch() {
    haptic('medium');
    openModal('admin-match-modal');
    flashNow();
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
                <button class="mini-btn" onclick="openHelperMatch('${m.id}')">Открыть</button>
                ${m.phase !== 'done' ? `<button class="mini-btn" onclick="interveneMatch('${m.id}')">Вмешаться</button>` : ''}
                ${m.phase !== 'done' ? `<button class="mini-btn" onclick="adminHelperMatch('${m.id}')">Хелпер</button>` : ''}
                ${m.phase !== 'done' ? `<button class="mini-btn ok" onclick="adminFinishMatch('${m.id}','win')">Победа</button>
                <button class="mini-btn bad" onclick="adminFinishMatch('${m.id}','lose')">Поражение</button>` : ''}
            </div>
        </div>`;
    }).join('') : '<p class="empty-hint">Матчей пока нет.</p>';
}

async function adminInstantMatch() {
    haptic('medium');
    flashNow();
    await wakeServer();
    matchState = {
        phase: 'pick', queue: 10, wait: 0,
        match: {
            id: 'local', phase: 'pick', players: [], map_picker: String(currentUser.id),
            side_picker: '', confirmed: 10, map: '', side: '', code: '', no_limit: true,
            results_count: 0, results_needed: 5, host_id: String(currentUser.id)
        }
    };
    matchRenderSig = '';
    closeModal('admin-match-modal');
    openModal('match-modal');
    renderMatchState();
    startMatchWatch();
    try {
        const res = await api('/api/match/admin', {
            method: 'POST',
            body: { user_id: currentUser.id, name: profile.nick || currentUser.first_name, league: currentLeague },
            timeout: 15000
        });
        if (res && res.match) {
            matchState = { phase: res.match.phase, queue: 10, wait: 0, match: res.match };
            matchRenderSig = '';
            renderMatchState();
        }
        showToast('Админ-матч создан: 10/10, без ограничений');
    } catch (e) {
        showToast('Не получилось: сервер просыпается');
    }
}

async function adminHelperMatch(id) {
    try {
        await api('/api/match/helper', {
            method: 'POST',
            body: { user_id: currentUser.id, match_id: id, helper: profile.nick || currentUser.first_name || 'Админ' },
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
            body: { user_id: currentUser.id, match_id: id, action: 'finish', result, helper: profile.nick || currentUser.first_name || 'Админ' },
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

async function grantDecorById() {
    const idInput = document.getElementById('admin-decor-id');
    const nameInput = document.getElementById('admin-decor-name');
    const target = (idInput?.value || '').trim();
    const decorName = (nameInput?.value || '').trim();
    if (!target) { showToast('Введи ID игрока'); return; }
    if (!decorName) { showToast('Введи название украшения'); return; }
    try {
        const res = await api('/api/admin/decor', {
            method: 'POST',
            body: { user_id: currentUser.id, target_id: target, decor_name: decorName },
            timeout: 12000
        });
        if (res && res.ok) {
            showToast('Украшение выдано игроку');
            idInput.value = '';
            nameInput.value = '';
        } else {
            showToast('Не удалось выдать: ' + (res?.error || ''));
        }
    } catch (e) { showToast('Не удалось выдать'); }
}

async function grantEloById() {
    const idInput = document.getElementById('admin-elo-id');
    const amtInput = document.getElementById('admin-elo-amount');
    const target = (idInput?.value || '').trim();
    const amount = parseInt(amtInput?.value || '0', 10);
    if (!target) { showToast('Введи ID игрока'); return; }
    if (!amount) { showToast('Введи количество эло'); return; }
    try {
        const res = await api('/api/admin/elo', {
            method: 'POST',
            body: { user_id: currentUser.id, target_id: target, amount },
            timeout: 12000
        });
        if (res && res.ok) {
            showToast(`Эло начислено: ${amount > 0 ? '+' : ''}${amount}. Теперь ${res.profile.elo}`);
            idInput.value = '';
            amtInput.value = '';
        } else throw new Error('bad');
    } catch (e) { showToast('Не удалось начислить эло'); }
}

async function grantHelperById() {
    const input = document.getElementById('admin-helper-id');
    const target = (input?.value || '').trim();
    if (!target) { showToast('Введи ID игрока'); return; }
    try {
        const res = await api('/api/helper/grant', {
            method: 'POST', body: { user_id: currentUser.id, target_id: target }, timeout: 12000
        });
        showToast(res && res.helper ? 'Хелпер выдан' : 'Доступ хелпера снят');
        input.value = '';
    } catch (e) { showToast('Не удалось'); }
}

/* ---------------------------------------------------- уведомления и поиск */
/* app.js открывает окно уведомлений сам; мы дописываем свои данные и снимаем красную точку. */
window.flareNotifyOpened = function () {
    renderUserNotifs(profile.notifs || []);
    flashNow();
    try {
        api('/api/profile/seen-notifications', {
            method: 'POST', body: { user_id: currentUser.id }, timeout: 9000
        });
    } catch (e) { /* не критично */ }
    profile.unread = 0;
    renderNotifyDot(0);
};

function setLeague(code) {
    if (!LEAGUES[code]) return;
    currentLeague = code;
    localStorage.setItem('flareLeague', code);
    haptic('light');
    flashNow();
    renderFlareUi();
}

function initFlare() {
    renderFlareUi();
    loadProfile(true);
    startKeepAlive();
    clearInterval(profilePollTimer);
    profilePollTimer = setInterval(() => { loadProfile(true); pollMatchPresence(); }, 7000);
    setTimeout(() => { if (!profile.registered) syncRegistration(); }, 800);
    setTimeout(pollMatchPresence, 2500);
}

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

/* design v3: оболочка Telegram и плитки статистики в профиле */
function initV3Shell() {
    try {
        const tg = window.Telegram && window.Telegram.WebApp;
        if (!tg) return;
        if (typeof tg.expand === 'function') tg.expand();
        if (typeof tg.setHeaderColor === 'function') tg.setHeaderColor('#060507');
        if (typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor('#060507');
        if (typeof tg.disableVerticalSwipes === 'function') tg.disableVerticalSwipes();
    } catch (e) {}
}

function renderV3Stats() {
    const tiles = document.getElementById('v3-stats');
    if (!tiles) return;
    const wins = Number(profile.wins) || 0;
    const losses = Number(profile.losses) || 0;
    const games = Number(profile.games) || (wins + losses);
    const kd = profile.kd !== undefined && profile.kd !== null ? Number(profile.kd) : null;
    const wr = games > 0 ? Math.round((wins / games) * 100) : null;
    const set = (key, val) => {
        const el = tiles.querySelector('[data-stat="' + key + '"]');
        if (el) el.textContent = val;
    };
    set('kd', kd !== null && !isNaN(kd) ? kd.toFixed(2) : '—');
    set('wr', wr !== null ? wr + '%' : '—');
    set('games', games > 0 ? String(games) : '—');

    const list = document.getElementById('v3-maps-list');
    if (!list) return;
    const maps = Array.isArray(profile.maps) ? profile.maps : [];
    if (!maps.length) {
        list.innerHTML = '<p class="empty-hint">Данных по картам пока нет.</p>';
        return;
    }
    list.innerHTML = maps.slice(0, 8).map(m => {
        const name = escapeHtml(String(m.map || m.name || 'Карта'));
        const gamesM = Number(m.games) || 0;
        const winsM = Number(m.wins) || 0;
        const pct = gamesM > 0 ? Math.round((winsM / gamesM) * 100) : 0;
        return '<div class="v3-map-row">' +
            '<span class="v3-map-name">' + name + '</span>' +
            '<span class="v3-map-val">' + (gamesM > 0 ? pct + '% · ' + gamesM + ' игр' : '—') + '</span>' +
            '<span class="v3-map-bar"><i style="width:' + pct + '%"></i></span>' +
            '</div>';
    }).join('');
}

document.addEventListener('DOMContentLoaded', () => {
    initV3Shell();
    initFlare();
    if (new URLSearchParams(location.search).get('tab') === 'match') openMatchFlow();
});

/* ============================================================
   v2: крупные панели, живые украшения, хелперы и модерация.
   ============================================================ */

/* --- звук и всплывающее сообщение хелпера ------------------- */
let helperSound = null;
function playHelperSound() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        helperSound = helperSound || new Ctx();
        const ctx = helperSound;
        if (ctx.state === 'suspended') ctx.resume();
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            const at = now + i * 0.09;
            gain.gain.setValueAtTime(0.0001, at);
            gain.gain.exponentialRampToValueAtTime(0.2, at + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.36);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(at);
            osc.stop(at + 0.4);
        });
    } catch (e) { /* звук не критичен */ }
}

function showPopup(text, mapName, matchId) {
    const old = document.querySelector('.match-popup');
    if (old) old.remove();
    const box = document.createElement('div');
    if (/матч найден/i.test(String(text || ''))) {
        box.className = 'match-popup mp-found';
        box.innerHTML = `<span class="mp-ico" aria-hidden="true">🎮</span>
            <span class="mp-text">
                <b class="mp-label">Матч найден</b>
                <strong>Подтверди участие</strong>
                <i>Осталось <span id="mp-left">30</span> с · нажми, чтобы открыть</i>
            </span>
            <button class="mp-open" type="button">Открыть</button>
            <span class="mp-bar" aria-hidden="true"><i></i></span>`;
        box.onclick = () => { box.remove(); notifOpen(matchId || ''); };
        document.body.appendChild(box);
        let left = 30;
        const tick = setInterval(() => {
            left -= 1;
            const el = document.getElementById('mp-left');
            if (el) el.textContent = String(Math.max(0, left));
            if (left <= 0) { clearInterval(tick); box.remove(); }
        }, 1000);
        return;
    }
    box.className = 'match-popup';
    box.innerHTML = `<span class="mp-ico">🎮</span><span class="mp-text"><b>${escapeHtml(text)}</b>${mapName ? `<i>${escapeHtml(mapName)}</i>` : ''}</span>`;
    document.body.appendChild(box);
    setTimeout(() => { box.classList.add('hide'); setTimeout(() => box.remove(), 420); }, 5000);
}

function playMatchFoundSound() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        helperSound = helperSound || new Ctx();
        const ctx = helperSound;
        if (ctx.state === 'suspended') ctx.resume();
        const now = ctx.currentTime;
        [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const at = now + i * 0.12;
            gain.gain.setValueAtTime(0.0001, at);
            gain.gain.exponentialRampToValueAtTime(0.25, at + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.45);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(at);
            osc.stop(at + 0.5);
        });
    } catch (e) { /* звук не критичен */ }
}

function helperAnnounce(name) {
    playHelperSound();
    haptic('heavy');
    const old = document.querySelector('.helper-popup');
    if (old) old.remove();
    const box = document.createElement('div');
    box.className = 'helper-popup';
    box.innerHTML = `<span class="hp-ico">🛡</span><span class="hp-text"><b>Хелпер в матче</b><span>${escapeHtml(name)} зашёл проверить ваш матч. Не выходите из игры.</span></span>`;
    document.body.appendChild(box);
    setTimeout(() => {
        box.classList.add('hide');
        setTimeout(() => box.remove(), 420);
    }, 6000);
}

/* --- бан: серая кнопка и большой баннер -------------------- */
function applyBanState() {
    const ban = profile.ban;
    const banner = document.getElementById('ban-banner');
    const btn = document.getElementById('play-btn');
    if (banner) {
        if (ban) {
            const until = ban.until ? new Date(ban.until * 1000).toLocaleString() : 'навсегда';
            banner.style.display = 'block';
            banner.innerHTML = `<b>ВЫ ЗАБАНЕНЫ</b><span>Причина: ${escapeHtml(ban.reason || 'нарушение правил')}<br>Срок: ${until}</span>`;
        } else {
            banner.style.display = 'none';
            banner.innerHTML = '';
        }
    }
    if (btn) {
        if (ban) {
            btn.disabled = true;
            btn.classList.add('is-banned');
            btn.textContent = 'ВЫ ЗАБАНЕНЫ';
        } else {
            btn.disabled = false;
            btn.classList.remove('is-banned');
            btn.textContent = 'ИГРАТЬ';
        }
    }
}

/* --- активный матч: кнопка возврата ------------------------ */
let presenceBusy = false;
async function pollMatchPresence() {
    if (presenceBusy || !currentUser) return;
    presenceBusy = true;
    try {
        const st = await api(`/api/match/state?user_id=${encodeURIComponent(currentUser.id)}&league=${currentLeague}`, { timeout: 7000 });
        if (st && st.match && st.phase !== 'done' && st.phase !== 'idle') {
            if (!matchState.match || matchState.match.id !== st.match.id) {
                matchState = { phase: st.phase, queue: st.queue || 0, wait: st.wait || 0, match: st.match };
                matchRenderSig = '';
            }
        } else if (matchState.match && !document.getElementById('match-modal')?.classList.contains('active')) {
            matchState = { phase: 'idle', queue: 0, wait: 0, match: null };
        }
    } catch (e) { /* сеть недоступна */ }
    presenceBusy = false;
    applyMatchPresence();
}

function applyMatchPresence() {
    const btn = document.getElementById('resume-match-btn');
    if (!btn) return;
    const active = !!(matchState.match && matchState.phase !== 'done' && matchState.phase !== 'idle');
    btn.style.display = active ? 'block' : 'none';
    if (active) {
        btn.textContent = matchState.phase === 'live' ? 'ВЕРНУТЬСЯ В МАТЧ · ИДЁТ' : 'ВЕРНУТЬСЯ В МАТЧ';
    }
}

async function leaveCurrentMatch() {
    const id = matchState.match && matchState.match.id;
    haptic('heavy');
    try {
        const res = await api('/api/match/dodge', {
            method: 'POST', body: { user_id: currentUser.id, match_id: id }, timeout: 12000
        });
        if (res && res.cancelled) showToast('Игра отменена: 4 игрока вышли');
        else showToast(`Вы вышли из матча (${(res && res.dodged) || 1}/4)`);
    } catch (e) { showToast('Попробуй ещё раз'); }
    closeMatchModal();
    matchState = { phase: 'idle', queue: 0, wait: 0, match: null };
    matchRenderSig = '';
    applyMatchPresence();
    loadProfile(true);
}

/* --- жалоба на игрока -------------------------------------- */
const REPORT_REASONS = [
    ['cheat', 'Читерство / сторонние ПО'],
    ['toxic', 'Оскорбления'],
    ['flood', 'Флуд'],
    ['afk', 'АФК / не зашёл'],
    ['throw', 'Сливает игру / подставной результат'],
    ['other', 'Другое']
];
let reportTarget = '';
let reportReason = '';

function playerById(id) {
    const list = (matchState.match && matchState.match.players) || [];
    let p = list.find(x => String(x.id) === String(id));
    if (p) return p;
    for (const h of historyCache) {
        p = (h.players || []).find(x => String(x.id) === String(id));
        if (p) return p;
    }
    return null;
}

function openReport(id) {
    reportTarget = String(id);
    reportReason = '';
    haptic('light');
    const p = playerById(id);
    const label = document.getElementById('report-target');
    if (label) label.textContent = p ? `Игрок: ${p.name} · ${p.elo} эло` : `ID: ${id}`;
    const box = document.getElementById('report-reasons');
    if (box) {
        box.innerHTML = REPORT_REASONS.map(([key, text]) =>
            `<button class="report-reason" data-reason="${key}" onclick="pickReportReason('${key}')">${text}</button>`).join('');
    }
    const file = document.getElementById('report-file');
    if (file) file.value = '';
    const fileName = document.getElementById('report-file-name');
    if (fileName) fileName.textContent = 'Прикрепить доказательство (скриншот или видео до 20 МБ)';
    const note = document.getElementById('report-note');
    if (note) note.value = '';
    openModal('report-modal');
}

function pickReportReason(key) {
    reportReason = key;
    haptic('light');
    document.querySelectorAll('.report-reason').forEach(b => b.classList.toggle('selected', b.dataset.reason === key));
}

function reportPick(input) {
    const file = input.files && input.files[0];
    const name = document.getElementById('report-file-name');
    if (!file) {
        if (name) name.textContent = 'Прикрепить доказательство (скриншот или видео до 20 МБ)';
        return;
    }
    if (file.size > 20 * 1024 * 1024) {
        input.value = '';
        showToast('Файл больше 20 МБ');
        return;
    }
    if (name) name.textContent = file.name;
}

async function submitReport() {
    const input = document.getElementById('report-file');
    const file = input && input.files && input.files[0];
    if (!reportReason) { showToast('Выбери причину'); return; }
    if (!file) { showToast('Прикрепи доказательство'); return; }
    const note = (document.getElementById('report-note')?.value || '').trim();
    const form = new FormData();
    form.append('user_id', String(currentUser.id));
    form.append('target_id', reportTarget);
    form.append('reason', (REPORT_REASONS.find(r => r[0] === reportReason) || [, reportReason])[1]);
    form.append('note', note);
    form.append('evidence', file);
    try {
        const res = await fetch(API_BASE + '/api/report', { method: 'POST', body: form, headers: flareAuthHeaders() });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'bad');
        closeModal('report-modal');
        showToast('Жалоба отправлена хелперам');
    } catch (e) {
        showToast('Жалоба не ушла, попробуй ещё раз');
    }
}

function openDm(userId, username) {
    haptic('light');
    if (username) {
        const url = `https://t.me/${username}`;
        safeTg(() => { if (tg.openTelegramLink) tg.openTelegramLink(url); else window.open(url, '_blank'); });
    } else {
        showToast('У игрока нет username в Telegram');
    }
}

function toggleBlock(userId) {
    haptic('medium');
    if (!Array.isArray(profile.blocked)) profile.blocked = [];
    const idx = profile.blocked.indexOf(String(userId));
    if (idx >= 0) {
        profile.blocked.splice(idx, 1);
        showToast('Игрок разблокирован');
    } else {
        profile.blocked.push(String(userId));
        showToast('Игрок заблокирован');
    }
    try { localStorage.setItem('flareBlocked', JSON.stringify(profile.blocked)); } catch (e) {}
    // refresh card
    if (playerCardData && String(playerCardData.id) === String(userId)) openPlayerCard(userId, playerCardData);
}

/* --- карточка игрока и модерация --------------------------- */
let playerCardData = null;

async function openPlayerCard(id, data) {
    haptic('light');
    let p = data || playerById(id);
    if (!p && isHelper()) {
        try {
            const res = await api(`/api/mod/search?user_id=${currentUser.id}&q=${encodeURIComponent(id)}`, { timeout: 10000 });
            p = (res.players || [])[0] || null;
        } catch (e) { /* нет сети */ }
    }
    if (!p) { showToast('Профиль не найден'); return; }
    playerCardData = p;
    const body = document.getElementById('player-card-body');
    if (!body) return;
    const isSelf = String(p.id) === String(currentUser.id);
    const canMod = isHelper() && !isSelf;
    // fetch KD + per-map stats
    let stats = null;
    try { stats = await api(`/api/player/stats?user_id=${encodeURIComponent(p.id)}`, { timeout: 10000 }); } catch (e) { /* нет */ }
    const wins = stats?.wins ?? p.wins ?? 0;
    const losses = stats?.losses ?? p.losses ?? 0;
    const kd = stats?.kd ?? (losses ? (wins / losses).toFixed(2) : wins);
    const mapsHtml = (stats?.maps || []).map(m => `
        <div class="stat-map-row">
            <span class="stat-map-name">${escapeHtml(m.map)}</span>
            <span class="stat-map-val">${m.wins}W / ${m.losses}L · ${m.games} игр</span>
        </div>`).join('') || '<p class="empty-hint" style="font-size:12px;">Матчей пока нет.</p>';
    const isBlocked = Array.isArray(profile.blocked) && profile.blocked.includes(String(p.id));
    body.innerHTML = `
        <div class="player-card-banner" style="background-image:url('${FLARE_MAP_IMG.Dust2}');">
            <div class="player-card-avatar-big">${playerAvatarHtml(p)}</div>
        </div>
        <div class="player-card-head" style="margin-top:-30px;position:relative;z-index:2;">
            <div class="player-card-info" style="margin-left:90px;">
                <div class="player-card-name">${escapeHtml(p.name || 'Игрок')}</div>
                <div class="player-card-meta">ID: ${escapeHtml(String(p.id))}${p.game_id ? ' · ' + escapeHtml(p.game_id) : ''}</div>
                <div class="player-card-meta player-card-level">${levelImg(p.level || 1, '')} <span>${p.elo} эло</span></div>
            </div>
        </div>
        <div class="player-stat-grid">
            <span class="stat-pill">ELO <b>${p.elo}</b></span>
            <span class="stat-pill">LVL <b>${p.level || 1}</b></span>
            <span class="stat-pill">Игр <b>${p.games || stats?.games || 0}</b></span>
            <span class="stat-pill">W <b style="color:#4ade80;">${wins}</b></span>
            <span class="stat-pill">L <b style="color:#f87171;">${losses}</b></span>
            <span class="stat-pill">KD <b>${kd}</b></span>
        </div>
        <div class="stat-maps-block">
            <span class="section-label">Статистика по картам</span>
            <div class="stat-maps-list">${mapsHtml}</div>
        </div>
        ${p.ban ? `<p class="mod-note"><b>Бан:</b> ${escapeHtml(p.ban.reason || '')}</p>` : ''}
        ${p.mute ? `<p class="mod-note"><b>Мут:</b> ${escapeHtml(p.mute.reason || '')}</p>` : ''}
        <div class="player-action-row">
            <button class="big-action" onclick="openDm('${p.id}','${escapeHtml(p.username || '')}')">💬 НАПИСАТЬ В ЛС</button>
            <button class="big-action ${isBlocked ? 'is-blocked' : ''}" onclick="toggleBlock('${p.id}')">${isBlocked ? '🔓 РАЗБЛОКИРОВАТЬ' : '🚫 ЗАБЛОКИРОВАТЬ'}</button>
            <button class="big-action mod-ban">⚠ ПОЖАЛОВАТЬСЯ</button>
        </div>
        ${canMod ? `<div class="mod-actions">
            <button class="big-action mod-check" onclick="openModAction('check','${p.id}')">ВЫЗВАТЬ НА ПРОВЕРКУ ЧИТОВ</button>
            <button class="big-action mod-ban" onclick="openModAction('ban','${p.id}')">ЗАБАНИТЬ</button>
            <button class="big-action mod-mute" onclick="openModAction('mute','${p.id}')">ЗАМУТИТЬ</button>
        </div>` : ''}
        ${isHelper() ? '<p class="mod-note" style="margin-top:10px;">Мут: игрок не может писать в чатах, но может писать в поддержку. Бан: нельзя играть и писать в чатах.</p>' : ''}`;
    body.querySelector('.mod-ban')?.addEventListener('click', () => { closeModal('player-card-modal'); openReport(p.id); });
    openStackModal('player-card-modal');
}

/* Модалка поверх другой модалки: не закрывает окно под ней. */
function openStackModal(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.add('active'); el.style.zIndex = '700'; }
}

function levelLabel(level) {
    return `FACEIT уровень ${level || 1}`;
}

const MOD_REASONS = {
    ban: [
        ['Читерство / сторонние ПО', 720],
        ['Оскорбления в чате', 24],
        ['Флуд и спам', 24],
        ['АФК / не зашёл в матч', 24],
        ['Слив игры / подставной результат', 168],
        ['Мошенничество', 0]
    ],
    mute: [
        ['Оскорбления в чате', 24],
        ['Флуд и спам', 24],
        ['Провокации и токсичность', 24],
        ['Другое', 24]
    ]
};
let modAction = '';
let modTarget = '';

let cheatTimerInterval = null;
let cheatTimerEnd = 0;
let cheatTarget = '';

function startCheatTimer(seconds) {
    stopCheatTimer();
    cheatTimerEnd = Date.now() + seconds * 1000;
    const el = document.getElementById('cheat-check-timer');
    const tick = () => {
        const left = Math.max(0, Math.ceil((cheatTimerEnd - Date.now()) / 1000));
        const m = String(Math.floor(left / 60)).padStart(2, '0');
        const s = String(left % 60).padStart(2, '0');
        if (el) el.textContent = `${m}:${s}`;
        if (left <= 0) { stopCheatTimer(); if (el) el.textContent = '00:00'; }
    };
    tick();
    cheatTimerInterval = setInterval(tick, 1000);
}
function stopCheatTimer() {
    if (cheatTimerInterval) { clearInterval(cheatTimerInterval); cheatTimerInterval = null; }
}

function openCheatCheck(targetId) {
    const p = playerById(targetId) || playerCardData || {};
    cheatTarget = String(targetId);
    const targetEl = document.getElementById('cheat-check-target');
    if (targetEl) targetEl.textContent = `Игрок: ${p.name || 'Игрок'} · ID ${targetId}`;
    startCheatTimer(180);
    openStackModal('cheat-check-modal');
}

async function cheatCheckPass() {
    stopCheatTimer();
    try {
        await api('/api/mod/action', {
            method: 'POST',
            body: { user_id: currentUser.id, target_id: cheatTarget, action: 'unmute', reason: 'Проверка читов пройдена', hours: 0 },
            timeout: 12000
        });
    } catch (e) { /* не критично */ }
    closeModal('cheat-check-modal');
    showToast('Игрок проверен, вызов снят');
}

async function cheatCheckRefuse() {
    stopCheatTimer();
    closeModal('cheat-check-modal');
    openModAction('ban', cheatTarget);
    // pre-fill reason
    setTimeout(() => {
        const r = document.getElementById('mod-reason');
        if (r) r.value = 'Отказ от проверки читов';
    }, 100);
}

function cheatCheckAddMinute() {
    const el = document.getElementById('cheat-check-timer');
    if (!el) return;
    const parts = el.textContent.split(':');
    const cur = (parseInt(parts[0] || '0', 10) * 60) + parseInt(parts[1] || '0', 10);
    startCheatTimer(cur + 60);
}

async function cheatCheckBan() {
    stopCheatTimer();
    closeModal('cheat-check-modal');
    openModAction('ban', cheatTarget);
}

async function openModAction(action, targetId) {
    if (!isHelper()) return;
    if (action === 'check') {
        // сразу вызываем проверку читов и открываем меню с Discord + таймером
        modAction = action;
        modTarget = String(targetId);
        try {
            const r = await api('/api/mod/action', {
                method: 'POST',
                body: { user_id: currentUser.id, target_id: modTarget, action: 'check', reason: 'Проверка читов', hours: 0 },
                timeout: 12000
            });
            if (!r || !r.ok) { showToast('Игрок сейчас в матче, вызвать нельзя'); return; }
        } catch (e) {
            if (e.status === 409) { showToast('Игрок сейчас в матче, вызвать нельзя'); return; }
            /* сервер просыпается */
        }
        openCheatCheck(targetId);
        return;
    }
    modAction = action;
    modTarget = String(targetId);
    const p = playerById(targetId) || playerCardData || {};
    const title = action === 'ban' ? 'Бан игрока' : action === 'mute' ? 'Мут игрока' : 'Проверка читов';
    haptic('medium');
    document.getElementById('mod-action-title').textContent = title.toUpperCase();
    document.getElementById('mod-action-target').textContent = `${p.name || 'Игрок'} · ID ${modTarget}`;
    const reasons = document.getElementById('mod-reason');
    const hours = document.getElementById('mod-hours');
    if (reasons) {
        const list = MOD_REASONS[action] || [];
        reasons.innerHTML = list.map(([text]) => `<option value="${text}">${text}</option>`).join('');
        reasons.style.display = list.length ? 'block' : 'none';
        if (list.length && hours) hours.value = String(list[0][1]);
    }
    if (hours) hours.style.display = action === 'check' ? 'none' : 'block';
    document.getElementById('mod-action-confirm').textContent = action === 'check' ? 'ВЫЗВАТЬ' : 'ПРИМЕНИТЬ';
    openStackModal('mod-action-modal');
}

async function confirmModAction() {
    if (!modTarget || !modAction) return;
    const reason = modAction === 'check' ? 'Проверка читов' : (document.getElementById('mod-reason')?.value || 'Нарушение правил');
    const hours = modAction === 'check' ? 0 : Number(document.getElementById('mod-hours')?.value || 24);
    try {
        await api('/api/mod/action', {
            method: 'POST',
            body: { user_id: currentUser.id, target_id: modTarget, action: modAction, reason, hours },
            timeout: 12000
        });
        closeModal('mod-action-modal');
        closeModal('player-card-modal');
        showToast(modAction === 'ban' ? 'Игрок забанен' : modAction === 'mute' ? 'Игрок получил мут' : 'Игрок вызван на проверку');
        const p = playerById(modTarget);
        if (p) p.pending = true;
    } catch (e) {
        showToast('Не получилось. Попробуй ещё раз');
    }
}

let helperSearchCache = [];

async function searchHelperPlayers() {
    const input = document.getElementById('helper-search');
    const q = (input?.value || '').trim();
    const box = document.getElementById('helper-search-results');
    if (!box) return;
    if (!q) { box.innerHTML = '<p class="empty-hint">Введи ник или ID.</p>'; return; }
    box.innerHTML = '<p class="empty-hint">Поиск…</p>';
    try {
        const res = await api(`/api/mod/search?user_id=${currentUser.id}&q=${encodeURIComponent(q)}`, { timeout: 12000 });
        helperSearchCache = res.players || [];
        box.innerHTML = helperSearchCache.length ? helperSearchCache.map((p, i) => `
            <button class="helper-log-line" onclick="openSearchPlayer(${i})">
                <span>${p.level || 1} lvl</span>
                <b>${escapeHtml(p.nick || p.name || 'Игрок')} · ${p.elo} эло · ID ${p.id}</b>
            </button>`).join('') : '<p class="empty-hint">Никого не нашли. Проверь ник или найди по ID.</p>';
    } catch (e) {
        box.innerHTML = '<p class="empty-hint">Сервер просыпается.</p>';
    }
}

function openSearchPlayer(index) {
    const p = helperSearchCache[index];
    if (p) openPlayerCard(p.id, p);
}

/* --- итоги матча для хелпера ------------------------------- */
let helperResultMatch = null;

async function openHelperResult(matchId) {
    if (!isHelper()) return;
    haptic('medium');
    const box = document.getElementById('helper-result-body');
    if (box) box.innerHTML = '<p class="empty-hint">Загрузка…</p>';
    openModal('helper-result-modal');
    try {
        const res = await api(`/api/match/info?match_id=${matchId}&user_id=${currentUser.id}`, { timeout: 12000 });
        if (!res || !res.ok) throw new Error('bad');
        helperResultMatch = res.match;
        renderHelperResult(res.match, res.live);
    } catch (e) {
        if (box) box.innerHTML = '<p class="empty-hint">Матч не найден.</p>';
    }
}

function renderHelperResult(m, live) {
    const box = document.getElementById('helper-result-body');
    if (!box || !m) return;
    const players = m.players || [];
    const shotById = {};
    (m.results || []).forEach(r => { if (r && r.id && r.shot) shotById[String(r.id)] = r.shot; });
    const team = side => players.filter(p => (p.side || (players.indexOf(p) < 5 ? 'a' : 'b')) === side);
    const rows = side => team(side).map(p => `
        <div class="hresult-row" onclick="openPlayerCard('${p.id}')">
            ${playerAvatarHtml(p)}
            <span style="flex:1;min-width:0;"><b>${escapeHtml(p.name || 'Игрок')}</b><br><i>${p.elo || 1000} эло · lvl ${p.level || 1}${p.result ? ' · ' + (p.result === 'win' ? 'победа' : 'поражение') : ''}</i></span>
            ${shotById[String(p.id)] ? `<a class="shot-link" href="${API_BASE}/api/match/screen/${encodeURIComponent(shotById[String(p.id)])}" target="_blank" rel="noopener" title="Открыть скриншот"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg></a>` : ''}
            <span class="p-report">›</span>
        </div>`).join('');
    const score = m.rounds_a ? `${m.rounds_a}:${m.rounds_b}` : '—';
    const done = m.phase === 'done' || !live;
    box.innerHTML = `
        <div class="hresult-head">
            <span class="hresult-num">МАТЧ #${escapeHtml(m.id || '—')}</span>
            <span class="hresult-state ${done ? 'is-done' : 'is-live'}">${done ? 'ЗАКРЫТ · ЭЛО НАЧИСЛЕНО' : 'ИДЁТ'}</span>
        </div>
        <p class="match-status">${escapeHtml(m.map || 'Карта не выбрана')} · счёт <b>${score}</b> · ${done ? 'матч завершён' : 'матч идёт'}</p>
        <div class="hresult-teams">
            <div class="hresult-team">
                <div class="hresult-team-title">Команда #1 · CT · ${team('a').length} игроков</div>
                ${rows('a') || '<p class="empty-hint">Пусто</p>'}
                ${done ? '' : `<button class="big-action win-team" onclick="helperFinish('a')">КОМАНДА #1 ВЫИГРАЛА · +25 ЭЛО</button>`}
            </div>
            <div class="hresult-team">
                <div class="hresult-team-title">Команда #2 · T · ${team('b').length} игроков</div>
                ${rows('b') || '<p class="empty-hint">Пусто</p>'}
                ${done ? '' : `<button class="big-action lose-team" onclick="helperFinish('b')">КОМАНДА #2 ВЫИГРАЛА · +25 ЭЛО</button>`}
            </div>
        </div>
        ${m.cancel_reason ? `<p class="mod-note">Отменён: ${escapeHtml(m.cancel_reason)}</p>` : ''}
        ${done ? `
        <div class="hresult-done-panel">
            <b>Матч закрыт</b>
            <p>Итог записан, эло начислено автоматически.</p>
            <button class="big-action mod-check" onclick="helperReopen()">ОТКРЫТЬ МАТЧ И ВМЕШАТЬСЯ</button>
        </div>` : `
        <div class="hresult-actions">
            <button class="big-action cancel-team" onclick="helperCancelAsk()">МАТЧ ОТМЕНЁН · +0 ЭЛО</button>
        </div>
        <div id="helper-cancel-box" style="display:none; margin-top:8px;">
            <span class="section-label">Причина отмены</span>
            <div class="cancel-reasons">
                <button class="reason-chip" onclick="pickCancelReason('Читерство')">ЧИТЕРСТВО</button>
                <button class="reason-chip" onclick="pickCancelReason('Договорной матч')">ДОГОВОРНОЙ МАТЧ</button>
                <button class="reason-chip" onclick="pickCancelReason('Слив игры')">СЛИВ</button>
                <button class="reason-chip" onclick="pickCancelReason('Игроки не зашли')">НЕ ЗАШЛИ</button>
            </div>
            <textarea id="helper-cancel-reason" class="promo-input textarea" placeholder="Напиши точную причину. Её увидят все игроки."></textarea>
            <button class="send-btn btn-reject" onclick="helperCancelConfirm()">ОТПРАВИТЬ ОТМЕНУ</button>
        </div>`}
        <button class="close-btn close-btn-muted" onclick="closeModal('helper-result-modal')">Закрыть</button>`;
}

function pickCancelReason(text) {
    const box = document.getElementById('helper-cancel-reason');
    if (box) box.value = text + ': ';
    const ask = document.getElementById('helper-cancel-box');
    if (ask) ask.style.display = 'block';
    box?.focus();
}

async function helperReopen() {
    if (!helperResultMatch) return;
    haptic('medium');
    flashNow();
    try {
        await api('/api/match/reopen', {
            method: 'POST', body: { user_id: currentUser.id, match_id: helperResultMatch.id }, timeout: 12000
        });
        showToast('Матч переоткрыт');
    } catch (e) { showToast('Не получилось переоткрыть'); }
    openHelperResult(helperResultMatch.id);
}

async function helperFinish(side) {
    if (!helperResultMatch) return;
    haptic('heavy');
    try {
        await api('/api/match/helper', {
            method: 'POST',
            body: { user_id: currentUser.id, match_id: helperResultMatch.id, action: 'finish', result: side },
            timeout: 15000
        });
        showToast(side === 'a' ? 'Победа команды #1. Эло начислено' : 'Победа команды #2. Эло начислено');
        if (helperResultMatch) helperResultMatch.phase = 'done';
        renderHelperResult(helperResultMatch, false);
        loadProfile(true);
    } catch (e) { showToast('Не получилось. Попробуй ещё раз'); }
}

function helperCancelAsk() {
    const box = document.getElementById('helper-cancel-box');
    if (box) box.style.display = 'block';
}

async function helperCancelConfirm() {
    if (!helperResultMatch) return;
    const reason = (document.getElementById('helper-cancel-reason')?.value || '').trim();
    if (!reason) { showToast('Напиши причину отмены'); return; }
    try {
        await api('/api/match/helper', {
            method: 'POST',
            body: { user_id: currentUser.id, match_id: helperResultMatch.id, action: 'cancel', reason },
            timeout: 15000
        });
        if (helperResultMatch) { helperResultMatch.phase = 'done'; helperResultMatch.winner = 'cancel'; helperResultMatch.cancel_reason = reason; }
        renderHelperResult(helperResultMatch, false);
        showToast('Матч отменён, все игроки получили сообщение');
    } catch (e) { showToast('Не получилось. Попробуй ещё раз'); }
}

/* --- демки ------------------------------------------------- */
function demoPick(input) {
    const file = input.files && input.files[0];
    const label = document.getElementById('demo-file-name');
    if (!file) { if (label) label.textContent = 'Прикрепить файл до 30 МБ'; return; }
    if (file.size > 30 * 1024 * 1024) {
        input.value = '';
        showToast('Файл больше 30 МБ');
        return;
    }
    if (label) label.textContent = `${file.name} · ${(file.size / 1048576).toFixed(1)} МБ`;
}

async function openDemos() {
    haptic('light');
    openModal('demos-modal');
    await loadDemos();
}

async function loadDemos() {
    const box = document.getElementById('demos-list');
    if (!box) return;
    box.innerHTML = '<p class="empty-hint">Загрузка…</p>';
    try {
        const res = await api('/api/demos', { timeout: 12000 });
        const list = res.demos || [];
        box.innerHTML = list.length ? list.map(d => `
            <div class="demo-row">
                <span class="demo-main"><b>${escapeHtml(d.title || 'Хайлайт')}</b><i>${escapeHtml(d.nick || 'Игрок')} · ${(d.size / 1048576).toFixed(1)} МБ · ${new Date((d.ts || 0) * 1000).toLocaleDateString()}</i></span>
                <a class="demo-dl" href="${API_BASE}/api/demos/file/${encodeURIComponent(d.file)}" target="_blank" rel="noopener">Скачать</a>
            </div>`).join('') : '<p class="empty-hint">Демок пока нет. Будь первым.</p>';
    } catch (e) {
        box.innerHTML = '<p class="empty-hint">Сервер просыпается, попробуй ещё раз.</p>';
    }
}

async function uploadDemo() {
    const input = document.getElementById('demo-file');
    const file = input && input.files && input.files[0];
    if (!file) { showToast('Прикрепи файл'); return; }
    const title = (document.getElementById('demo-title')?.value || '').trim() || 'Хайлайт';
    const form = new FormData();
    form.append('user_id', String(currentUser.id));
    form.append('title', title);
    form.append('file', file);
    showToast('Загружаем демку…');
    try {
        const res = await fetch(API_BASE + '/api/demos', { method: 'POST', body: form, headers: flareAuthHeaders() });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'bad');
        if (input) input.value = '';
        const label = document.getElementById('demo-file-name');
        if (label) label.textContent = 'Прикрепить файл до 30 МБ';
        const titleInput = document.getElementById('demo-title');
        if (titleInput) titleInput.value = '';
        showToast('Демка загружена');
        await loadDemos();
    } catch (e) {
        showToast('Демка не загрузилась');
    }
}

/* --- поддержка: хелперы или разработчик -------------------- */
function startSupport(kind) {
    haptic('light');
    const hint = document.getElementById('support-target-hint');
    const area = document.getElementById('support-message');
    const label = kind === 'dev' ? 'Главный разработчик' : 'Хелперы';
    if (hint) hint.textContent = `Сообщение уйдёт: ${label}.`;
    if (area) {
        const clean = area.value.replace(/^\[[^\]]+\]\s*/, '');
        area.value = `[${label}] ${clean}`.trim();
        area.focus();
    }
    showToast(`Поддержка: ${label}`);
}

/* --- короткий текст уведомления ---------------------------- */
function matchNotifyBrief(n) {
    const text = String(n.text || '').replace(/\s+/g, ' ').trim();
    if (text.length <= 110) return text;
    return text.slice(0, 107) + '…';
}

setTimeout(applyProfileBg, 800);
setTimeout(renderShopDecors, 900);
