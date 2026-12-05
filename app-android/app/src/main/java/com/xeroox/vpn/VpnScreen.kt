package com.xeroox.vpn

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.TextButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wireguard.android.backend.GoBackend
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import rikka.shizuku.Shizuku

enum class VpnState { Off, Connecting, On, Error }

private const val BOT_URL = "https://t.me/xerooxstor_bot"
private const val CHANNEL_URL = "https://t.me/xerooxbustkfg"

/** Общий вход: без ключа — тарифы и активация, с ключом — сам Cleaner. */
@Composable
fun VpnScreen() {
    val context = LocalContext.current
    var license by remember { mutableStateOf(Activation.status(context)) }

    if (license == null) {
        PaywallScreen(onActivated = { license = it })
    } else {
        CleanerScreen(
            license = license!!,
            onLogout = {
                Activation.logout(context)
                license = null
            },
        )
    }
}

private fun openUrl(context: Context, url: String) {
    try {
        context.startActivity(
            Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    } catch (e: Exception) {
    }
}

// ------------------------------------------------------------------ тарифы

@Composable
private fun PaywallScreen(onActivated: (Activation.Status) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var expanded by remember { mutableStateOf<Plan?>(null) }
    var token by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    fun activate() {
        if (busy) return
        busy = true
        error = null
        scope.launch {
            val problem = Activation.activate(context, token)
            busy = false
            if (problem.isEmpty()) {
                val status = Activation.status(context)
                if (status != null) onActivated(status) else error = "Ключ принят, но не сохранился — попробуй ещё раз."
            } else {
                error = problem
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(BgBlack)
    ) {
        GlassBackdrop(modifier = Modifier.fillMaxSize())
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            SupportBanner(context)
            Text(
                text = "NT Clear",
                fontSize = 26.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color(0xFFF4FCFF),
            )
            Text(
                text = "Cleaner v1.1 — VPN меняет ваш IP, а данные Minecraft стираются в один клик.",
                fontSize = 13.sp,
                color = Hint,
                lineHeight = 18.sp,
            )

            PlanCard(
                plan = Plan.Standard,
                tagline = "VPN + очистка Minecraft",
                features = listOf(
                    "Наш VPN: меняйте IP когда захотите",
                    "Удаление всех данных Minecraft в один клик",
                    "Shizuku для очистки выдаётся после покупки",
                ),
                expanded = expanded == Plan.Standard,
                onToggle = { expanded = if (expanded == Plan.Standard) null else Plan.Standard },
                onBuy = { openUrl(context, "$BOT_URL?start=${Plan.Standard.startParam}") },
            )

            PlanCard(
                plan = Plan.Premium,
                tagline = "Всё из Стандарта + данные устройства",
                features = listOf(
                    "Всё, что входит в Стандарт",
                    "Смена данных устройства: модель и локаль, которыми приложение представляется WARP",
                    "Ещё больше контроля над «личностью» устройства",
                    "Shizuku для очистки выдаётся после покупки",
                ),
                expanded = expanded == Plan.Premium,
                onToggle = { expanded = if (expanded == Plan.Premium) null else Plan.Premium },
                onBuy = { openUrl(context, "$BOT_URL?start=${Plan.Premium.startParam}") },
            )

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "Ключ активации",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = IceSoft,
                    )
                    Text(
                        text = "После покупки бот @xerooxstor_bot пришлёт одноразовый ключ. Введи его сюда — откроется доступ к купленному тарифу. Ключ срабатывает один раз и на одном устройстве.",
                        fontSize = 11.5.sp,
                        color = Hint,
                        lineHeight = 17.sp,
                    )
                    OutlinedTextField(
                        value = token,
                        onValueChange = {
                            token = it.uppercase()
                            error = null
                        },
                        singleLine = true,
                        label = { Text("XRC1-…", fontSize = 12.sp) },
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Ice,
                            unfocusedBorderColor = GlassBorder,
                            focusedTextColor = Color(0xFFF4FCFF),
                            unfocusedTextColor = Color(0xFFF4FCFF),
                            cursorColor = Ice,
                            focusedLabelColor = Ice,
                            unfocusedLabelColor = Hint,
                        ),
                    )
                    GradientButton(
                        text = if (busy) "Проверяю..." else "Ввести ключ",
                        gradient = listOf(Color(0xFFA5F3FC), Color(0xFF38BDF8)),
                        textColor = Color(0xFF04202E),
                    ) { activate() }
                    if (error != null) {
                        Text(text = error!!, fontSize = 12.sp, color = Bad, lineHeight = 17.sp)
                    }
                }
            }

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Кто мы",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = IceSoft,
                    )
                    Text(
                        text = "Мы — команда Xeroox Cleaner. Мы создали VPN, который меняет ваш IP, а также может поменять данные вашего устройства. Ещё приложение удаляет все данные Minecraft в один клик. Всё безопасно: приложение не входит в ваш телефон и ничего не взламывает — мы дорожим своей репутацией.",
                        fontSize = 12.sp,
                        color = Hint,
                        lineHeight = 18.sp,
                    )
                }
            }

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Правила",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = Warn,
                    )
                    Text(
                        text = "1. Мы никого не заставляем пользоваться приложением.\n" +
                            "2. Люди пользуются на страх и риск — например, чтобы обойти бан на серверах Minecraft или в чём-то другом.\n" +
                            "3. Это ваш выбор, и ответственность за него тоже ваша.\n" +
                            "4. Приложение не входит в ваш телефон и не взламывает его.\n" +
                            "5. Мошенничество и перепродажа ключей запрещены: ключ одноразовый.",
                        fontSize = 12.sp,
                        color = Hint,
                        lineHeight = 18.sp,
                    )
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0x14F4FCFF), RoundedCornerShape(18.dp))
                    .border(1.dp, GlassBorder, RoundedCornerShape(18.dp))
                    .clickable { openUrl(context, CHANNEL_URL) }
                    .padding(horizontal = 14.dp, vertical = 12.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(text = "📣", fontSize = 20.sp)
                    Spacer(modifier = Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Новости и акции",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFFF4FCFF),
                        )
                        Text(
                            text = "Телеграм-канал xerooxbustkfg",
                            fontSize = 11.sp,
                            color = Hint,
                        )
                    }
                    Text(text = "›", fontSize = 20.sp, color = IceSoft)
                }
            }
            Spacer(modifier = Modifier.height(8.dp))
        }
    }
}

