package com.xeroox.vpn

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

enum class Plan(val code: String, val title: String, val short: String, val price: String, val startParam: String) {
    Standard("STD", "Xeroox Cleaner v1.1 · Стандарт", "Стандарт", "149 ⭐", "std"),
    Premium("PRM", "Xeroox Cleaner v1.1 · Премиум", "Премиум", "299 ⭐", "prm");

    companion object {
        fun byCode(code: String): Plan? = values().firstOrNull { it.code == code }
    }
}

/**
 * Ключ-активация из бота.
 *
 * Формат: XRC1-<STD|PRM>-<серийник>-<срок>-<подпись>
 * Подпись — первые 16 hex-символов HMAC-SHA256 от "плана.серийника.срока" с общим секретом.
 * Один серийник — одно использование: приложение помнит активированные ключи, а на сервере
 * (если он доступен) серийник помечается использованным. Без интернета проверка идёт по подписи.
 */
object Activation {
    private const val PREFS = "xeroox_cleaner"
    private const val KEY_PLAN = "plan"
    private const val KEY_SERIAL = "serial"
    private const val KEY_USED = "used_serials"
    private const val KEY_MODEL = "warp_model"
    private const val KEY_LOCALE = "warp_locale"

    private const val SECRET = "XRC-7f3a91c4e2b84d16"
    private const val API_BASE = "https://myshop-o4pl.onrender.com"
    private const val API = "$API_BASE/api/cleaner/activate"
    private const val API_INSPECT = "$API_BASE/api/cleaner/inspect"
    private const val API_UNUSE = "$API_BASE/api/cleaner/admin/unuse"

    data class Status(val plan: Plan, val serial: String)

    /** Разобранный ключ — для админ-панели, без активации. */
    data class Decoded(
        val plan: Plan,
        val serial: String,
        val exp: String,
        val signatureOk: Boolean,
        val usedOnThisPhone: Boolean,
    )

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun status(context: Context): Status? {
        val code = prefs(context).getString(KEY_PLAN, null) ?: return null
        val plan = Plan.byCode(code) ?: return null
        return Status(plan, prefs(context).getString(KEY_SERIAL, "") ?: "")
    }

    /** Выход с аккаунта: тариф забыт, но этот же ключ можно ввести снова на этом телефоне. */
    fun logout(context: Context) {
        prefs(context).edit().remove(KEY_PLAN).apply()
    }

    /** Ключи, уже активированные на этом телефоне. */
    fun usedSerials(context: Context): List<String> =
        (prefs(context).getStringSet(KEY_USED, emptySet()) ?: emptySet()).sorted()

    fun clearUsedSerials(context: Context) {
        prefs(context).edit().remove(KEY_USED).apply()
    }

    /** Разбор ключа без активации: тариф, серийник, подпись и использован ли он тут. */
    fun decode(context: Context, raw: String): Decoded? {
        val parts = raw.trim().uppercase(Locale.US).split("-")
        if (parts.size != 5 || parts[0] != "XRC1") return null
        val plan = Plan.byCode(parts[1]) ?: return null
        val serial = parts[2]
        val exp = parts[3]
        val sig = parts[4]
        val used = (prefs(context).getStringSet(KEY_USED, emptySet()) ?: emptySet()).contains(serial)
        return Decoded(plan, serial, exp, sign(plan.code, serial, exp) == sig, used)
    }

    /** Выбранная «модель устройства» для WARP (только Премиум). */
    fun deviceModel(context: Context): String? =
        prefs(context).getString(KEY_MODEL, null)

    fun deviceLocale(context: Context): String? =
        prefs(context).getString(KEY_LOCALE, null)

    fun setDeviceModel(context: Context, model: String?) {
        prefs(context).edit().putString(KEY_MODEL, model).apply()
    }

    fun setDeviceLocale(context: Context, locale: String?) {
        prefs(context).edit().putString(KEY_LOCALE, locale).apply()
    }

