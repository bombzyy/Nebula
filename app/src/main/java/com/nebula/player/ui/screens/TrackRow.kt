package com.nebula.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nebula.player.model.Track
import com.nebula.player.model.TrackSource
import com.nebula.player.model.formatPlayCount
import com.nebula.player.model.formatTime
import com.nebula.player.ui.components.TrackArtwork
import com.nebula.player.ui.theme.LocalNebulaColors
import com.nebula.player.ui.theme.NebulaIndigoSoft
import com.nebula.player.ui.theme.NebulaPink

@Composable
fun TrackRow(
    track: Track,
    isCurrent: Boolean,
    onClick: () -> Unit,
    onToggleLike: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalNebulaColors.current
    val rowBg = when {
        isCurrent && colors.isLight -> Color(0xFFE0E7FF)
        isCurrent -> Color(0x286366F1)
        colors.isLight -> Color(0xB3FFFFFF)
        else -> Color(0x0DFFFFFF)
    }
    val border = if (isCurrent) NebulaIndigoSoft.copy(alpha = 0.65f) else colors.surfaceBorder

    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(rowBg)
            .border(1.dp, border, RoundedCornerShape(18.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        TrackArtwork(
            artworkUrl = track.artworkUrl,
            title = track.title,
            modifier = Modifier
                .size(52.dp)
                .clip(RoundedCornerShape(14.dp))
        )
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = track.title,
                color = if (isCurrent) NebulaIndigoSoft else colors.textPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            val meta = buildString {
                append(track.artist)
                val sourceTag = when (track.source) {
                    TrackSource.YOUTUBE -> "YouTube"
                    TrackSource.AUDIUS -> "Audius"
                    TrackSource.LOCAL -> "Local"
                }
                append(" · $sourceTag")
                val plays = formatPlayCount(track.playCount)
                if (plays.isNotBlank()) append(" · $plays")
            }
            Text(
                text = meta,
                color = colors.textSecondary,
                fontSize = 12.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (track.duration > 0.0) {
            Text(
                text = formatTime(track.duration),
                color = colors.textMuted,
                fontSize = 11.sp,
                modifier = Modifier.padding(end = 4.dp)
            )
        }
        IconButton(onClick = onToggleLike, modifier = Modifier.size(40.dp)) {
            Icon(
                imageVector = if (track.isLiked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                contentDescription = "Like",
                tint = if (track.isLiked) NebulaPink else colors.textMuted,
                modifier = Modifier.size(19.dp)
            )
        }
    }
}