@Composable
private fun PlanCard(
    plan: Plan,
    tagline: String,
    features: List<String>,
    expanded: Boolean,
    onToggle: () -> Unit,
    onBuy: () -> Unit,
) {
    GlassCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = plan.title,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFFF4FCFF),
                    )
                    Text(text = tagline, fontSize = 11.5.sp, color = Hint)
                }
                Text(
                    text = plan.price,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Ice,
                )
            }
            GradientButton(
                text = if (expanded) "Свернуть" else "Купить",
                gradient = if (expanded) {
                    listOf(Color(0x33FFFFFF), Color(0x22FFFFFF))
                } else {
                    listOf(Color(0xFF6EE7B7), Color(0xFF34D399))
                },
                textColor = if (expanded) IceSoft else Color(0xFF04231A),
            ) { onToggle() }

            if (expanded) {
                Text(
                    text = "Что входит в тариф:",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = IceSoft,
                )
                features.forEach { line ->
                    Text(
                        text = "• $line",
                        fontSize = 12.sp,
                        color = Hint,
                        lineHeight = 18.sp,
                    )
                }
                Text(
                    text = "Оплата — в боте @xerooxstor_bot. После покупки бот пришлёт одноразовый ключ — введи его ниже, и доступ откроется.",
                    fontSize = 11.sp,
                    color = Hint,
                    lineHeight = 16.sp,
                )
                GradientButton(
                    text = "Купить в боте",
                    gradient = listOf(Color(0xFFC4B5FD), Color(0xFF8B5CF6)),
                    textColor = Color(0xFF190A33),
                ) { onBuy() }
            }
        }
    }
}

// ------------------------------------------------------------------ сам cleaner

