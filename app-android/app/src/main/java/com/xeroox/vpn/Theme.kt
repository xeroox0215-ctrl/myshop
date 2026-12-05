package com.xeroox.vpn

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope

// --- чёрно-белое стекло ----------------------------------------------------

val BgBlack = Color(0xFF0A0A0A)
val BgBlackSoft = Color(0xFF121214)
val TextPrimary = Color(0xFFFFFFFF)
val TextSecondary = Color(0xFFB8B8B8)

/** Стекло: белый 12% и 8% прозрачности, рамка ~18% белого. */
val GlassWhite = Color(0x1FFFFFFF)
val GlassWhiteSoft = Color(0x14FFFFFF)
val GlassBorder = Color(0x2EFFFFFF)
val GlassPressed = Color(0x33FFFFFF)

// Совместимость с прежними именами (используются по всему приложению)
val Ice = TextPrimary
val IceSoft = Color(0xFFE6E6E6)
val Hint = TextSecondary
val Glass = GlassWhite
val OkGreen = Color(0xFFE5E5E5)
val Warn = Color(0xFFD9D9D9)
val Bad = Color(0xFFA8A8A8)

@Composable
fun VpnTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = TextPrimary,
            onPrimary = BgBlack,
            background = BgBlack,
            surface = BgBlackSoft,
            onBackground = TextPrimary,
            onSurface = TextPrimary,
        ),
        content = content,
    )
}

/** Фон: глубокий чёрный с медленно плывущими серыми и белыми пятнами. */
@Composable
fun GlassBackdrop(modifier: Modifier = Modifier) {
    val transition = rememberInfiniteTransition(label = "backdrop")

    val drift1 by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(16000, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "drift1",
    )
    val drift2 by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(22000, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "drift2",
    )
    val drift3 by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(19000, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "drift3",
    )

    Canvas(modifier = modifier) {
        drawRect(BgBlack)

        val w = size.width
        val h = size.height

        drawGlow(
            center = Offset(w * (0.15f + 0.25f * drift1), h * (0.12f + 0.10f * drift2)),
            radius = w * 0.55f,
            color = Color(0x26FFFFFF),
        )
        drawGlow(
            center = Offset(w * (0.90f - 0.25f * drift2), h * (0.35f + 0.10f * drift3)),
            radius = w * 0.60f,
            color = Color(0x1FFFFFFF),
        )
        drawGlow(
            center = Offset(w * (0.35f + 0.20f * drift3), h * (0.88f - 0.12f * drift1)),
            radius = w * 0.65f,
            color = Color(0x1AFFFFFF),
        )
        drawGlow(
            center = Offset(w * (0.70f - 0.30f * drift1), h * (0.62f + 0.20f * drift2)),
            radius = w * 0.40f,
            color = Color(0x14FFFFFF),
        )
    }
}

private fun DrawScope.drawGlow(center: Offset, radius: Float, color: Color) {
    drawCircle(
        brush = Brush.radialGradient(
            colors = listOf(color, Color.Transparent),
            center = center,
            radius = radius,
        ),
        radius = radius,
        center = center,
    )
}
