package com.nebula.player.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nebula.player.model.EqualizerSettings
import com.nebula.player.ui.theme.LocalNebulaColors
import com.nebula.player.ui.theme.NebulaIndigo
import com.nebula.player.ui.theme.NebulaIndigoSoft

private data class EqPreset(
    val id: String,
    val name: String,
    val bass: Int,
    val mid: Int,
    val treble: Int,
    val is3D: Boolean
)

private val EQ_PRESETS = listOf(
    EqPreset("flat", "Flat", 0, 0, 0, false),
    EqPreset("bass", "Bass Boost", 8, -2, 0, false),
    EqPreset("vocal", "Vocal", -2, 5, 2, false),
    EqPreset("treble", "Treble", -2, 0, 8, false),
    EqPreset("3d", "3D Surround", 5, -5, 8, true)
)

@Composable
fun EqualizerCard(
    settings: EqualizerSettings,
    onChange: (EqualizerSettings) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalNebulaColors.current
    val cardBg = if (colors.isLight) Color(0xB3FFFFFF) else Color(0x14FFFFFF)

    Box(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(28.dp))
                .background(cardBg)
                .border(1.dp, colors.surfaceBorder, RoundedCornerShape(28.dp))
                .padding(22.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Rounded.Tune,
                        contentDescription = null,
                        tint = if (colors.isLight) NebulaIndigo else NebulaIndigoSoft,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "Equalizer",
                        color = colors.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp
                    )
                }
                if (settings.is3DMode) {
                    Text(
                        text = "3D On",
                        color = NebulaIndigoSoft,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Spacer(Modifier.height(20.dp))

            EqBandRow("Bass", settings.bass) {
                onChange(settings.copy(bass = it, preset = "custom", is3DMode = false))
            }
            Spacer(Modifier.height(10.dp))
            EqBandRow("Mid", settings.mid) {
                onChange(settings.copy(mid = it, preset = "custom", is3DMode = false))
            }
            Spacer(Modifier.height(10.dp))
            EqBandRow("Treble", settings.treble) {
                onChange(settings.copy(treble = it, preset = "custom", is3DMode = false))
            }

            Spacer(Modifier.height(22.dp))

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                EQ_PRESETS.chunked(3).forEach { rowPresets ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        rowPresets.forEach { preset ->
                            val selected = settings.preset == preset.id
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .height(44.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(
                                        when {
                                            selected && colors.isLight -> Color(0xFFE0E7FF)
                                            selected -> Color(0x33FFFFFF)
                                            colors.isLight -> Color(0xFFF1F5F9)
                                            else -> Color(0x0DFFFFFF)
                                        }
                                    )
                                    .border(
                                        1.dp,
                                        if (selected) NebulaIndigoSoft.copy(alpha = 0.6f) else Color.Transparent,
                                        RoundedCornerShape(14.dp)
                                    )
                                    .clickable {
                                        onChange(
                                            settings.copy(
                                                bass = preset.bass,
                                                mid = preset.mid,
                                                treble = preset.treble,
                                                is3DMode = preset.is3D,
                                                preset = preset.id
                                            )
                                        )
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = preset.name,
                                    color = if (selected) {
                                        if (colors.isLight) Color(0xFF3730A3) else Color.White
                                    } else {
                                        colors.textSecondary
                                    },
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1
                                )
                            }
                        }
                        if (rowPresets.size < 3) {
                            Spacer(Modifier.weight((3 - rowPresets.size).toFloat()))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EqBandRow(
    label: String,
    value: Int,
    onValueChange: (Int) -> Unit
) {
    val colors = LocalNebulaColors.current
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = label,
                color = colors.textSecondary,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            Text(
                text = if (value > 0) "+$value dB" else "$value dB",
                color = colors.textPrimary,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold
            )
        }
        Slider(
            value = value.toFloat(),
            onValueChange = { onValueChange(it.toInt()) },
            valueRange = -10f..10f,
            steps = 19,
            colors = SliderDefaults.colors(
                thumbColor = NebulaIndigoSoft,
                activeTrackColor = NebulaIndigo,
                inactiveTrackColor = if (colors.isLight) Color(0xFFE2E8F0) else Color(0x26FFFFFF)
            ),
            modifier = Modifier.fillMaxWidth().height(34.dp)
        )
    }
}