    private fun sign(planCode: String, serial: String, exp: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(SECRET.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        val hex = mac.doFinal("$planCode.$serial.$exp".toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
        return hex.take(16).uppercase(Locale.US)
    }

    private fun parseExpiry(exp: String): Long? = try {
        val fmt = SimpleDateFormat("yyyyMMdd", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("UTC")
        fmt.isLenient = false
        fmt.parse(exp)?.time?.plus(86_400_000L)
    } catch (e: Exception) {
        null
    }

    /** Возвращает пустую строку при успехе, иначе текст ошибки. */
    suspend fun activate(context: Context, raw: String): String = withContext(Dispatchers.IO) {
        val token = raw.trim()
        if (token.isEmpty()) return@withContext "Вставь ключ из бота."

        val parts = token.split("-")
        if (parts.size != 5 || parts[0].uppercase(Locale.US) != "XRC1") {
            return@withContext "Ключ не подходит. Формат: XRC1-STD-XXXXXXXXXX-0-XXXXXXXXXXXX."
        }
        val plan = Plan.byCode(parts[1].uppercase(Locale.US))
            ?: return@withContext "В ключе неизвестный тариф."
        val serial = parts[2].uppercase(Locale.US)
        val exp = parts[3]
        val sig = parts[4].uppercase(Locale.US)
        if (serial.length < 6) return@withContext "Ключ повреждён — скопируй его целиком."
        if (sign(plan.code, serial, exp) != sig) {
            return@withContext "Ключ не подходит — проверь, что скопировал его целиком."
        }
        if (exp != "0") {
            val until = parseExpiry(exp) ?: return@withContext "Ключ повреждён — дата не читается."
            if (System.currentTimeMillis() > until) return@withContext "Срок ключа истёк."
        }

        val p = prefs(context)
        val used = p.getStringSet(KEY_USED, emptySet()) ?: emptySet()
        // После выхода с аккаунта тот же ключ можно ввести снова — это не повторное использование.
        val returning = serial == p.getString(KEY_SERIAL, null)
        if (serial in used && !returning) {
            return@withContext "Этот ключ уже активирован на этом телефоне — ключ одноразовый."
        }

        val server = askServer(token)
        if (server == "used" && !returning) {
            return@withContext "Этот ключ уже использован — он одноразовый."
        }
        if (server != null && server != "used" && server != plan.code) {
            return@withContext "Сервер не подтвердил ключ. Проверь его в боте."
        }

        p.edit()
            .putString(KEY_PLAN, plan.code)
            .putString(KEY_SERIAL, serial)
            .putStringSet(KEY_USED, used + serial)
            .apply()
        ""
    }

    /** Статус ключа на сервере: true — использован, false — свободен, null — сервер недоступен. */
    suspend fun serverUsed(token: String): Boolean? = withContext(Dispatchers.IO) {
        val (code, text) = postJson(API_INSPECT, JSONObject().put("token", token.trim()))
            ?: return@withContext null
        if (code !in 200..299) return@withContext null
        try {
            JSONObject(text).optBoolean("used", false)
        } catch (e: Throwable) {
            null
        }
    }

    /** Снимает отметку «использован» на сервере (админ-панель приложения). */
    suspend fun forgetOnServer(serial: String): Boolean? = withContext(Dispatchers.IO) {
        val (code, text) = postJson(
            API_UNUSE,
            JSONObject().put("serial", serial.trim().uppercase(Locale.US)).put("secret", SECRET),
        ) ?: return@withContext null
        if (code !in 200..299) return@withContext null
        try {
            JSONObject(text).optBoolean("ok", false)
        } catch (e: Throwable) {
            null
        }
    }

    private fun postJson(url: String, body: JSONObject): Pair<Int, String>? = try {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 8000
            readTimeout = 8000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=UTF-8")
        }
        conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
        conn.disconnect()
        code to text
    } catch (e: Throwable) {
        null
    }

    /** Код тарифа от сервера, "used" или null, если сервер недоступен. */
    private fun askServer(token: String): String? {
        return try {
            val conn = (URL(API).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 3000
                readTimeout = 3000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            }
            conn.outputStream.use {
                it.write(JSONObject().put("token", token).toString().toByteArray(Charsets.UTF_8))
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
            conn.disconnect()
            if (code !in 200..299) {
                null
            } else {
                val json = JSONObject(text)
                if (!json.optBoolean("ok")) {
                    if (json.optString("error") == "used") "used" else null
                } else {
                    json.optString("plan").ifBlank { null }
                }
            }
        } catch (e: Throwable) {
            null
        }
    }
}
