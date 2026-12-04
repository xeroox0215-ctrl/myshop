package com.xeroox.vpn

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Ice = Color(0xFF7DD3FC)
val IceSoft = Color(0xFFBAE6FD)
val Hint = Color(0xFF8CA6BF)
val Glass = Color(0x1AF4FCFF)
val GlassBorder = Color(0x33A5F3FC)
val OkGreen = Color(0xFF6EE7B7)
val Warn = Color(0xFFFDE68A)
val Bad = Color(0xFFFCA5A5)

@Composable
fun VpnTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = Ice,
            background = Color(0xFF04090F),
            surface = Color(0xFF0B2038),
        ),
        content = content,
    )
}
