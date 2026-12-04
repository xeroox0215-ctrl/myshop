package com.xeroox.vpn

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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

@Composable
fun VpnScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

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
                val server = trace.loc.ifBlank { "AUTO" }
                info = "IP: ${trace.ip}  ·  сервер Cloudflare: $server"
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
                withContext(Dispatchers.IO) { WarpVpn.up(context) }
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
                withContext(Dispatchers.IO) { WarpVpn.up(context) }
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

    /** Удаляет данные выбранных Minecraft через Shizuku: `pm clear` — игра стартует с нуля, с новым клиентским UUID. */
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
                error = "Shizuku не запущен: установи Shizuku, дай ему доступ по ADB и разреши Xeroox VPN."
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
        VpnState.On -> "Весь трафик идёт через Cloudflare, IP изменён"
        VpnState.Connecting -> "Регистрирую бесплатный WARP-аккаунт"
        VpnState.Error -> "Нажми «Повторить» — иногда Cloudflare отвечает не с первого раза"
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
            .background(
                Brush.verticalGradient(
                    listOf(Color(0xFF0B2038), Color(0xFF060F1C), Color(0xFF04090F))
                )
            )
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                text = "Xeroox VPN",
                fontSize = 26.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color(0xFFF4FCFF),
            )
            Text(
                text = "Бесплатный VPN на Cloudflare WARP — без аккаунта и подписки",
                fontSize = 13.sp,
                color = Hint,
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

                    if (state == VpnState.On) {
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
                                "Для стирания нужен Shizuku — отдельное приложение (shizuku.rikka.app): запусти его, дай ему доступ по ADB и разреши Xeroox VPN."
                            },
                            fontSize = 11.sp,
                            color = Hint,
                            lineHeight = 16.sp,
                        )
                        OutlineButton(
                            text = "Открыть настройки Minecraft (вручную)",
                            onClick = { openMinecraftData() },
                        )
                        Text(
                            text = "Запасной ручной путь: «Хранилище → Очистить данные». Сам аккаунт и «железные» ID телефона приложение поменять не может — для полного «другого человека» нужен ещё другой Xbox/Microsoft аккаунт.",
                            fontSize = 11.sp,
                            color = Hint,
                            lineHeight = 16.sp,
                        )
                    }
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
                        text = "• Приложение само создаёт анонимный аккаунт Cloudflare WARP и поднимает WireGuard-туннель.\n" +
                            "• Своих серверов нет, платить не нужно, трафик не ограничен.\n" +
                            "• Весь трафик уходит через ближайший сервер Cloudflare — IP меняется.",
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
                        text = "Страну выбрать нельзя: Cloudflare WARP один на весь мир и сам выбирает ближайший город — в строке статуса видно, какой сервер достался. " +
                            "Аккаунт Cloudflare не нужен, данные не собираются.",
                        fontSize = 12.sp,
                        color = Hint,
                        lineHeight = 18.sp,
                    )
                }
            }

            Text(
                text = "VPN не спасает от бана в игре и не меняет твой игровой аккаунт — только IP-адрес.",
                fontSize = 11.sp,
                color = Hint,
            )
            Spacer(modifier = Modifier.height(8.dp))
        }
    }
}

@Composable
private fun GlassCard(content: @Composable () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(Glass, RoundedCornerShape(20.dp))
            .border(1.dp, GlassBorder, RoundedCornerShape(20.dp))
            .padding(16.dp)
    ) {
        content()
    }
}

@Composable
private fun OutlineButton(text: String, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(46.dp)
            .border(1.dp, GlassBorder, RoundedCornerShape(16.dp))
            .clickable { onClick() },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
            color = IceSoft,
        )
    }
}

@Composable
private fun GradientButton(
    text: String,
    gradient: List<Color>,
    textColor: Color,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(50.dp)
            .background(Brush.horizontalGradient(gradient), RoundedCornerShape(16.dp))
            .clickable { onClick() },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            fontSize = 16.sp,
            fontWeight = FontWeight.ExtraBold,
            color = textColor,
        )
    }
}