@Composable
private fun CleanerScreen(license: Activation.Status, onLogout: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    // Админ-панель: 5 нажатий по строке тарифа.
    var adminOpen by remember { mutableStateOf(false) }
    var showLogout by remember { mutableStateOf(false) }
    var taps by remember { mutableStateOf(0) }
    var inspectKey by remember { mutableStateOf("") }
    var inspectResult by remember { mutableStateOf<String?>(null) }
    var checked by remember { mutableStateOf<Activation.Decoded?>(null) }
    var adminNote by remember { mutableStateOf<String?>(null) }

    var state by remember { mutableStateOf(VpnState.Off) }
    var info by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var device by remember { mutableStateOf<String?>(null) }
    var persona by remember { mutableStateOf<String?>(null) }
    var shizukuReady by remember { mutableStateOf(ShizukuShell.hasPermission()) }
    var apps by remember { mutableStateOf<List<ShizukuShell.MinecraftApp>>(emptyList()) }
    var selected by remember { mutableStateOf<Set<String>>(emptySet()) }
    var pendingWipe by remember { mutableStateOf<List<String>?>(null) }
    var wipeResult by remember { mutableStateOf<String?>(null) }

    fun refreshTrace() {
        scope.launch {
            val trace = withContext(Dispatchers.IO) { Warp.trace() }
            if (trace != null && trace.ip.isNotBlank()) {
                val node = trace.loc.ifBlank { "AUTO" }
                info = "IP: ${trace.ip}  ·  узел: $node"
            }
        }
    }

    fun applyIdentity() {
        device = WarpVpn.deviceId
        persona = "${WarpVpn.deviceModel ?: "?"} · ${WarpVpn.deviceLocale ?: "?"}"
    }

    fun connect() {
        state = VpnState.Connecting
        error = null
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    WarpVpn.up(
                        context,
                        Activation.deviceModel(context),
                        Activation.deviceLocale(context),
                    )
                }
                state = VpnState.On
                applyIdentity()
                refreshTrace()
            } catch (e: Throwable) {
                WarpVpn.down()
                state = VpnState.Error
                error = e.message ?: "Не удалось подключиться"
            }
        }
    }

    /** Новое устройство: свежая регистрация WARP — новый ключ и новый install_id. */
    fun reroll() {
        state = VpnState.Connecting
        error = null
        info = null
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    WarpVpn.up(
                        context,
                        Activation.deviceModel(context),
                        Activation.deviceLocale(context),
                    )
                }
                state = VpnState.On
                applyIdentity()
                refreshTrace()
            } catch (e: Throwable) {
                WarpVpn.down()
                state = VpnState.Error
                error = e.message ?: "Не удалось зарегистрировать новую личность"
            }
        }
    }

    fun disconnect() {
        state = VpnState.Off
        info = null
        device = null
        persona = null
        scope.launch {
            withContext(Dispatchers.IO) { WarpVpn.down() }
        }
    }

    fun inspectLine(decoded: Activation.Decoded, serverText: String): String =
        "Тариф: ${decoded.plan.short}\n" +
            "Серийник: ${decoded.serial}\n" +
            "Срок: ${if (decoded.exp == "0") "бессрочный" else decoded.exp}\n" +
            "Подпись: ${if (decoded.signatureOk) "верная" else "НЕВЕРНАЯ"}\n" +
            "На этом телефоне: ${if (decoded.usedOnThisPhone) "уже активирован" else "новый"}\n" +
            "Сервер: $serverText"

    fun checkKey() {
        val decoded = Activation.decode(context, inspectKey)
        checked = decoded
        if (decoded == null) {
            inspectResult = "Ключ не разобрался: нужен XRC1-<STD|PRM>-<серийник>-<срок>-<подпись>."
            return
        }
        inspectResult = inspectLine(decoded, "проверяю…")
        scope.launch {
            val used = Activation.serverUsed(inspectKey)
            val still = checked
            if (still != null && still.serial == decoded.serial) {
                inspectResult = inspectLine(
                    decoded,
                    when (used) {
                        true -> "использован"
                        false -> "свободен"
                        null -> "нет связи"
                    },
                )
            }
        }
    }

    fun resetOnServer() {
        val serial = checked?.serial ?: license.serial
        if (serial.isBlank()) {
            adminNote = "Сначала проверь ключ — без серийника сбрасывать нечего."
            return
        }
        adminNote = "Сбрасываю $serial на сервере…"
        scope.launch {
            adminNote = when (Activation.forgetOnServer(serial)) {
                true -> "✅ Сервер: отметка «использован» снята с $serial — ключ снова свободен."
                false -> "❌ Сервер не подтвердил сброс $serial. Проверь связь и попробуй ещё."
                null -> "❌ Сервер недоступен — попробуй позже."
            }
        }
    }

    /** Запасной вариант: системная страница Minecraft — там данные стираются вручную. */
    fun openMinecraftData() {
        val pkg = ShizukuShell.minecraftPackage(context) ?: run {
            error = "Minecraft на этом телефоне не найден"
            return
        }
        error = try {
            context.startActivity(
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                    .setData(Uri.parse("package:$pkg"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
            null
        } catch (e: Exception) {
            "Не удалось открыть настройки Minecraft"
        }
    }

    val permission = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            connect()
        } else {
            state = VpnState.Off
            error = "Без разрешения Android подключить VPN нельзя."
        }
    }

    fun toggle() {
        when (state) {
            VpnState.On, VpnState.Connecting -> disconnect()
            else -> {
                val ask = GoBackend.VpnService.prepare(context)
                if (ask != null) permission.launch(ask) else connect()
            }
        }
    }

    fun toggleSelected(pkg: String) {
        selected = if (pkg in selected) selected - pkg else selected + pkg
    }

    /** Удаляет данные выбранных Minecraft через Shizuku: `pm clear` — игра стартует с нуля. */
    fun runWipe(pkgs: List<String>) {
        scope.launch {
            val lines = withContext(Dispatchers.IO) {
                pkgs.map { pkg -> "$pkg: " + ShizukuShell.clearAppData(pkg) }
            }
            wipeResult = lines.joinToString("\n")
            selected = emptySet()
        }
    }

    fun wipe(pkgs: List<String>) {
        if (pkgs.isEmpty()) {
            error = "Сначала отметь, какой Minecraft стереть"
            return
        }
        wipeResult = null
        error = null
        when {
            ShizukuShell.hasPermission() -> runWipe(pkgs)
            ShizukuShell.isAvailable() -> {
                pendingWipe = pkgs
                ShizukuShell.requestPermission()
            }
            else -> {
                error = "Shizuku не запущен: установи Shizuku, дай ему доступ по ADB и разреши NT Clear."
            }
        }
    }

    LaunchedEffect(Unit) {
        apps = withContext(Dispatchers.IO) { ShizukuShell.minecraftApps(context) }
    }

    DisposableEffect(Unit) {
        val binderListener = Shizuku.OnBinderReceivedListener {
            shizukuReady = ShizukuShell.hasPermission()
        }
        val permissionListener = Shizuku.OnRequestPermissionResultListener { requestCode, grantResult ->
            if (requestCode == ShizukuShell.PERMISSION_CODE) {
                val granted = grantResult == PackageManager.PERMISSION_GRANTED
                shizukuReady = granted
                val pending = pendingWipe
                pendingWipe = null
                if (pending != null) {
                    if (granted) {
                        runWipe(pending)
                    } else {
                        error = "Разрешение Shizuku не выдано — данные Minecraft не тронуты."
                    }
                }
            }
        }
        Shizuku.addBinderReceivedListenerSticky(binderListener)
        Shizuku.addRequestPermissionResultListener(permissionListener)
        onDispose {
            Shizuku.removeBinderReceivedListener(binderListener)
            Shizuku.removeRequestPermissionResultListener(permissionListener)
        }
    }

    val statusColor = when (state) {
        VpnState.On -> OkGreen
        VpnState.Connecting -> Warn
        VpnState.Error -> Bad
        VpnState.Off -> Color(0xFF64748B)
    }
    val statusTitle = when (state) {
        VpnState.On -> "VPN включён"
        VpnState.Connecting -> "Подключаюсь..."
        VpnState.Error -> "Не подключилось"
        VpnState.Off -> "VPN выключен"
    }
    val statusSub = when (state) {
        VpnState.On -> "Трафик идёт через VPN-туннель, IP изменён"
        VpnState.Connecting -> "Создаю новую регистрацию WARP"
        VpnState.Error -> "Нажми «Повторить» — регистрация иногда не проходит с первого раза"
        VpnState.Off -> "Нажми кнопку ниже — аккаунт и настройки не нужны"
    }
    val buttonText = when (state) {
        VpnState.On -> "Отключить"
        VpnState.Connecting -> "Отмена"
        VpnState.Error -> "Повторить"
        VpnState.Off -> "Подключить"
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(BgBlack)
    ) {
        GlassBackdrop(modifier = Modifier.fillMaxSize())
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            SupportBanner(context)
            Text(
                text = "NT Clear",
                fontSize = 26.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color(0xFFF4FCFF),
            )
            Text(
                text = "Тариф: ${license.plan.short} · Cleaner v1.1 — VPN меняет ваш IP, очистка стирает Minecraft.",
                fontSize = 13.sp,
                color = Hint,
                lineHeight = 18.sp,
                modifier = Modifier.clickable {
                    taps += 1
                    if (taps >= 5) {
                        taps = 0
                        adminOpen = true
                        adminNote = null
                    }
                },
            )

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(12.dp)
                                .background(statusColor, CircleShape)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = statusTitle,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFF4FCFF),
                            )
                            Text(
                                text = statusSub,
                                fontSize = 11.5.sp,
                                color = Hint,
                            )
                        }
                    }

                    if (device != null) {
                        Text(
                            text = "Устройство WARP: ${device!!}",
                            fontSize = 11.sp,
                            color = Hint,
                        )
                    }
                    if (persona != null) {
                        Text(
                            text = "Представились как: ${persona!!}",
                            fontSize = 11.sp,
                            color = Hint,
                        )
                    }
                    if (info != null) {
                        Text(
                            text = info!!,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = IceSoft,
                        )
                    }
                    if (error != null) {
                        Text(
                            text = error!!,
                            fontSize = 12.sp,
                            color = Bad,
                        )
                    }

                    GradientButton(
                        text = buttonText,
                        gradient = if (state == VpnState.On) {
                            listOf(Color(0xFFFCA5A5), Color(0xFFF87171))
                        } else {
                            listOf(Color(0xFFA5F3FC), Color(0xFF38BDF8))
                        },
                        textColor = if (state == VpnState.On) Color(0xFF3B0A0A) else Color(0xFF04202E),
                    ) { toggle() }

                    if (state == VpnState.On && license.plan == Plan.Premium) {
                        OutlineButton(
                            text = "Новая личность",
                            onClick = { reroll() },
                        )
                        Text(
                            text = "Создаёт новую регистрацию WARP: новый ключ, новый ID и рандомная модель/локаль, потом переподключается — сервер видит новый IP и новое WARP-устройство.",
                            fontSize = 11.sp,
                            color = Hint,
                            lineHeight = 16.sp,
                        )
                    }
                }
            }

            if (license.plan == Plan.Premium) {
                var model by remember { mutableStateOf(Activation.deviceModel(context)) }
                var locale by remember { mutableStateOf(Activation.deviceLocale(context)) }

                GlassCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Данные устройства",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = IceSoft,
                        )
                        Text(
                            text = "Премиум: выбери, каким устройством приложение представляется при регистрации WARP. Это не «железные» ID телефона — их Android без root менять не даёт.",
                            fontSize = 11.5.sp,
                            color = Hint,
                            lineHeight = 17.sp,
                        )
                        Text(
                            text = "Модель: ${model ?: "случайная"}",
                            fontSize = 12.sp,
                            color = Color(0xFFF4FCFF),
                        )
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                        ) {
                            Warp.models.forEach { m ->
                                Chip(text = m, selected = model == m) {
                                    val next = if (model == m) null else m
                                    Activation.setDeviceModel(context, next)
                                    model = next
                                }
                            }
                        }
                        Text(
                            text = "Локаль: ${locale ?: "случайная"}",
                            fontSize = 12.sp,
                            color = Color(0xFFF4FCFF),
                        )
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                        ) {
                            Warp.locales.forEach { l ->
                                Chip(text = l, selected = locale == l) {
                                    val next = if (locale == l) null else l
                                    Activation.setDeviceLocale(context, next)
                                    locale = next
                                }
                            }
                        }
                        Text(
                            text = "Применится при следующем подключении или «Новой личности». Нажми выбранное ещё раз, чтобы вернуть случайный выбор.",
                            fontSize = 10.5.sp,
                            color = Hint,
                            lineHeight = 15.sp,
                        )
                    }
                }
            }

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (apps.isEmpty()) {
                        Text(
                            text = "Minecraft на телефоне не нашёл. Если он точно стоит — жми «Открыть настройки Minecraft» ниже.",
                            fontSize = 11.sp,
                            color = Warn,
                            lineHeight = 16.sp,
                        )
                    } else {
                        Text(
                            text = "Нашёл Minecraft: ${apps.size}. Отметь, какой стереть — можно несколько.",
                            fontSize = 11.sp,
                            color = Hint,
                            lineHeight = 16.sp,
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            apps.forEach { app ->
                                val checked = app.packageName in selected
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(Color(0x14FFFFFF), RoundedCornerShape(12.dp))
                                        .border(1.dp, if (checked) OkGreen else GlassBorder, RoundedCornerShape(12.dp))
                                        .clickable { toggleSelected(app.packageName) }
                                        .padding(horizontal = 12.dp, vertical = 10.dp)
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Box(
                                            modifier = Modifier
                                                .size(16.dp)
                                                .background(if (checked) OkGreen else Color.Transparent, CircleShape)
                                                .border(1.5.dp, if (checked) OkGreen else Color(0xFF64748B), CircleShape)
                                        )
                                        Spacer(modifier = Modifier.width(10.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = app.label,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color(0xFFF4FCFF),
                                            )
                                            Text(
                                                text = app.packageName,
                                                fontSize = 10.sp,
                                                color = Hint,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                        GradientButton(
                            text = if (selected.isEmpty()) "Стереть выбранные" else "Стереть выбранные (${selected.size})",
                            gradient = listOf(Color(0xFFFDE68A), Color(0xFFF59E0B)),
                            textColor = Color(0xFF2B1A02),
                            onClick = { wipe(selected.toList()) },
                        )
                        OutlineButton(
                            text = "Стереть все (${apps.size})",
                            onClick = { wipe(apps.map { it.packageName }) },
                        )
                    }
                    if (wipeResult != null) {
                        Text(
                            text = "✅ ${wipeResult!!}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = OkGreen,
                        )
                    }
                    Text(
                        text = if (shizukuReady) {
                            "Shizuku подключён: данные стираются через pm clear — игра стартует с нуля и получает новый клиентский UUID."
                        } else {
                            "Для стирания нужен Shizuku — отдельное приложение (shizuku.rikka.app): запусти его, дай ему доступ по ADB и разреши NT Clear. Shizuku выдаётся после покупки тарифа."
                        },
                        fontSize = 11.sp,
                        color = Hint,
                        lineHeight = 16.sp,
                    )
                    OutlineButton(
                        text = "Открыть настройки Minecraft (вручную)",
                        onClick = { openMinecraftData() },
                    )
                }
            }

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Как это работает",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = IceSoft,
                    )
                    Text(
                        text = "• VPN меняет ваш IP: приложение само создаёт VPN-регистрацию и поднимает туннель.\n" +
                            "• «Новая личность» создаёт новую регистрацию — новый IP и новое устройство для VPN.\n" +
                            "• Данные Minecraft стираются в один клик через Shizuku.",
                        fontSize = 12.sp,
                        color = Hint,
                        lineHeight = 18.sp,
                    )
                }
            }

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Честно об ограничениях",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = Warn,
                    )
                    Text(
                        text = "Страну выбрать нельзя: VPN-сервис сам выбирает ближайший город — какой узел достался, видно в строке статуса. " +
                            "Данные телефона приложению не нужны, и оно ничего не взламывает.",
                        fontSize = 12.sp,
                        color = Hint,
                        lineHeight = 18.sp,
                    )
                }
            }

            if (adminOpen) {
                GlassCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "🛠 Админ-панель",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = Warn,
                        )
                        Text(
                            text = "Тариф: ${license.plan.short} · серийник: ${license.serial}",
                            fontSize = 12.sp,
                            color = Color(0xFFF4FCFF),
                        )
                        Text(
                            text = "Ключей на этом телефоне: ${Activation.usedSerials(context).size}\n" +
                                Activation.usedSerials(context).joinToString(", ").ifBlank { "—" },
                            fontSize = 10.sp,
                            color = Hint,
                            lineHeight = 15.sp,
                        )
                        OutlinedTextField(
                            value = inspectKey,
                            onValueChange = {
                                inspectKey = it.uppercase()
                                inspectResult = null
                            },
                            singleLine = true,
                            label = { Text("Ключ для проверки", fontSize = 12.sp) },
                            modifier = Modifier.fillMaxWidth(),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = Ice,
                                unfocusedBorderColor = GlassBorder,
                                focusedTextColor = Color(0xFFF4FCFF),
                                unfocusedTextColor = Color(0xFFF4FCFF),
                                cursorColor = Ice,
                                focusedLabelColor = Ice,
                                unfocusedLabelColor = Hint,
                            ),
                        )
                        GradientButton(
                            text = "Проверить ключ",
                            gradient = listOf(Color(0xFFA5F3FC), Color(0xFF38BDF8)),
                            textColor = Color(0xFF04202E),
                        ) { checkKey() }
                        if (inspectResult != null) {
                            Text(
                                text = inspectResult!!,
                                fontSize = 11.5.sp,
                                color = Color(0xFFF4FCFF),
                                lineHeight = 17.sp,
                            )
                        }
                        OutlineButton(
                            text = "Сбросить ключ на сервере",
                            onClick = { resetOnServer() },
                        )
                        OutlineButton(
                            text = "Очистить локальные ключи",
                            onClick = {
                                Activation.clearUsedSerials(context)
                                checked = null
                                inspectResult = null
                                adminNote = "Локальный список очищен — на этом телефоне любой ключ можно ввести заново."
                            },
                        )
                        OutlineButton(
                            text = "Закрыть",
                            onClick = {
                                adminOpen = false
                                adminNote = null
                            },
                        )
                        if (adminNote != null) {
                            Text(
                                text = adminNote!!,
                                fontSize = 11.5.sp,
                                color = Warn,
                                lineHeight = 17.sp,
                            )
                        }
                    }
                }
            }

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .background(Color(0x33FCA5A5), RoundedCornerShape(12.dp))
                                .border(1.dp, Color(0x66FCA5A5), RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(text = "↩", fontSize = 16.sp, color = Color(0xFFFCA5A5))
                        }
                        Spacer(modifier = Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Выйти с аккаунта",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFF4FCFF),
                            )
                            Text(
                                text = "Тариф забудется, и снова появится поле ключа. Этот же ключ на этом телефоне снова сработает, другой ключ — тоже.",
                                fontSize = 10.5.sp,
                                color = Hint,
                                lineHeight = 15.sp,
                            )
                        }
                    }
                    GradientButton(
                        text = "Выйти с аккаунта",
                        gradient = listOf(Color(0xFFFCA5A5), Color(0xFFF87171)),
                        textColor = Color(0xFF3B0A0A),
                    ) { showLogout = true }
                }
            }

            if (showLogout) {
                AlertDialog(
                    onDismissRequest = { showLogout = false },
                    title = { Text("Выход с аккаунта") },
                    text = { Text("ВЫ УВЕРЕН ЧТО ХОТИТЕ ВЫЙТИ С АККАУНТА ВАШ ТАРИФ БУДЕТ ОБНУЛЕН, ДАННАЯ ФУНКЦИЯ СДЕЛАНА В ЦЕЛЯХ ТЕСТА.") },
                    confirmButton = {
                        TextButton(onClick = { showLogout = false; onLogout() }) { Text("Выйти") }
                    },
                    dismissButton = {
                        TextButton(onClick = { showLogout = false }) { Text("Отмена") }
                    },
                )
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0x14F4FCFF), RoundedCornerShape(18.dp))
                    .border(1.dp, GlassBorder, RoundedCornerShape(18.dp))
                    .clickable { openUrl(context, CHANNEL_URL) }
                    .padding(horizontal = 14.dp, vertical = 12.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(text = "📣", fontSize = 20.sp)
                    Spacer(modifier = Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Новости и акции",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFFF4FCFF),
                        )
                        Text(
                            text = "Телеграм-канал xerooxbustkfg",
                            fontSize = 11.sp,
                            color = Hint,
                        )
                    }
                    Text(text = "›", fontSize = 20.sp, color = IceSoft)
                }
            }
            Spacer(modifier = Modifier.height(8.dp))
        }
    }
}

