package com.xeroox.cleaner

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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val Ice = Color(0xFF7DD3FC)
private val IceSoft = Color(0xFFBFEFFF)
private val Hint = Color(0xFF8CA6BF)
private val CardBg = Color(0xF20E1E33)
private val CardBorder = Color(0x427DD3FC)

@Composable
fun CleanerTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = Ice,
            onPrimary = Color(0xFF04131F),
            secondary = Color(0xFFA78BFA),
            background = Color(0xFF060F1C),
            onBackground = Color(0xFFF2FBFF),
            surface = Color(0xFF0E1E33),
            onSurface = Color(0xFFF2FBFF),
        ),
        content = content,
    )
}

@Composable
fun CleanerScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current

    var access by remember { mutableStateOf(Cleaner.hasAccess(context)) }
    var proxyOn by remember { mutableStateOf(false) }
    var found by remember { mutableStateOf(listOf<McInstall>()) }
    var chosen by remember { mutableStateOf(setOf<String>()) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var uninstalling by remember { mutableStateOf(listOf<String>()) }

    fun scan() {
        busy = true
        message = null
        scope.launch {
            val list = withContext(Dispatchers.IO) { Cleaner.findMinecraft(context) }
            found = list
            chosen = list.map { it.pkg }.toSet()
            busy = false
            message = when {
                list.isEmpty() -> "Майнкрафт не найден. Установи игру или запусти её один раз."
                list.size > 1 -> "Найдено несколько Minecraft — отметь, какой сносить."
                list.all { it.dirs.isEmpty() } ->
                    "Minecraft найден. Папки скрыты системой — кнопка ниже снесёт приложение вместе с данными."
                else -> null
            }
        }
    }

    fun wipeSelected() {
        val targets = found.filter { chosen.contains(it.pkg) }
        if (targets.isEmpty()) {
            message = "Нажми «Обновить» — Minecraft не найден."
            return
        }
        if (targets.any { it.dirs.isNotEmpty() } && !Cleaner.hasAccess(context)) {
            Cleaner.openAccessSettings(context)
            return
        }
        val count = Cleaner.wipeNow(targets)
        val hidden = targets.filter { it.dirs.isEmpty() }.map { it.pkg }
        if (hidden.isEmpty()) {
            message = if (count > 0) {
                "Готово: удалено папок — $count. Запусти Minecraft заново."
            } else {
                "Нечего удалять."
            }
            found = emptyList()
            chosen = emptySet()
        } else {
            uninstalling = hidden
            message = "Открываю удаление Minecraft — нажми «Удалить». Это сотрёт и скрытые данные игры."
            Cleaner.uninstall(context, hidden.first())
        }
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event != Lifecycle.Event.ON_RESUME) return@LifecycleEventObserver
            access = Cleaner.hasAccess(context)
            if (uninstalling.isNotEmpty()) {
                val before = uninstalling
                val still = before.filter { Cleaner.isInstalled(context, it) }
                when {
                    still.isEmpty() -> {
                        uninstalling = emptyList()
                        val extra = Cleaner.wipeDirs(Cleaner.leftoverDirs())
                        found = emptyList()
                        chosen = emptySet()
                        message = buildString {
                            append("Готово: Minecraft снесён полностью")
                            if (extra > 0) append(", дочистил папок: ").append(extra)
                            append(". Ставь заново с нуля.")
                        }
                    }
                    still.size < before.size -> {
                        uninstalling = still
                        Cleaner.uninstall(context, still.first())
                    }
                    else -> {
                        uninstalling = emptyList()
                        message = "Удаление не подтверждено. Нажми «Снести Minecraft полностью» и выбери «Удалить»."
                    }
                }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(Unit) {
        if (!access) return@LaunchedEffect
        scan()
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
                text = "Xeroox Cleaner",
                fontSize = 26.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color(0xFFF4FCFF),
            )
            Text(
                text = "Полный снос Minecraft в один тап",
                fontSize = 13.sp,
                color = Hint,
            )

            if (!access) {
                GlassCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Нужен доступ ко всем файлам",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = IceSoft,
                        )
                        Text(
                            text = "Без него приложение не увидит папки Minecraft. Android спросит подтверждение — разреши.",
                            fontSize = 12.sp,
                            color = Hint,
                        )
                        ActionButton(
                            text = "Разрешить доступ",
                            gradient = listOf(Color(0xFFA5F3FC), Color(0xFF38BDF8)),
                            textColor = Color(0xFF04202E),
                        ) { Cleaner.openAccessSettings(context) }
                    }
                }
            }

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Прокси",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFF4FCFF),
                            )
                            Text(
                                text = "Визуально. IP меняется только через VPN в настройках телефона.",
                                fontSize = 11.5.sp,
                                color = Hint,
                            )
                        }
                        Switch(
                            checked = proxyOn,
                            onCheckedChange = { value ->
                                proxyOn = value
                                if (value) {
                                    scan()
                                    message = "IP меняется только через VPN. Открой настройки VPN."
                                }
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color(0xFF04202E),
                                checkedTrackColor = Ice,
                                uncheckedThumbColor = Color(0xFF8CA6BF),
                                uncheckedTrackColor = Color(0xFF1B2E45),
                            ),
                        )
                    }
                    ActionButton(
                        text = "Настройки VPN",
                        gradient = listOf(Color(0xFFC4B5FD), Color(0xFF8B5CF6)),
                        textColor = Color(0xFF190A33),
                    ) { Cleaner.openVpnSettings(context) }
                }
            }

            GlassCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "Найдено",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = IceSoft,
                        )
                        Text(
                            text = if (busy) "Ищу..." else "Обновить",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = Ice,
                            modifier = Modifier.clickable { if (!busy) scan() },
                        )
                    }

                    if (found.isEmpty() && !busy) {
                        Text(
                            text = "Пусто. Установи Minecraft или нажми «Обновить».",
                            fontSize = 12.sp,
                            color = Hint,
                        )
                    }

                    found.forEach { install ->
                        val checked = chosen.contains(install.pkg)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(Color(0x14FFFFFF))
                                .clickable {
                                    chosen = if (checked) chosen - install.pkg else chosen + install.pkg
                                }
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Checkbox(
                                checked = checked,
                                onCheckedChange = { value ->
                                    chosen = if (value) chosen + install.pkg else chosen - install.pkg
                                },
                                colors = CheckboxDefaults.colors(
                                    checkedColor = Ice,
                                    uncheckedColor = Hint,
                                    checkmarkColor = Color(0xFF04202E),
                                ),
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = install.title,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFF4FCFF),
                                )
                                Text(
                                    text = buildString {
                                        append(install.pkg)
                                        if (install.version.isNotBlank()) append(" · ").append(install.version)
                                        append(" · папок: ").append(install.dirs.size)
                                    },
                                    fontSize = 10.5.sp,
                                    color = Hint,
                                )
                            }
                        }
                    }

                    if (found.any { it.dirs.isEmpty() }) {
                        Text(
                            text = "Папки игры скрыты Android 11 — без root их видит только сама игра. Кнопка ниже удалит всё видимое и откроет удаление Minecraft: так стираются и скрытые данные.",
                            fontSize = 11.sp,
                            color = Color(0xFFFFE2A8),
                        )
                    }

                    ActionButton(
                        text = "Снести Minecraft полностью",
                        gradient = listOf(Color(0xFFFF8A8A), Color(0xFFEF4444)),
                        textColor = Color(0xFF2A0505),
                    ) { wipeSelected() }

                    Text(
                        text = "Сносится всё: миры, настройки, кэш и ресурсы, а скрытые данные — удалением приложения Minecraft.",
                        fontSize = 10.5.sp,
                        color = Hint,
                    )
                }
            }

            message?.let {
                Text(
                    text = it,
                    fontSize = 12.5.sp,
                    color = IceSoft,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color(0x1F7DD3FC))
                        .padding(12.dp),
                )
            }

            Spacer(Modifier.height(10.dp))
        }
    }
}

@Composable
private fun GlassCard(content: @Composable () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(26.dp))
            .background(CardBg)
            .border(1.dp, CardBorder, RoundedCornerShape(26.dp))
            .padding(16.dp)
    ) {
        content()
    }
}

@Composable
private fun ActionButton(
    text: String,
    gradient: List<Color>,
    textColor: Color,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(54.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(Brush.linearGradient(gradient))
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            fontSize = 15.sp,
            fontWeight = FontWeight.ExtraBold,
            color = textColor,
        )
    }
}
