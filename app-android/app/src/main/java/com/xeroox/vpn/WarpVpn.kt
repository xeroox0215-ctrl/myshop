package com.xeroox.vpn

import android.content.Context
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel

class WarpTunnel : Tunnel {
    override fun getName(): String = "warp"
    override fun onStateChange(newState: Tunnel.State) {}
}

object WarpVpn {
    private var backend: GoBackend? = null
    private var tunnel: WarpTunnel? = null

    /** ID устройства (= install_id) текущей регистрации WARP. */
    @Volatile
    var deviceId: String? = null
        private set

    /** Каким «телефоном» и локалью приложение представилось WARP. */
    @Volatile
    var deviceModel: String? = null
        private set

    @Volatile
    var deviceLocale: String? = null
        private set

    /**
     * Поднимает туннель с новой регистрацией WARP — это и есть «новое устройство»:
     * сервис создаёт устройство с новым ключом и новым install_id.
     * [model]/[locale] — данные устройства из Премиум-тарифа.
     * Блокирующий вызов — звать из Dispatchers.IO.
     */
    fun up(context: Context, model: String? = null, locale: String? = null) {
        down()
        val session = Warp.register(model, locale)
        val fresh = GoBackend(context.applicationContext)
        val t = WarpTunnel()
        fresh.setState(t, Tunnel.State.UP, session.config)
        backend = fresh
        tunnel = t
        deviceId = session.deviceId
        deviceModel = session.model
        deviceLocale = session.locale
    }

    fun down() {
        val b = backend
        val t = tunnel
        backend = null
        tunnel = null
        deviceId = null
        deviceModel = null
        deviceLocale = null
        if (b != null && t != null) {
            try {
                b.setState(t, Tunnel.State.DOWN, null)
            } catch (e: Exception) {
            }
        }
    }
}