// ------------------------------------------------------------------ баннер поддержки

@Composable
private fun SupportBanner(context: Context) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0x14F4FCFF), RoundedCornerShape(18.dp))
            .border(1.dp, GlassBorder, RoundedCornerShape(18.dp))
            .clickable { openUrl(context, "https://t.me/xerooxstor_bot?start=support") }
            .padding(horizontal = 14.dp, vertical = 12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(text = "🛟", fontSize = 20.sp)
            Spacer(modifier = Modifier.width(10.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Поддержка",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFFF4FCFF),
                )
                Text(
                    text = "Написать в бот @xerooxstor_bot",
                    fontSize = 11.sp,
                    color = Hint,
                )
            }
            Text(text = "›", fontSize = 20.sp, color = IceSoft)
        }
    }
}

// ------------------------------------------------------------------ мелочи

@Composable
private fun Chip(text: String, selected: Boolean, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Box(
        modifier = Modifier
            .padding(end = 6.dp)
            .background(
                when {
                    pressed -> Color(0xFFD0D0D0)
                    selected -> Color(0xFFF2F2F2)
                    else -> GlassWhiteSoft
                },
                RoundedCornerShape(999.dp),
            )
            .border(
                1.dp,
                if (selected) Color(0x66FFFFFF) else GlassBorder,
                RoundedCornerShape(999.dp),
            )
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClick = onClick,
            )
            .padding(horizontal = 10.dp, vertical = 6.dp)
    ) {
        Text(
            text = text,
            fontSize = 11.sp,
            color = if (selected) Color(0xFF0A0A0A) else TextPrimary,
        )
    }
}

