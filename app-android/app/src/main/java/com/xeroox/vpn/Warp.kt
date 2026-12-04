package com.xeroox.vpn

import com.wireguard.config.Config
import com.wireguard.crypto.KeyPair
import org.json.JSONObject
import java.io.BufferedReader
import java.io.StringReader
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.random.Random

/**
 * Бесплатный WARP от Cloudflare: приложение само регистрирует анонимный
 * аккаунт, получает WireGuard-конфиг и поднимает туннель. Своих серверов нет.
 */
object Warp {
    private const val REG_URL = "https://api.cloudflareclient.com/v0a2158/reg"
    private const val CLIENT_VERSION = "a-6.10-2158"

    /** Из чего рандомим «железо» при регистрации — сервис не проверяет эти поля. */
    val models: List<String> = listOf(
        "Pixel 7", "Pixel 8 Pro", "Pixel 7a", "SM-S918B", "SM-A546E", "SM-G991B",
        "2311DRK48G", "2201117TY", "CPH2451", "OnePlus 11", "XQ-DQ54", "RMX3785",
    )
    val locales: List<String> = listOf("en_US", "ru_RU", "en_GB", "de_DE", "pl_PL", "uk_UA", "tr_TR", "es_ES")
    private val AGENTS = listOf("okhttp/3.12.1", "okhttp/4.9.3", "okhttp/4.12.0")

    data class Session(
        val configText: String,
        val config: Config,
        val deviceId: String,
        val model: String,
        val locale: String,
    )

    data class Trace(val ip: String, val loc: String)

    private fun randomId(length: Int): String {
        val alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
        return (1..length).map { alphabet[Random.nextInt(alphabet.length)] }.joinToString("")
    }

    private fun isoNow(): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("UTC")
        return fmt.format(Date())
    }

    /**
     * [modelOverride]/[localeOverride] — данные устройства из Премиум-тарифа.
     * Если не заданы, выбирается случайная модель и локаль.
     */
    fun register(modelOverride: String? = null, localeOverride: String? = null): Session {
        System.setProperty("https.protocols", "TLSv1.2")

        val keyPair = KeyPair()
        val privateKey = keyPair.privateKey.toBase64()
        val publicKey = keyPair.publicKey.toBase64()
        val installId = randomId(22)
        val model = modelOverride?.takeIf { it.isNotBlank() }
            ?: models[Random.nextInt(models.size)]
        val locale = localeOverride?.takeIf { it.isNotBlank() }
            ?: locales[Random.nextInt(locales.size)]
        val agent = AGENTS[Random.nextInt(AGENTS.size)]

        val payload = JSONObject()
            .put("key", publicKey)
            .put("install_id", installId)
            .put("fcm_token", "$installId:APA91b${randomId(134)}")
            .put("tos", isoNow())
            .put("model", model)
            .put("serial_number", randomId(16))
            .put("locale", locale)
            .toString()

        val conn = (URL(REG_URL).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 20000
            readTimeout = 20000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            setRequestProperty("CF-Client-Version", CLIENT_VERSION)
            setRequestProperty("User-Agent", agent)
        }

        val response = try {
            conn.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
            if (code !in 200..299) {
                throw IllegalStateException("Сервис ответил $code. Попробуй ещё раз.")
            }
            text
        } finally {
            conn.disconnect()
        }

        // API отдаёт конфиг либо в корне, либо внутри "result" — поддерживаем оба вида.
        val root = JSONObject(response)
        val result = if (root.has("result")) root.getJSONObject("result") else root
        val cfg = result.getJSONObject("config")
        val peer = cfg.getJSONArray("peers").getJSONObject(0)
        val peerKey = peer.getString("public_key")
        val addresses = cfg.getJSONObject("interface").getJSONObject("addresses")
        val v4 = addresses.optString("v4", "")
        val v6 = addresses.optString("v6", "")

        val endpointObj = peer.getJSONObject("endpoint")
        val endpoint = endpointObj.optString("host", "").ifBlank { endpointObj.optString("v4", "") }

        val text = buildString {
            append("[Interface]\n")
            append("PrivateKey = ").append(privateKey).append('\n')
            if (v4.isNotBlank()) append("Address = ").append(v4).append("/32\n")
            if (v6.isNotBlank()) append("Address = ").append(v6).append("/128\n")
            append("DNS = 1.1.1.1, 1.0.0.1\n")
            append("MTU = 1280\n\n")
            append("[Peer]\n")
            append("PublicKey = ").append(peerKey).append('\n')
            append("AllowedIPs = 0.0.0.0/0, ::/0\n")
            append("Endpoint = ").append(endpoint).append('\n')
            append("PersistentKeepalive = 25\n")
        }

        val config = Config.parse(BufferedReader(StringReader(text)))
        return Session(text, config, installId, model, locale)
    }

    /** Какой IP и какой сервер видит сайт — проверка, что туннель реально работает. */
    fun trace(): Trace? = try {
        val conn = (URL("https://www.cloudflare.com/cdn-cgi/trace").openConnection() as HttpURLConnection).apply {
            connectTimeout = 8000
            readTimeout = 8000
            setRequestProperty("User-Agent", "XerooxVPN/1.0")
        }
        val text = conn.inputStream.bufferedReader().use { it.readText() }
        conn.disconnect()
        val map = text.lineSequence()
            .mapNotNull { line ->
                val idx = line.indexOf('=')
                if (idx <= 0) null else line.substring(0, idx) to line.substring(idx + 1)
            }
            .toMap()
        Trace(map["ip"] ?: "", map["colo"] ?: "")
    } catch (e: Exception) {
        null
    }
}
