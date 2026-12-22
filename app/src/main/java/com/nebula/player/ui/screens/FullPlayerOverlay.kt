package com.nebula.player.ui.screens

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.Lyrics
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RepeatOne
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Videocam
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nebula.player.model.AppSettings
import com.nebula.player.model.EqualizerSettings
import com.nebula.player.model.LyricLine
import com.nebula.player.model.LyricsMeta
import com.nebula.player.model.PlayerPanel
import com.nebula.player.model.RepeatMode as PlayerRepeatMode
import com.nebula.player.model.Track
import com.nebula.player.model.TrackSource
import com.nebula.player.model.formatTime
import com.nebula.player.ui.components.AudioVisualizer
import com.nebula.player.ui.components.EqualizerCard
import com.nebula.player.ui.components.KineticLyricsView
import com.nebula.player.ui.components.TrackArtwork
import com.nebula.player.ui.components.VisualizerStyle
import com.nebula.player.ui.theme.LocalNebulaColors
import com.nebula.player.ui.theme.NebulaIndigo
import com.nebula.player.ui.theme.NebulaIndigoSoft
import com.nebula.player.ui.theme.NebulaPink
import com.nebula.player.ui.theme.NebulaRose
import kotlin.math.PI
import kotlin.math.sin

@Composable
fun FullPlayerOverlay(
    track: Track,
    isPlaying: Boolean,
    isBuffering: Boolean,
    currentTimeSec: Double,
    durationSec: Double,
    playbackError: String?,
    volume: Float,
    isShuffle: Boolean,
    repeatMode: PlayerRepeatMode,
    activePanel: PlayerPanel,
    showYouTubeVideo: Boolean,
    lyrics: List<LyricLine>,
    lyricsMeta: LyricsMeta?,
    isFetchingLyrics: Boolean,
    settings: AppSettings,
    onCollapse: () -> Unit,
    onPanelChange: (PlayerPanel) -> Unit,
    onToggleVideo: () -> Unit,
    onTogglePlayPause: () -> Unit,
    onPrev: () -> Unit,
    onNext: () -> Unit,
    onSeek: (Double) -> Unit,
    onVolumeChange: (Float) -> Unit,
    onToggleShuffle: () -> Unit,
    onCycleRepeat: () -> Unit,
    onToggleLike: () -> Unit,
    onEqualizerChange: (EqualizerSettings) -> Unit,
    onReloadLyrics: () -> Unit
) {
    val colors = LocalNebulaColors.current
    val inf = rememberInfiniteTransition(label = "full_player")
    val sway by inf.animateFloat(
        initialValue = -4f,
        targetValue = 4f,
        animationSpec = infiniteRepeatable(tween(2600), RepeatMode.Reverse),
        label = "sway"
    )
    val wavePhase by inf.animateFloat(
        initialValue = 0f,
        targetValue = (2f * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(1800, easing = LinearEasing)),
        label = "wave"
    )

    val safeDur = if (durationSec > 0.0) durationSec else track.duration.coerceAtLeast(1.0)
    val progress = (currentTimeSec / safeDur).toFloat().coerceIn(0f, 1f)

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(colors.bgTop, colors.bgBottom)))
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Header buttons matching classic NEBULA
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onCollapse) {
                    Icon(
                        imageVector = Icons.Rounded.KeyboardArrowDown,
                        contentDescription = "Collapse",
                        tint = colors.textPrimary,
                        modifier = Modifier.size(30.dp)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (track.source == TrackSource.YOUTUBE) {
                        HeaderChipIcon(
                            icon = Icons.Rounded.Videocam,
                            active = showYouTubeVideo,
                            onClick = onToggleVideo,
                            description = "Toggle video"
                        )
                    }
                    HeaderChipIcon(
                        icon = Icons.Rounded.Tune,
                        active = activePanel == PlayerPanel.EQ,
                        onClick = { onPanelChange(PlayerPanel.EQ) },
                        description = "Equalizer"
                    )
                    HeaderChipIcon(
                        icon = Icons.Rounded.Lyrics,
                        active = activePanel == PlayerPanel.LYRICS,
                        onClick = { onPanelChange(PlayerPanel.LYRICS) },
                        description = "Lyrics"
                    )
                }
            }

            // Center Panel: Art / Equalizer / Kinetic Lyrics
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentAlignment = Alignment.Center
            ) {
                when (activePanel) {
                    PlayerPanel.EQ -> {
                        EqualizerCard(
                            settings = settings.equalizer,
                            onChange = onEqualizerChange
                        )
                    }
                    PlayerPanel.LYRICS -> {
                        KineticLyricsView(
                            lines = lyrics,
                            meta = lyricsMeta,
                            currentTimeSec = currentTimeSec,
                            isLoading = isFetchingLyrics,
                            onSeek = onSeek,
                            onReload = onReloadLyrics
                        )
                    }
                    PlayerPanel.ART -> {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(0.84f)
                                    .aspectRatio(1f)
                                    .rotate(if (settings.equalizer.is3DMode && isPlaying) sway else 0f)
                                    .clip(RoundedCornerShape(40.dp))
                                    .background(Color(0x18FFFFFF))
                                    .border(1.dp, colors.surfaceBorder, RoundedCornerShape(40.dp))
                            ) {
                                TrackArtwork(
                                    artworkUrl = track.artworkUrl,
                                    title = track.title,
                                    modifier = Modifier.fillMaxSize()
                                )
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.BottomCenter)
                                        .fillMaxWidth()
                                        .height(78.dp)
                                        .background(
                                            Brush.verticalGradient(
                                                listOf(Color.Transparent, Color.Black.copy(alpha = 0.72f))
                                            )
                                        )
                                        .padding(horizontal = 18.dp, vertical = 14.dp)
                                ) {
                                    AudioVisualizer(
                                        isPlaying = isPlaying,
                                        style = VisualizerStyle.BARS,
                                        modifier = Modifier.fillMaxSize()
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Track Info + Like
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = track.title,
                        color = colors.textPrimary,
                        fontSize = 21.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = track.artist,
                        color = colors.textSecondary,
                        fontSize = 14.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                IconButton(onClick = onToggleLike) {
                    Icon(
                        imageVector = if (track.isLiked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                        contentDescription = "Like",
                        tint = if (track.isLiked) NebulaPink else colors.textSecondary,
                        modifier = Modifier.size(24.dp)
                    )
                }
            }

            if (playbackError != null) {
                Spacer(Modifier.height(4.dp))
                Text(
                    text = playbackError,
                    color = NebulaRose,
                    fontSize = 12.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Spacer(Modifier.height(8.dp))

            // Signature animated sine-wave scrubber
            SineWaveScrubber(
                progress = progress,
                isPlaying = isPlaying,
                phase = wavePhase,
                onSeekFraction = { frac -> onSeek(frac * safeDur) }
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(formatTime(currentTimeSec), color = colors.textMuted, fontSize = 11.sp)
                Text(formatTime(safeDur), color = colors.textMuted, fontSize = 11.sp)
            }

            Spacer(Modifier.height(10.dp))

            // Main Transport Controls with classic squircle Play/Pause button
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onToggleShuffle) {
                    Icon(
                        Icons.Rounded.Shuffle,
                        "Shuffle",
                        tint = if (isShuffle) NebulaPink else colors.textMuted
                    )
                }
                IconButton(onClick = onPrev, modifier = Modifier.size(52.dp)) {
                    Icon(Icons.Rounded.SkipPrevious, "Previous", tint = colors.textPrimary, modifier = Modifier.size(34.dp))
                }
                Box(
                    modifier = Modifier
                        .size(78.dp)
                        .clip(RoundedCornerShape(30.dp))
                        .background(Brush.linearGradient(listOf(NebulaIndigo, NebulaPink)))
                        .clickable(onClick = onTogglePlayPause),
                    contentAlignment = Alignment.Center
                ) {
                    if (isBuffering) {
                        CircularProgressIndicator(
                            color = Color.White,
                            strokeWidth = 3.dp,
                            modifier = Modifier.size(28.dp)
                        )
                    } else {
                        Icon(
                            imageVector = if (isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                            contentDescription = "Play/Pause",
                            tint = Color.White,
                            modifier = Modifier.size(38.dp)
                        )
                    }
                }
                IconButton(onClick = onNext, modifier = Modifier.size(52.dp)) {
                    Icon(Icons.Rounded.SkipNext, "Next", tint = colors.textPrimary, modifier = Modifier.size(34.dp))
                }
                IconButton(onClick = onCycleRepeat) {
                    Icon(
                        imageVector = if (repeatMode == PlayerRepeatMode.ONE) Icons.Rounded.RepeatOne else Icons.Rounded.Repeat,
                        contentDescription = "Repeat",
                        tint = if (repeatMode != PlayerRepeatMode.OFF) NebulaIndigoSoft else colors.textMuted
                    )
                }
            }

            Spacer(Modifier.height(10.dp))

            // Indigo Volume slider
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Rounded.VolumeUp, null, tint = colors.textMuted, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Slider(
                    value = volume,
                    onValueChange = onVolumeChange,
                    valueRange = 0f..1f,
                    colors = SliderDefaults.colors(
                        thumbColor = NebulaIndigoSoft,
                        activeTrackColor = NebulaIndigo,
                        inactiveTrackColor = Color(0x28FFFFFF)
                    ),
                    modifier = Modifier.weight(1f)
                )
            }
            Spacer(Modifier.height(10.dp))
        }
    }
}

