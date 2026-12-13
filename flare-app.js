/* ============================================================
   FLARE FACEIT — всё на сервере: профиль, матчи, рамки, премиум,
   история матчей, хелперы и регистрация.
   ============================================================ */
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
    { id: 'd1', name: '10_Astronaut-Helmet', img: 'assets/decor/10_Astronaut-Helmet.png' },
    { id: 'd2', name: '10_Black-Hole', img: 'assets/decor/10_Black-Hole.png' },
    { id: 'd3', name: '10_Constellations', img: 'assets/decor/10_Constellations.png' },
    { id: 'd4', name: '10_Solar-Orbit', img: 'assets/decor/10_Solar-Orbit.png' },
    { id: 'd5', name: '10_Stardust', img: 'assets/decor/10_Stardust.png' },
    { id: 'd6', name: '10_UFO', img: 'assets/decor/10_UFO.png' },
    { id: 'd7', name: '11_Gyoko-Green', img: 'assets/decor/11_Gyoko-Green.png' },
    { id: 'd8', name: '11_Gyoko-Pink', img: 'assets/decor/11_Gyoko-Pink.png' },
    { id: 'd9', name: '1_Angry', img: 'assets/decor/1_Angry.png' },
    { id: 'd10', name: '1_In-Love', img: 'assets/decor/1_In-Love.png' },
    { id: 'd11', name: '1_Radiating-Energy', img: 'assets/decor/1_Radiating-Energy.png' },
    { id: 'd12', name: '1_Shocked', img: 'assets/decor/1_Shocked.png' },
    { id: 'd13', name: '1_Soul-Leaving-Body', img: 'assets/decor/1_Soul-Leaving-Body.png' },
    { id: 'd14', name: '1_Starry-Eyed', img: 'assets/decor/1_Starry-Eyed.png' },
    { id: 'd15', name: '1_Sweat-Drops', img: 'assets/decor/1_Sweat-Drops.png' },
    { id: 'd16', name: '1_cat-ears', img: 'assets/decor/1_cat-ears.png' },
    { id: 'd17', name: '1_dismay', img: 'assets/decor/1_dismay.png' },
    { id: 'd18', name: '1_heartbloom', img: 'assets/decor/1_heartbloom.png' },
    { id: 'd19', name: '1_in-tears', img: 'assets/decor/1_in-tears.png' },
    { id: 'd20', name: '1_ki-energy', img: 'assets/decor/1_ki-energy.png' },
    { id: 'd21', name: '1_rage', img: 'assets/decor/1_rage.png' },
    { id: 'd22', name: '2_Cybernetic', img: 'assets/decor/2_Cybernetic.png' },
    { id: 'd23', name: '2_Digital Sunrise', img: 'assets/decor/2_Digital Sunrise.png' },
    { id: 'd24', name: '2_Glitch', img: 'assets/decor/2_Glitch.png' },
    { id: 'd25', name: '2_Implant', img: 'assets/decor/2_Implant.png' },
    { id: 'd26', name: '3_DISXCORE Headset', img: 'assets/decor/3_DISXCORE Headset.png' },
    { id: 'd27', name: '3_Futuristic UI', img: 'assets/decor/3_Futuristic UI.png' },
    { id: 'd28', name: '3_Smoke', img: 'assets/decor/3_Smoke.png' },
    { id: 'd29', name: '4_Defensive Shield', img: 'assets/decor/4_Defensive Shield.png' },
    { id: 'd30', name: '4_Fairy Sprites', img: 'assets/decor/4_Fairy Sprites.png' },
    { id: 'd31', name: '4_Flaming Sword', img: 'assets/decor/4_Flaming Sword.png' },
    { id: 'd32', name: '4_GLowing Runes', img: 'assets/decor/4_GLowing Runes.png' },
    { id: 'd33', name: '4_Magical Potion', img: 'assets/decor/4_Magical Potion.png' },
    { id: 'd34', name: '4_Skull Medallion', img: 'assets/decor/4_Skull Medallion.png' },
    { id: 'd35', name: '4_Treasure and Key', img: 'assets/decor/4_Treasure and Key.png' },
    { id: 'd36', name: '4_Wizard\'s Staff', img: 'assets/decor/4_Wizard\'s Staff.png' },
    { id: 'd37', name: '5_Dragon\'s Smile', img: 'assets/decor/5_Dragon\'s Smile.png' },
    { id: 'd38', name: '5_Fan Fluorish', img: 'assets/decor/5_Fan Fluorish.png' },
    { id: 'd39', name: '5_Firecrackers', img: 'assets/decor/5_Firecrackers.png' },
    { id: 'd40', name: '5_Koi Pond', img: 'assets/decor/5_Koi Pond.png' },
    { id: 'd41', name: '5_Lucky Envelopes', img: 'assets/decor/5_Lucky Envelopes.png' },
    { id: 'd42', name: '5_Lunar Lanterns', img: 'assets/decor/5_Lunar Lanterns.png' },
    { id: 'd43', name: '6_Air', img: 'assets/decor/6_Air.png' },
    { id: 'd44', name: '6_Balance', img: 'assets/decor/6_Balance.png' },
    { id: 'd45', name: '6_Earth', img: 'assets/decor/6_Earth.png' },
    { id: 'd46', name: '6_Fire', img: 'assets/decor/6_Fire.png' },
    { id: 'd47', name: '6_Lightning', img: 'assets/decor/6_Lightning.png' },
    { id: 'd48', name: '6_Water', img: 'assets/decor/6_Water.png' },
    { id: 'd49', name: '7_Chromawave', img: 'assets/decor/7_Chromawave.png' },
    { id: 'd50', name: '7_Cozy-Cat', img: 'assets/decor/7_Cozy-Cat.png' },
    { id: 'd51', name: '7_Cozy-Headphones', img: 'assets/decor/7_Cozy-Headphones.png' },
    { id: 'd52', name: '7_Doodling', img: 'assets/decor/7_Doodling.png' },
    { id: 'd53', name: '7_Oasis', img: 'assets/decor/7_Oasis.png' },
    { id: 'd54', name: '7_Rainy-Mood', img: 'assets/decor/7_Rainy-Mood.png' },
    { id: 'd55', name: '8_a-hint-of-clove', img: 'assets/decor/8_a-hint-of-clove.png' },
    { id: 'd56', name: '8_blade-storm', img: 'assets/decor/8_blade-storm.png' },
    { id: 'd57', name: '8_frag-out', img: 'assets/decor/8_frag-out.png' },
    { id: 'd58', name: '8_omens-cowl', img: 'assets/decor/8_omens-cowl.png' },
    { id: 'd59', name: '8_reynas-leer', img: 'assets/decor/8_reynas-leer.png' },
    { id: 'd60', name: '9_butterflies', img: 'assets/decor/9_butterflies.png' },
    { id: 'd61', name: '9_dandelion-duo', img: 'assets/decor/9_dandelion-duo.png' },
    { id: 'd62', name: '9_honeyblossom', img: 'assets/decor/9_honeyblossom.png' },
    { id: 'd63', name: '9_hug-the-rainbow', img: 'assets/decor/9_hug-the-rainbow.png' },
    { id: 'd64', name: '9_strawberry-vine', img: 'assets/decor/9_strawberry-vine.png' },
    { id: 'd65', name: '9_the-petal-pack', img: 'assets/decor/9_the-petal-pack.png' },
];
const DECOR_LABEL = { ak: 'AK-47', glock: 'GLOCK' };
/* Нарисованные украшения вместо эмодзи. */
const DECOR_SVG = {
    monkey: `<svg class="dec-svg" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M20 30 C22 20 30 16 32 16 C34 16 42 20 44 30 C46 40 40 50 32 50 C24 50 18 40 20 30Z" fill="#7a4a22"/>
        <path d="M24 33 C25 25 29 21 32 21 C35 21 39 25 40 33 C41 41 37 46 32 46 C27 46 23 41 24 33Z" fill="#b98252"/>
        <ellipse cx="32" cy="34" rx="6" ry="7" fill="#e8c39a"/>
        <circle cx="29" cy="31" r="1.5" fill="#1b1109"/>
        <circle cx="35" cy="31" r="1.5" fill="#1b1109"/>
        <path d="M29.5 37 Q32 39.5 34.5 37" stroke="#4a2c14" stroke-width="1.2" fill="none" stroke-linecap="round"/>
        <circle cx="18" cy="29" r="5" fill="#7a4a22"/><circle cx="18" cy="29" r="2.6" fill="#e8c39a"/>
        <circle cx="46" cy="29" r="5" fill="#7a4a22"/><circle cx="46" cy="29" r="2.6" fill="#e8c39a"/>
        <path d="M20 26 C18 18 22 13 26 11" stroke="#7a4a22" stroke-width="3.4" fill="none" stroke-linecap="round"/>
        <path d="M44 26 C46 18 42 13 38 11" stroke="#7a4a22" stroke-width="3.4" fill="none" stroke-linecap="round"/>
        <path d="M32 49 C33 55 39 56 41 52 C43 49 39 47 37 49" stroke="#7a4a22" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M26 11 L36 11" stroke="#2f9d4e" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`,
    tiger: `<svg class="dec-svg" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M12 20 L10 6 L23 14Z" fill="#e88b1d"/><path d="M52 20 L54 6 L41 14Z" fill="#e88b1d"/>
        <path d="M12 20 L11.5 10 L20 15Z" fill="#ffc0a0"/><path d="M52 20 L52.5 10 L44 15Z" fill="#ffc0a0"/>
        <path d="M32 10 C45 10 52 20 52 31 C52 45 43 54 32 54 C21 54 12 45 12 31 C12 20 19 10 32 10Z" fill="#f2921d"/>
        <path d="M32 26 C38 26 42 30 42 36 C42 45 37 50 32 50 C27 50 22 45 22 36 C22 30 26 26 32 26Z" fill="#fff1e0"/>
        <path d="M13 24 L21 27 L14 29Z" fill="#2a1a0c"/><path d="M51 24 L43 27 L50 29Z" fill="#2a1a0c"/>
        <path d="M19 35 L25 37 L20 39Z" fill="#2a1a0c"/><path d="M45 35 L39 37 L44 39Z" fill="#2a1a0c"/>
        <path d="M26 33 L30 35" stroke="#2a1a0c" stroke-width="1.6"/><path d="M38 33 L34 35" stroke="#2a1a0c" stroke-width="1.6"/>
        <ellipse cx="28" cy="33" rx="2" ry="2.4" fill="#1b1109"/><ellipse cx="36" cy="33" rx="2" ry="2.4" fill="#1b1109"/>
        <path d="M29 40 L32 43 L35 40 Q32 39 29 40Z" fill="#d95b5b"/>
        <path d="M28 46 Q32 44 36 46" stroke="#2a1a0c" stroke-width="1.4" fill="none"/>
        <path d="M30 44 L30 48 M34 44 L34 48" stroke="#fff" stroke-width="1.4"/>
    </svg>`,
    ak: `<svg class="dec-svg" viewBox="0 0 104 42" aria-hidden="true">
        <path d="M6 18 L24 15 L28 20 L22 27 L7 26Z" fill="#8a5a2b"/>
        <path d="M6 18 L24 15 L24 20 L8 23Z" fill="#a8703b"/>
        <rect x="24" y="15" width="24" height="10" rx="1.6" fill="#6f7783"/>
        <rect x="24" y="15" width="24" height="3" rx="1" fill="#939ba8"/>
        <path d="M40 25 L52 25 L50 39 L38 39Z" fill="#6b421f"/>
        <path d="M42 25 L48 25 L47 38 L41 38Z" fill="#8a5a2b"/>
        <path d="M47 25 L54 25 L58 36 L51 36Z" fill="#4b515b"/>
        <rect x="48" y="18" width="18" height="4" rx="1.2" fill="#4b515b"/>
        <rect x="64" y="16" width="36" height="3" rx="1.4" fill="#aab3c2"/>
        <rect x="64" y="12" width="9" height="4" rx="1" fill="#6f7783"/>
        <rect x="86" y="18" width="14" height="2.4" rx="1" fill="#c3ccda"/>
        <rect x="98" y="17" width="4" height="3.4" rx="1" fill="#dfe7f3"/>
        <rect x="30" y="9" width="3" height="6" rx="1" fill="#5b626e"/>
        <circle cx="26" cy="21" r="2.2" fill="#3a3f47"/>
    </svg>`,
    glock: `<svg class="dec-svg" viewBox="0 0 62 42" aria-hidden="true">
        <rect x="4" y="8" width="44" height="9" rx="2" fill="#3f454f"/>
        <rect x="4" y="8" width="44" height="3.4" rx="1.7" fill="#59616d"/>
        <rect x="48" y="11" width="7" height="3.4" rx="1.2" fill="#aab3c2"/>
        <path d="M12 17 L26 17 L24 39 L13 39Z" fill="#3a4048"/>
        <path d="M25 17 L32 17 L36 30 L27 30Z" fill="#2e3339"/>
        <path d="M15 20 L22 20 L21 26 L15 26Z" fill="#22272d"/>
        <rect x="35" y="14" width="5" height="2" rx="1" fill="#7f8895"/>
        <path d="M8 6 L14 6 L14 9 L8 9Z" fill="#2b3037"/>
    </svg>`,
    tree: `<svg class="dec-svg" viewBox="0 0 64 64" aria-hidden="true">
        <rect x="29" y="46" width="6" height="12" rx="1.6" fill="#6b421f"/>
        <path d="M32 6 L44 26 L38 25 L48 40 L40 39 L50 54 L14 54 L24 39 L16 40 L26 25 L20 26Z" fill="#177a3d"/>
        <path d="M32 6 L44 26 L38 25 L48 40 L40 39 L50 54 L32 54Z" fill="#0f5c2d"/>
        <path d="M22 22 L42 22 M19 36 L45 36 M16 50 L48 50" stroke="#cfe6d6" stroke-width="2" opacity="0.35"/>
        <circle cx="25" cy="30" r="2" fill="#ffd166"/><circle cx="39" cy="33" r="2" fill="#ff6b6b"/>
        <circle cx="30" cy="44" r="2" fill="#7dd3fc"/><circle cx="41" cy="47" r="2" fill="#ffd166"/>
        <path d="M32 2 L34.4 7 L32 9 L29.6 7Z" fill="#ffe066"/>
    </svg>`,
    moon: `<svg class="dec-svg" viewBox="0 0 64 64" aria-hidden="true"><path d="M40 8 C29 12 22 22 22 32 C22 44 30 54 42 56 C30 60 14 51 12 34 C10 19 22 7 36 7 C38 7 39 7 40 8Z" fill="#e6efff"/><circle cx="24" cy="26" r="2.4" fill="#c2d4f0"/><circle cx="30" cy="40" r="3" fill="#c2d4f0"/></svg>`,
    star: `<svg class="dec-svg" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5 L39.6 24 L60 25.5 L44.5 38.5 L49.5 58 L32 47 L14.5 58 L19.5 38.5 L4 25.5 L24.4 24Z" fill="#ffe066"/><path d="M32 14 L36.4 27 L50 28 L39.5 36.5 L43 49.5 L32 42.5 L21 49.5 L24.5 36.5 L14 28 L27.6 27Z" fill="#fff3b0"/></svg>`,
    bolt: `<svg class="dec-svg" viewBox="0 0 64 64" aria-hidden="true"><path d="M38 3 L13 36 L29 36 L25 61 L51 26 L34 26Z" fill="#8fe0ff"/><path d="M38 3 L13 36 L29 36 L25 61 L35 44 L30 44 L41 22 L32 22Z" fill="#dff5ff"/></svg>`,
    crown: `<svg class="dec-svg" viewBox="0 0 64 64" aria-hidden="true"><path d="M8 24 L20 34 L32 14 L44 34 L56 24 L51 52 L13 52Z" fill="#ffd166"/><path d="M13 52 L51 52 L49 57 L15 57Z" fill="#c99b1e"/><circle cx="32" cy="38" r="3.4" fill="#ff5a5a"/><circle cx="20" cy="42" r="2.4" fill="#38bdf8"/><circle cx="44" cy="42" r="2.4" fill="#38bdf8"/></svg>`
};

