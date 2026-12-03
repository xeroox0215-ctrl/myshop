package com.xeroox.cleaner

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import androidx.documentfile.provider.DocumentFile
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
    private val HINTS = listOf("minecraft", "mojang")

    private fun looksMc(text: String): Boolean = HINTS.any { text.contains(it, ignoreCase = true) }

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

    fun isInstalled(context: Context, pkg: String): Boolean = try {
        context.packageManager.getPackageInfo(pkg, 0)
        true
    } catch (e: Exception) {
        false
    }

    /** Системный диалог удаления: сносит приложение вместе с его внутренними данными. */
    fun uninstall(context: Context, pkg: String): Boolean = try {
        val intent = Intent(Intent.ACTION_DELETE, Uri.parse("package:$pkg"))
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
    } catch (e: Exception) {
        openAppSettings(context, pkg)
        false
    }

    fun openAppSettings(context: Context, pkg: String) {
        try {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg"))
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        } catch (e: Exception) {
        }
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

    /**
     * Быстрый поиск: установленные клиенты (по имени пакета / названию) и все папки
     * Minecraft/Mojang, которые видно через обычный доступ к файлам.
     */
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
            if (!looksMc(info.packageName) && !looksMc(label)) continue

            val dirs = ArrayList<File>()
            for (base in listOf("Android/data", "Android/media", "Android/obb")) {
                File("$ROOT/$base/${info.packageName}").takeIf { it.exists() }?.let { dirs += it }
            }

            found[info.packageName] = McInstall(
                pkg = info.packageName,
                title = label,
                version = info.versionName ?: "",
                dirs = dirs.distinctBy { it.absolutePath },
            )
        }

        val known = leftoverDirs()
        if (known.isNotEmpty()) {
            val key = "com.mojang.minecraftpe"
            val existing = found[key]
            val all = ((existing?.dirs ?: emptyList()) + known).distinctBy { it.absolutePath }
            found[key] = existing?.copy(dirs = all) ?: McInstall(key, "Minecraft (данные)", "", all)
        }

        return found.values.toList()
    }

    /** Остатки игры и общие папки Mojang — даже если клиент уже удалён. */
    fun leftoverDirs(): List<File> {
        val known = LinkedHashSet<File>()
        File("$ROOT/games/com.mojang").takeIf { it.exists() }?.let { known += it }

        for (base in listOf("games", "Android/media", "Android/data", "Android/obb")) {
            val dir = File("$ROOT/$base")
            val children = try {
                dir.listFiles()
            } catch (e: Exception) {
                null
            } ?: continue
            for (child in children) {
                if (looksMc(child.name) || File(child, "com.mojang").exists()) known += child
            }
        }

        try {
            File(ROOT).listFiles()?.forEach { if (looksMc(it.name)) known += it }
        } catch (e: Exception) {
        }

        return known.filter { it.exists() }
    }

    fun wipeNow(targets: List<McInstall>): Int = wipeDirs(targets.flatMap { it.dirs })

    /**
     * Мгновенная очистка: папку переименовываем (это <50 мс) и удаляем в фоне.
     * Если переименовать нельзя (игра запущена) — чистим содержимое в фоне.
     */
    fun wipeDirs(dirs: List<File>): Int {
        var count = 0
        for (dir in dirs.distinctBy { it.absolutePath }) {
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
        return count
    }

    /** Запасной путь: удаление папки через системный проводник (SAF). */
    fun wipeTree(context: Context, treeUri: Uri): Int {
        val root = try {
            DocumentFile.fromTreeUri(context, treeUri)
        } catch (e: Exception) {
            null
        } ?: return -1
        if (!root.exists() || !root.isDirectory) return -1

        var count = 0
        val children = try {
            root.listFiles()
        } catch (e: Exception) {
            emptyArray<DocumentFile>()
        }
        for (child in children) {
            val ok = try {
                child.delete()
            } catch (e: Exception) {
                false
            }
            if (ok) count++
        }
        return count
    }
}
