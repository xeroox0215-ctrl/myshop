package com.xeroox.cleaner

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import java.io.File

/** Один найденный Minecraft (установленный клиент или его папки с данными). */
data class McInstall(
    val pkg: String,
    val title: String,
    val version: String,
    val dirs: List<File>,
)

object Cleaner {
    private const val ROOT = "/storage/emulated/0"

    fun hasAccess(context: Context): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Environment.isExternalStorageManager()
        } else {
            true
        }

    fun openAccessSettings(context: Context) {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Intent(
                Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                Uri.parse("package:${context.packageName}")
            )
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
    }

    fun openVpnSettings(context: Context) {
        val intent = try {
            Intent(Settings.ACTION_VPN_SETTINGS)
        } catch (e: Exception) {
            Intent(Settings.ACTION_WIRELESS_SETTINGS)
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
    }

    /** Быстрый поиск: только проверка наличия папок, без подсчёта размера. */
    fun findMinecraft(context: Context): List<McInstall> {
        val pm = context.packageManager
        val found = LinkedHashMap<String, McInstall>()

        val packages = try {
            if (Build.VERSION.SDK_INT >= 33) {
                pm.getInstalledPackages(PackageManager.PackageInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                pm.getInstalledPackages(0)
            }
        } catch (e: Exception) {
            emptyList()
        }

        for (info in packages) {
            val label = try {
                pm.getApplicationLabel(info.applicationInfo).toString()
            } catch (e: Exception) {
                info.packageName
            }
            val looksMinecraft = info.packageName.contains("minecraft", true) ||
                label.contains("minecraft", true)
            if (!looksMinecraft) continue

            val dirs = ArrayList<File>()
            File("$ROOT/Android/data/${info.packageName}").takeIf { it.exists() }?.let { dirs += it }
            File("$ROOT/Android/media/${info.packageName}").takeIf { it.exists() }?.let { dirs += it }
            File("$ROOT/Android/obb/${info.packageName}").takeIf { it.exists() }?.let { dirs += it }

            found[info.packageName] = McInstall(
                pkg = info.packageName,
                title = label,
                version = info.versionName ?: "",
                dirs = dirs,
            )
        }

        // общие папки Mojang: старые версии, миры, education
        val shared = listOf(
            "games/com.mojang",
            "Android/data/com.mojang.minecraftpe",
            "Android/data/com.mojang.minecraftedu",
        ).map { File("$ROOT/$it") }.filter { it.exists() }

        if (shared.isNotEmpty()) {
            val key = "com.mojang.minecraftpe"
            val base = found[key]
                ?: McInstall(key, "Minecraft (данные)", "", emptyList())
            found[key] = base.copy(dirs = (base.dirs + shared).distinct())
        }

        return found.values.filter { it.dirs.isNotEmpty() }
    }

    /**
     * Мгновенная очистка: папку переименовываем (это <50 мс) и удаляем в фоне.
     * Если переименовать нельзя (игра запущена) — чистим содержимое в фоне.
     */
    fun wipeNow(targets: List<McInstall>): Int {
        var count = 0
        for (target in targets) {
            for (dir in target.dirs) {
                if (!dir.exists()) continue
                val trash = File(dir.parentFile, dir.name + ".xclean_" + System.currentTimeMillis())
                val renamed = try {
                    dir.renameTo(trash)
                } catch (e: Exception) {
                    false
                }
                if (renamed) {
                    Thread {
                        try {
                            trash.deleteRecursively()
                        } catch (e: Exception) {
                        }
                    }.start()
                } else {
                    val children = dir.listFiles() ?: continue
                    Thread {
                        for (child in children) {
                            try {
                                child.deleteRecursively()
                            } catch (e: Exception) {
                            }
                        }
                    }.start()
                }
                count++
            }
        }
        return count
    }
}
