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
    private const val API = "https://myshop-o4pl.onrender.com/api/cleaner/activate"

    data class Status(val plan: Plan, val serial: String)

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun status(context: Context): Status? {
        val code = prefs(context).getString(KEY_PLAN, null) ?: return null
        val plan = Plan.byCode(code) ?: return null
        return Status(plan, prefs(context).getString(KEY_SERIAL, "") ?: "")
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
        if (serial in used) return@withContext "Этот ключ уже активирован на этом телефоне — ключ одноразовый."

        val server = askServer(token)
        if (server == "used") return@withContext "Этот ключ уже использован — он одноразовый."
        if (server != null && server != plan.code) {
            return@withContext "Сервер не подтвердил ключ. Проверь его в боте."
        }

        p.edit()
            .putString(KEY_PLAN, plan.code)
            .putString(KEY_SERIAL, serial)
            .putStringSet(KEY_USED, used + serial)
            .apply()
        ""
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
