package com.nebula.player.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import com.nebula.player.ui.theme.NebulaIndigoSoft
import com.nebula.player.ui.theme.NebulaPink
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

enum class VisualizerStyle {
    BARS,
    CIRCLE
}

@Composable
fun AudioVisualizer(
    isPlaying: Boolean,
    style: VisualizerStyle,
    modifier: Modifier = Modifier,
    primaryColor: Color = NebulaIndigoSoft,
    secondaryColor: Color = NebulaPink
) {
    val transition = rememberInfiniteTransition(label = "visualizer")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = (2f * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1600, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "phase"
    )

    Canvas(modifier = modifier) {
        if (style == VisualizerStyle.BARS) {
            val barCount = 24
            val gap = size.width * 0.015f
            val totalGap = gap * (barCount - 1)
            val barWidth = ((size.width - totalGap) / barCount).coerceAtLeast(2f)
            val brush = Brush.verticalGradient(listOf(secondaryColor, primaryColor))

            for (i in 0 until barCount) {
                val ratio = i.toFloat() / barCount
                val wave = if (isPlaying) {
                    val a = sin(phase * 2f + i * 0.55f)
                    val b = cos(phase * 1.4f - i * 0.35f)
                    ((a + b) * 0.25f + 0.5f).coerceIn(0.16f, 0.96f)
                } else {
                    (0.18f + 0.08f * sin(ratio * PI.toFloat()))
                }
                val h = size.height * wave
                val x = i * (barWidth + gap)
                val y = (size.height - h) / 2f
                drawRoundRect(
                    brush = brush,
                    topLeft = Offset(x, y),
                    size = Size(barWidth, h),
                    cornerRadius = CornerRadius(barWidth / 2f, barWidth / 2f)
                )
            }
        } else {
            val center = Offset(size.width / 2f, size.height / 2f)
            val baseRadius = size.minDimension * 0.34f
            val spokes = 20
            for (i in 0 until spokes) {
                val angle = (i.toFloat() / spokes) * 2f * PI.toFloat() + if (isPlaying) phase * 0.5f else 0f
                val amp = if (isPlaying) {
                    (sin(phase * 3f + i * 0.9f) * 0.5f + 0.5f) * size.minDimension * 0.14f + 2f
                } else {
                    3f
                }
                val start = Offset(
                    center.x + cos(angle) * baseRadius,
                    center.y + sin(angle) * baseRadius
                )
                val end = Offset(
                    center.x + cos(angle) * (baseRadius + amp),
                    center.y + sin(angle) * (baseRadius + amp)
                )
                drawLine(
                    color = if (i % 2 == 0) primaryColor else secondaryColor,
                    start = start,
                    end = end,
                    strokeWidth = 3f
                )
            }
        }
    }
}
