package com.nebula.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nebula.player.model.AppSettings
import com.nebula.player.model.AppTheme
import com.nebula.player.model.PlayerThemeMode
import com.nebula.player.ui.theme.LocalNebulaColors
import com.nebula.player.ui.theme.NebulaEmerald
import com.nebula.player.ui.theme.NebulaIndigo
import com.nebula.player.ui.theme.NebulaIndigoSoft
import com.nebula.player.ui.theme.NebulaPink
import com.nebula.player.ui.theme.NebulaRose
import com.nebula.player.ui.theme.themeSwatchColor

@Composable
fun SettingsScreen(
    settings: AppSettings,
    trackCount: Int,
    onUpdateSettings: (AppSettings) -> Unit,
    onImportAudio: () -> Unit,
    onBack: () -> Unit
) {
    val colors = LocalNebulaColors.current
    val cardBg = if (colors.isLight) Color(0xB3FFFFFF) else Color(0x0DFFFFFF)

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 8.dp, bottom = 148.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Rounded.ArrowBack, "Back", tint = colors.textPrimary)
                }
                Spacer(Modifier.width(4.dp))
                Text("Settings", color = colors.textPrimary, fontSize = 24.sp, fontWeight = FontWeight.Bold)
            }
        }

        // Appearance Section
        item {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(bottom = 10.dp)) {
                Icon(Icons.Rounded.Palette, null, tint = NebulaIndigoSoft, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Appearance", color = NebulaIndigoSoft, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(cardBg)
                    .border(1.dp, colors.surfaceBorder, RoundedCornerShape(24.dp))
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                // Dark/Light toggle
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(
                                    if (settings.isLightMode) Color(0xFFFFEDD5) else NebulaIndigo.copy(alpha = 0.22f)
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = if (settings.isLightMode) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                                contentDescription = null,
                                tint = if (settings.isLightMode) Color(0xFFF97316) else NebulaIndigoSoft,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        Column {
                            Text("App Theme", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                            Text(
                                if (settings.isLightMode) "Light Mode" else "Dark Mode",
                                color = colors.textSecondary,
                                fontSize = 12.sp
                            )
                        }
                    }
                    Switch(
                        checked = settings.isLightMode,
                        onCheckedChange = { onUpdateSettings(settings.copy(isLightMode = it)) },
                        colors = SwitchDefaults.colors(checkedTrackColor = NebulaIndigo)
                    )
                }

                // Player Style: Solid / Adaptive
                Column {
                    Text("Player Style", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.padding(bottom = 8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        PlayerStyleButton(
                            label = "Solid",
                            selected = settings.playerThemeMode == PlayerThemeMode.SOLID,
                            accent = NebulaIndigoSoft,
                            modifier = Modifier.weight(1f)
                        ) { onUpdateSettings(settings.copy(playerThemeMode = PlayerThemeMode.SOLID)) }
                        PlayerStyleButton(
                            label = "Adaptive",
                            selected = settings.playerThemeMode == PlayerThemeMode.ADAPTIVE,
                            accent = NebulaPink,
                            modifier = Modifier.weight(1f)
                        ) { onUpdateSettings(settings.copy(playerThemeMode = PlayerThemeMode.ADAPTIVE)) }
                    }
                }

                if (settings.playerThemeMode == PlayerThemeMode.ADAPTIVE) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Color Intensity", color = colors.textSecondary, fontSize = 12.sp)
                            Text("${settings.adaptiveSaturation}%", color = colors.textPrimary, fontSize = 12.sp)
                        }
                        Slider(
                            value = settings.adaptiveSaturation.toFloat(),
                            onValueChange = { onUpdateSettings(settings.copy(adaptiveSaturation = it.toInt())) },
                            valueRange = 0f..100f,
                            colors = SliderDefaults.colors(thumbColor = NebulaPink, activeTrackColor = NebulaPink)
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Ambient Glow Effect", color = colors.textSecondary, fontSize = 12.sp)
                            Switch(
                                checked = settings.enableAmbientEffect,
                                onCheckedChange = { onUpdateSettings(settings.copy(enableAmbientEffect = it)) },
                                colors = SwitchDefaults.colors(checkedTrackColor = NebulaEmerald)
                            )
                        }
                    }
                } else {
                    Column {
                        Text("Accent Color", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.padding(bottom = 8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                            AppTheme.entries.forEach { t ->
                                val selected = settings.theme == t
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .aspectRatio(1f)
                                        .clip(RoundedCornerShape(16.dp))
                                        .background(themeSwatchColor(t))
                                        .border(
                                            2.dp,
                                            if (selected) (if (colors.isLight) Color(0xFF1E293B) else Color.White) else Color.Transparent,
                                            RoundedCornerShape(16.dp)
                                        )
                                        .clickable { onUpdateSettings(settings.copy(theme = t)) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (selected) {
                                        Box(
                                            modifier = Modifier
                                                .size(9.dp)
                                                .clip(CircleShape)
                                                .background(Color.White)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Crossfade slider
                Column {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Crossfade Duration", color = colors.textSecondary, fontSize = 12.sp)
                        Text("${settings.crossfadeDuration}s", color = colors.textPrimary, fontSize = 12.sp)
                    }
                    Slider(
                        value = settings.crossfadeDuration.toFloat(),
                        onValueChange = { onUpdateSettings(settings.copy(crossfadeDuration = it.toInt())) },
                        valueRange = 0f..8f,
                        steps = 7,
                        colors = SliderDefaults.colors(thumbColor = NebulaIndigoSoft, activeTrackColor = NebulaIndigo)
                    )
                }
            }
        }

        // Library Section
        item {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(bottom = 10.dp)) {
                Icon(Icons.Rounded.FolderOpen, null, tint = NebulaRose, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Library", color = NebulaRose, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(cardBg)
                    .border(1.dp, colors.surfaceBorder, RoundedCornerShape(24.dp))
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(if (colors.isLight) Color.White else Color(0x0DFFFFFF))
                        .border(1.dp, colors.surfaceBorder, RoundedCornerShape(16.dp))
                        .clickable(onClick = onImportAudio)
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(NebulaRose.copy(alpha = 0.2f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Rounded.FolderOpen, null, tint = NebulaRose, modifier = Modifier.size(20.dp))
                        }
                        Spacer(Modifier.width(12.dp))
                        Column {
                            Text("Import Tracks", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                            Text("Pick audio files from device", color = colors.textSecondary, fontSize = 12.sp)
                        }
                    }
                    Text("Browse", color = colors.textSecondary, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }

                Column {
                    Text("Native Engine", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    Text(
                        "$trackCount tracks · ExoPlayer + YouTube IFrame + LRCLIB",
                        color = colors.textSecondary,
                        fontSize = 12.sp
                    )
                }
            }
        }
    }
}

@Composable
private fun PlayerStyleButton(
    label: String,
    selected: Boolean,
    accent: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    val colors = LocalNebulaColors.current
    Box(
        modifier = modifier
            .height(52.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(if (selected) accent.copy(alpha = 0.22f) else colors.surface)
            .border(1.dp, if (selected) accent else Color.Transparent, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = if (selected) (if (colors.isLight) accent else Color.White) else colors.textSecondary,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold
        )
    }
}