@Composable
private fun GlassCard(content: @Composable () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(
                Brush.verticalGradient(listOf(GlassWhite, Color(0x0AFFFFFF))),
                RoundedCornerShape(20.dp),
            )
            .border(1.dp, GlassBorder, RoundedCornerShape(20.dp))
            .padding(16.dp)
    ) {
        content()
    }
}

@Composable
private fun OutlineButton(text: String, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.97f else 1f,
        animationSpec = spring(dampingRatio = 0.6f, stiffness = 600f),
        label = "outlineScale",
    )
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(46.dp)
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .background(
                if (pressed) GlassPressed else GlassWhiteSoft,
                RoundedCornerShape(16.dp),
            )
            .border(1.dp, GlassBorder, RoundedCornerShape(16.dp))
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
            color = TextPrimary,
        )
    }
}

/** Все кнопки белые (стекло), при нажатии — серые. */
@Suppress("UNUSED_PARAMETER")
@Composable
private fun GradientButton(
    text: String,
    gradient: List<Color>,
    textColor: Color,
    onClick: () -> Unit,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.97f else 1f,
        animationSpec = spring(dampingRatio = 0.6f, stiffness = 600f),
        label = "buttonScale",
    )
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(50.dp)
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .background(
                if (pressed) Color(0xFFD0D0D0) else Color(0xFFF4F4F4),
                RoundedCornerShape(16.dp),
            )
            .border(1.dp, Color(0x33FFFFFF), RoundedCornerShape(16.dp))
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            fontSize = 16.sp,
            fontWeight = FontWeight.ExtraBold,
            color = Color(0xFF0A0A0A),
        )
    }
}