function decorIcon(id) {
    return DECOR_SVG[id] || DECOR_GLYPH[id] || '';
}
const AVATAR_GLYPHS = ['', 'F', 'I', 'N', 'T', 'X', 'A', 'Z', 'K', 'R'];

let profile = {
    name: currentUser.first_name || 'Игрок', nick: '', game_id: '', registered: false,
    elo: 1000, level: 1, calib: 0, games: 0, wins: 0, losses: 0, avatar: 0,
    avatar_url: '', frame: 'aurora', decor: '', premium: false, unread: 0,
    helper: false, nick_changed: 0, premium_until: 0, notifs: [],
    frames: DEFAULT_FRAMES, decorations: DEFAULT_DECOR
};
try {
    const cached = JSON.parse(localStorage.getItem('flareProfile') || 'null');
    if (cached && String(cached.id) === String(currentUser.id)) profile = { ...profile, ...cached };
} catch (e) { /* нет кэша */ }

let currentLeague = localStorage.getItem('flareLeague') || 'normal';
let matchState = { phase: 'idle', queue: 0, wait: 0, match: null };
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
        <img src="${info.img}" alt="" style="width:70%;height:70%;object-fit:contain;">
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
        const frame = profile.premium ? (profile.frame || 'aurora') : 'aurora';
        const decor = profile.premium ? (profile.decor || '') : '';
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
        <span class="p-level">${p && p.level ? p.level : 1}</span>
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
    const page = document.querySelector('.profile-page');
    if (!page) return;
    if (bg) {
        page.style.backgroundImage = `url(${bg})`;
        page.style.backgroundSize = 'cover';
        page.style.backgroundPosition = 'center';
        page.style.backgroundRepeat = 'no-repeat';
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
    const list = profile.decorations && profile.decorations.length ? profile.decorations : DEFAULT_DECOR;
    box.innerHTML = list.map(d => {
        const active = profile.premium && profile.decor === d.id;
        const img = d.img ? `<img src="${d.img}" alt="" style="width:48px;height:48px;object-fit:contain;">` : (d.name || '');
        return `            <button class="decor-opt decor-${d.id}${active ? ' selected' : ''}${profile.premium ? '' : ' locked'}" onclick="selectDecor('${d.id}')">
            <span class="decor-thumb" aria-hidden="true">${img}</span><span class="frame-name">${d.name}</span>
        </button>`;
    }).join('');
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
    if (!profile.premium) {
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
    if (last && prev) showToast(last.text);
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

function renderUserNotifs(list) {
    const box = document.getElementById('user-notify-list');
    if (!box) return;
    const items = (list || []).slice().reverse();
    box.innerHTML = items.length
        ? items.map(n => `<div class="notify-item${n.match_id ? ' notify-match' : ''}" ${n.match_id ? `onclick="openMatchInfo('${n.match_id}')"` : ''}>
            <p class="notify-item-last">${escapeHtml(matchNotifyBrief(n))}</p>
            <p class="notify-item-meta">${new Date((n.ts || 0) * 1000).toLocaleString()}${n.match_id ? ' · открыть матч ›' : ''}</p>
            ${n.map && FLARE_MAP_IMG[n.map] ? `<span class="notify-item-map" style="background-image:url('${FLARE_MAP_IMG[n.map]}')"></span>` : ''}
        </div>`).join('')
        : '<p class="empty-hint">Уведомлений пока нет.</p>';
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
        if (matchState.phase === 'done' && before !== 'done') {
            loadProfile(true);
            haptic('heavy');
            openResultSummary(matchState.match);
        }
        if (matchState.phase === 'confirm' && before === 'queue') {
            haptic('heavy');
            flashNow();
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
            <span class="p-elo">${p.elo} эло · lvl ${p.level || 1}</span>
        </span>
        ${p.confirmed ? '<span class="p-ok">✓</span>' : '<span class="p-wait">…</span>'}
        <button class="p-report" title="Пожаловаться на игрока" onclick="event.stopPropagation(); openReport('${p.id}')">⚠</button>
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
            <div class="map-gallery">${FLARE_MAPS.map(x => mapCardHtml(x)).join('')}</div>
            <p class="match-note">${isEn ? '10 players, 5 vs 5. Map and side are picked after the match is found.' : '10 игроков, 5 на 5. Карту и сторону выбирают после того, как матч найдётся.'}</p>
            <button class="send-btn btn-play" onclick="startSearch()">${isEn ? 'Find match' : 'Начать поиск'}</button>`;
    } else if (phase === 'queue') {
        const n = Math.min(10, matchState.queue || 1);
        body.innerHTML = `
            <h2 class="modal-title">${isEn ? 'Waiting for players' : 'Ждём игроков'}</h2>
            <div class="queue-count"><b>${n}</b><span>/10</span></div>
            <div class="queue-bar"><i style="width:${n * 10}%"></i></div>
            <p class="match-status">${isEn ? 'Players join the same match. Wait a little.' : 'Игроки заходят в тот же матч. Подожди немного.'}</p>
            <div class="map-strip">${FLARE_MAPS.map(x => `<span class="map-mini" style="background-image:url('${FLARE_MAP_IMG[x]}')"><b>${x}</b></span>`).join('')}</div>
            <p class="match-timer"><span id="match-countdown">${matchState.wait}s</span></p>
            <button class="close-btn close-btn-muted" onclick="cancelMatch()">${isEn ? 'Cancel' : 'Отменить'}</button>`;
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
                    ${FLARE_SIDES.map(x => `<button class="side-vote-btn glass" onclick="pickMatch('side','${x}')">${x === 'CT' ? 'Сторона CT' : 'Сторона T'}</button>`).join('')}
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
    if (['confirm', 'pick', 'room', 'live', 'result'].includes(phase)) {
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
async function openRating() {
    haptic('light');
    const box = document.getElementById('rating-list');
    if (box) box.innerHTML = '<p class="empty-hint">Загрузка…</p>';
    openModal('rating-modal');
    applyRatingBannerBg();
    flashNow();
    try {
        const res = await api(`/api/rating?user_id=${currentUser.id}&limit=100`, { timeout: 12000 });
        const players = (res && res.players) || [];
        window.isTop100 = players.some(p => String(p.id) === String(currentUser.id));
        if (!box) return;
        box.innerHTML = players.length ? players.map((p, i) => `
            <div class="hresult-row" onclick="openPlayerCard('${p.id}')">
                <span style="width:32px;text-align:center;font-weight:900;color:#ffb066;">${i === 0 ? '👑' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1)}</span>
                ${playerAvatarHtml(p)}
                <span style="flex:1;min-width:0;"><b>${escapeHtml(p.name || 'Игрок')}</b><br><i>${p.elo} эло · lvl ${p.level || 1}</i></span>
            </div>`).join('') : '<p class="empty-hint">Пока никого нет.</p>';
    } catch (e) {
        if (box) box.innerHTML = '<p class="empty-hint">Сервер просыпается.</p>';
    }
}

function renderHistoryList() {
    const box = document.getElementById('history-list');
    if (!box) return;
    const me = String(currentUser.id);
    box.innerHTML = historyCache.length ? historyCache.map((h, i) => {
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
}

/* --- жалобы для хелперов ----------------------------------- */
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
            <div class="hresult-row">
                ${playerAvatarHtml(b)}
                <span style="flex:1;min-width:0;"><b>${escapeHtml(b.name || 'Игрок')}</b><br><i>${escapeHtml(b.reason || '—')} · ${b.by ? 'забанил: ' + escapeHtml(b.by) : ''}${b.until ? ' · до ' + new Date(b.until * 1000).toLocaleString() : ' · навсегда'}</i></span>
            </div>`).join('') : '<p class="empty-hint">Банов нет.</p>';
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

document.addEventListener('DOMContentLoaded', () => {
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
        const res = await fetch(API_BASE + '/api/report', { method: 'POST', body: form });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'bad');
        closeModal('report-modal');
        showToast('Жалоба отправлена хелперам');
    } catch (e) {
        showToast('Жалоба не ушла, попробуй ещё раз');
    }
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
    body.innerHTML = `
        <div class="player-card-head">
            ${playerAvatarHtml(p)}
            <div>
                <div class="player-card-name">${escapeHtml(p.name || 'Игрок')}</div>
                <div class="player-card-meta">ID: ${escapeHtml(String(p.id))}${p.game_id ? ' · ' + escapeHtml(p.game_id) : ''}</div>
                <div class="player-card-meta">${escapeHtml(levelLabel(p.level))} · ${p.elo} эло</div>
            </div>
        </div>
        <div class="player-stat-grid">
            <span>Эло<b>${p.elo}</b></span>
            <span>Уровень<b>${p.level || 1}</b></span>
            <span>Игр<b>${p.games || 0}</b></span>
        </div>
        ${p.ban ? `<p class="mod-note"><b>Бан:</b> ${escapeHtml(p.ban.reason || '')}</p>` : ''}
        ${p.mute ? `<p class="mod-note"><b>Мут:</b> ${escapeHtml(p.mute.reason || '')}</p>` : ''}
        <button class="big-action mod-ban">ПОЖАЛОВАТЬСЯ НА ИГРОКА</button>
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

function openModAction(action, targetId) {
    if (!isHelper()) return;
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
            ${shotById[String(p.id)] ? `<a href="${API_BASE}/api/match/screen/${encodeURIComponent(shotById[String(p.id)])}" target="_blank" rel="noopener"><img src="${API_BASE}/api/match/screen/${encodeURIComponent(shotById[String(p.id)])}" alt="скрин" style="width:44px;height:44px;object-fit:cover;border-radius:6px;margin-left:6px;"></a>` : ''}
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
        const res = await fetch(API_BASE + '/api/demos', { method: 'POST', body: form });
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
