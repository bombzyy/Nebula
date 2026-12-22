package com.nebula.player.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import com.nebula.player.model.AppSettings
import com.nebula.player.model.AppTheme

val NebulaIndigo = Color(0xFF6366F1)
val NebulaIndigoSoft = Color(0xFF818CF8)
val NebulaPink = Color(0xFFEC4899)
val NebulaRose = Color(0xFFFB7185)
val NebulaEmerald = Color(0xFF10B981)

@Immutable
data class NebulaColors(
    val bgTop: Color,
    val bgBottom: Color,
    val surface: Color,
    val surfaceBorder: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val isLight: Boolean,
    val accent: Color = NebulaIndigoSoft,
    val accentStrong: Color = NebulaIndigo
)

fun resolveNebulaColors(settings: AppSettings): NebulaColors {
    if (settings.isLightMode) {
        return NebulaColors(
            bgTop = Color(0xFFF8FAFC),
            bgBottom = Color(0xFFE2E8F0),
            surface = Color(0xB3FFFFFF),
            surfaceBorder = Color(0xFFE2E8F0),
            textPrimary = Color(0xFF1E293B),
            textSecondary = Color(0xFF64748B),
            textMuted = Color(0xFF94A3B8),
            isLight = true,
            accent = NebulaIndigo,
            accentStrong = Color(0xFF4F46E5)
        )
    }

    val (top, bottom) = when (settings.theme) {
        AppTheme.BURGUNDY -> Color(0xFF2A0A0A) to Color(0xFF120508)
        AppTheme.MIDNIGHT -> Color(0xFF0F172A) to Color(0xFF050811)
        AppTheme.FOREST -> Color(0xFF064E3B) to Color(0xFF031914)
        AppTheme.OCEAN -> Color(0xFF1E3A8A) to Color(0xFF070F26)
    }

    return NebulaColors(
        bgTop = top,
        bgBottom = bottom,
        surface = Color(0x0FFFFFFF),
        surfaceBorder = Color(0x1AFFFFFF),
        textPrimary = Color(0xFFFFFFFF),
        textSecondary = Color(0xB3FFFFFF),
        textMuted = Color(0x73FFFFFF),
        isLight = false,
        accent = NebulaIndigoSoft,
        accentStrong = NebulaIndigo
    )
}

fun themeSwatchColor(theme: AppTheme): Color = when (theme) {
    AppTheme.BURGUNDY -> Color(0xFF4A1C1C)
    AppTheme.MIDNIGHT -> Color(0xFF0F172A)
    AppTheme.FOREST -> Color(0xFF064E3B)
    AppTheme.OCEAN -> Color(0xFF1E3A8A)
}

val LocalNebulaColors = staticCompositionLocalOf {
    resolveNebulaColors(AppSettings())
}
