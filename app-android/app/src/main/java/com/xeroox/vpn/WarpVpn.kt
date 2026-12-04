package com.xeroox.vpn

import android.content.Context
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config

class WarpTunnel(private val config: Config) : Tunnel {
    override fun getName(): String = "warp"
    override fun getConfig(): Config = config
}

object WarpVpn {
    private var backend: GoBackend? = null
    private var tunnel: WarpTunnel? = null

    /** Поднимает туннель. Блокирующий вызов — звать из Dispatchers.IO. */
    fun up(context: Context) {
        down()
        val session = Warp.register()
        val fresh = GoBackend(context.applicationContext)
        val t = WarpTunnel(session.config)
        fresh.setState(t, Tunnel.State.UP, session.config)
        backend = fresh
        tunnel = t
    }

    fun down() {
        val b = backend
        val t = tunnel
        backend = null
        tunnel = null
        if (b != null && t != null) {
            try {
                b.setState(t, Tunnel.State.DOWN, null)
            } catch (e: Exception) {
            }
        }
    }
}