@Composable
private fun HeaderChipIcon(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    active: Boolean,
    onClick: () -> Unit,
    description: String
) {
    val colors = LocalNebulaColors.current
    Box(
        modifier = Modifier
            .size(40.dp)
            .clip(CircleShape)
            .background(if (active) NebulaIndigo.copy(alpha = 0.3f) else Color.Transparent)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = description,
            tint = if (active) NebulaIndigoSoft else colors.textSecondary,
            modifier = Modifier.size(21.dp)
        )
    }
}

@Composable
private fun SineWaveScrubber(
    progress: Float,
    isPlaying: Boolean,
    phase: Float,
    onSeekFraction: (Float) -> Unit
) {
    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(34.dp)
            .pointerInput(Unit) {
                detectTapGestures { offset ->
                    onSeekFraction((offset.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f))
                }
            }
            .pointerInput(Unit) {
                detectHorizontalDragGestures { change, _ ->
                    change.consume()
                    onSeekFraction((change.position.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f))
                }
            }
    ) {
        val midY = size.height / 2f
        val activeX = size.width * progress.coerceIn(0f, 1f)

        // Inactive flat track
        drawLine(
            color = Color(0x33FFFFFF),
            start = Offset(activeX, midY),
            end = Offset(size.width, midY),
            strokeWidth = 6f,
            cap = StrokeCap.Round
        )

        // Active animated sine wave path
        val path = Path()
        val steps = 60
        val amp = if (isPlaying) 7f else 0f
        for (i in 0..steps) {
            val t = i.toFloat() / steps
            val x = activeX * t
            val y = midY + sin(t * 14f - phase) * amp
            if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        drawPath(
            path = path,
            brush = Brush.horizontalGradient(listOf(NebulaIndigoSoft, NebulaPink)),
            style = Stroke(width = 6f, cap = StrokeCap.Round)
        )

        // Thumb
        drawCircle(
            color = Color.White,
            radius = 11f,
            center = Offset(activeX, midY)
        )
    }
}
