package com.nebula.player.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import coil.compose.SubcomposeAsyncImage
import kotlin.math.abs

private val FALLBACK_GRADIENTS = listOf(
    listOf(Color(0xFF4338CA), Color(0xFFBE185D)),
    listOf(Color(0xFF0F766E), Color(0xFF1D4ED8)),
    listOf(Color(0xFF7C2D12), Color(0xFF831843)),
    listOf(Color(0xFF312E81), Color(0xFF1E293B)),
    listOf(Color(0xFF065F46), Color(0xFF0F172A))
)

@Composable
fun TrackArtwork(
    artworkUrl: String?,
    title: String,
    modifier: Modifier = Modifier
) {
    val palette = FALLBACK_GRADIENTS[abs(title.hashCode()) % FALLBACK_GRADIENTS.size]
    val fallback: @Composable () -> Unit = {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Brush.linearGradient(palette)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Rounded.Album,
                contentDescription = title,
                tint = Color.White.copy(alpha = 0.65f),
                modifier = Modifier.size(30.dp)
            )
        }
    }

    if (artworkUrl.isNullOrBlank()) {
        Box(modifier = modifier) { fallback() }
    } else {
        SubcomposeAsyncImage(
            model = artworkUrl,
            contentDescription = title,
            contentScale = ContentScale.Crop,
            modifier = modifier,
            loading = { fallback() },
            error = { fallback() }
        )
    }
}
