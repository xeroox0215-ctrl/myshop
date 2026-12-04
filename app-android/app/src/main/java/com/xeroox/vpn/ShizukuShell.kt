package com.xeroox.vpn

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import rikka.shizuku.Shizuku

/**
 * ADB-shell через Shizuku (uid shell, без root): может запускать pm/am.
 * Менять «железные» ID (ro.product.*, ANDROID_ID, IMEI) он не может —
 * но может стирать данные игры, отчего игра получает новый клиентский UUID.
 */
object ShizukuShell {
    const val PERMISSION_CODE = 7101

    private val KNOWN_PACKAGES = listOf(
        "com.mojang.minecraftpe",
        "com.mojang.minecraftedu",
        "com.mojang.minecraft",
    )

    data class MinecraftApp(val packageName: String, val label: String)

    fun isAvailable(): Boolean = try {
        Shizuku.pingBinder()
    } catch (e: Throwable) {
        false
    }

    fun hasPermission(): Boolean = try {
        isAvailable() && (Shizuku.isPreV11() || Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED)
    } catch (e: Throwable) {
        false
    }

    /** Просит разрешение у Shizuku — ответ придёт в OnRequestPermissionResultListener. */
    fun requestPermission() {
        try {
            if (!Shizuku.isPreV11()) Shizuku.requestPermission(PERMISSION_CODE)
        } catch (e: Throwable) {
        }
    }

    /**
     * Все Minecraft на телефоне: официальный, Education и клоны (параллельные приложения).
     * Ищет среди запускаемых приложений по имени пакета и названию, плюс известные пакеты.
     */
    fun minecraftApps(context: Context): List<MinecraftApp> {
        val pm = context.packageManager
        val found = linkedMapOf<String, MinecraftApp>()

        try {
            val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
            for (info in pm.queryIntentActivities(launcher, 0)) {
                val app = info.activityInfo.applicationInfo ?: continue
                val pkg = app.packageName ?: continue
                val label = try {
                    app.loadLabel(pm).toString()
                } catch (e: Exception) {
                    pkg
                }
                if (looksLikeMinecraft(pkg, label)) {
                    found[pkg] = MinecraftApp(pkg, label)
                }
            }
        } catch (e: Throwable) {
        }

        for (pkg in KNOWN_PACKAGES) {
            try {
                val info = pm.getApplicationInfo(pkg, 0)
                val label = try {
                    info.loadLabel(pm).toString()
                } catch (e: Exception) {
                    pkg
                }
                found[pkg] = MinecraftApp(pkg, label)
            } catch (e: Exception) {
            }
        }

        return found.values.sortedBy { it.label.lowercase() }
    }

    private fun looksLikeMinecraft(pkg: String, label: String): Boolean {
        val p = pkg.lowercase()
        val l = label.lowercase()
        return p.contains("minecraft") || p.contains("mojang") || l.contains("minecraft")
    }

    fun minecraftPackage(context: Context): String? =
        minecraftApps(context).firstOrNull()?.packageName

    /** `pm clear` от имени shell: у игры появляется новый клиент, приложение закрывается. */
    fun clearAppData(pkg: String): String {
        val out = exec("pm clear $pkg; am force-stop $pkg").trim()
        return if (out.contains("Success", ignoreCase = true)) {
            "данные стёрты"
        } else {
            out.ifBlank { "команда ничего не вернула" }
        }
    }

    /**
     * Shizuku.newProcess приватный в API 13.x, поэтому вызываем по рефлексии.
     * Всегда звать с фонового потока: чтение потоков процесса блокирующее.
     */
    private fun exec(command: String): String = try {
        val method = Shizuku::class.java.getDeclaredMethod(
            "newProcess",
            Array<String>::class.java,
            Array<String>::class.java,
            String::class.java,
        )
        method.isAccessible = true
        val process = method.invoke(null, arrayOf("sh", "-c", command), null, null) as Process
        process.outputStream.close()
        val text = process.inputStream.bufferedReader().use { it.readText() }
        process.waitFor()
        text
    } catch (e: Throwable) {
        "Не получилось: ${e.message ?: e.javaClass.simpleName}"
    }
}
