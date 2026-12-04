package com.xeroox.vpn

import android.content.Context
import android.content.pm.PackageManager
import rikka.shizuku.Shizuku

/**
 * ADB-shell через Shizuku (uid shell, без root): может запускать pm/am.
 * Менять «железные» ID (ro.product.*, ANDROID_ID, IMEI) он не может —
 * но может стирать данные игры, отчего игра получает новый клиентский UUID.
 */
object ShizukuShell {
    const val PERMISSION_CODE = 7101

    val MINECRAFT_PACKAGES = listOf("com.mojang.minecraftpe", "com.mojang.minecraftedu")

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

    fun minecraftPackage(context: Context): String? = MINECRAFT_PACKAGES.firstOrNull { name ->
        try {
            context.packageManager.getPackageInfo(name, 0)
            true
        } catch (e: Exception) {
            false
        }
    }

    /** `pm clear` от имени shell: у игры появляется новый клиент, приложение закрывается. */
    fun clearAppData(pkg: String): String {
        val out = exec("pm clear $pkg; am force-stop $pkg").trim()
        return if (out.contains("Success", ignoreCase = true)) {
            "Готово: данные $pkg стёрты — у Minecraft новый клиент"
        } else {
            out.ifBlank { "Команда ничего не вернула" }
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
